"""Shapes for the cars, in the game's own axes: x right, y up, the nose at -z.
Run inside Blender's Python, for its triangulation and ray casts."""
import json, math, os, struct
import numpy as np
from mathutils.geometry import delaunay_2d_cdt
from mathutils.bvhtree import BVHTree
from mathutils import Vector

V = lambda *a: np.array(a, float)
unit = lambda v: v / max(1e-9, np.linalg.norm(v))
lerp = lambda a, b, t: a + (b - a) * t
#  1 up close; under it, the same parts with fewer sides for a car farther off.
detail = [1.0]
fewer = lambda n, least: n if detail[0] == 1 else max(least, round(n * detail[0]))
def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
def curve(*points):
    """A smooth curve through (at, value) points that never overshoots."""
    xs, ys = zip(*points)
    def read(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(k for k in range(len(xs) - 1) if xs[k] <= x)
        d = [(ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]) for k in range(len(xs) - 1)]
        gentle = lambda a, b: 0 if a * b <= 0 else 2 * a * b / (a + b)
        m0 = d[i] if i == 0 else gentle(d[i - 1], d[i])
        m1 = d[i] if i == len(d) - 1 else gentle(d[i], d[i + 1])
        h = xs[i + 1] - xs[i]; t = (x - xs[i]) / h; t2 = t * t; t3 = t2 * t
        return (2*t3 - 3*t2 + 1) * ys[i] + (t3 - 2*t2 + t) * h * m0 + (3*t2 - 2*t3) * ys[i+1] + (t3 - t2) * h * m1
    return read

class Look:
    """What a part is made of. code: how the shader lights it; rig: what moves it."""
    def __init__(self, color, rough=0.8, wear=0.0, code=0, rig=0):
        self.color, self.rough, self.wear, self.code, self.rig = color, rough, wear, code, rig
    def but(self, **k):
        l = Look(self.color, self.rough, self.wear, self.code, self.rig); l.__dict__.update(k); return l

class Bag:
    """Triangles with a normal and a look at each corner."""
    def __init__(self): self.p, self.n, self.uv, self.a = [], [], [], []
    def add(self, tris, normals, look, uv=None, wear=None):
        tris = np.asarray(tris, float).reshape(-1, 3, 3)
        if not len(tris): return
        if normals is None: normals = facet(tris, 40)
        normals = np.asarray(normals, float).reshape(-1, 3, 3)
        #  Every triangle faces the way its normals do.
        face = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
        back = (face * normals.sum(1)).sum(1) < 0
        tris[back] = tris[back][:, [0, 2, 1]]; normals[back] = normals[back][:, [0, 2, 1]]
        n = len(tris)
        a = np.zeros((n, 3, 8)); a[..., 0:3] = np.sqrt(np.clip(look.color, 0, 1)); a[..., 3] = 1
        a[..., 4] = look.code / 255; a[..., 5] = look.wear; a[..., 6] = look.rig / 255; a[..., 7] = look.rough
        if wear is not None: w = np.asarray(wear, float).reshape(n, 3); w[back] = w[back][:, [0, 2, 1]]; a[..., 5] = w
        u = np.zeros((n, 3, 2)) if uv is None else np.asarray(uv, float).reshape(n, 3, 2)
        if uv is not None: u[back] = u[back][:, [0, 2, 1]]
        self.p.append(tris); self.n.append(normals); self.uv.append(u); self.a.append(a)
    def join(self):
        for k in ("p", "n", "uv", "a"): setattr(self, k, [np.concatenate(getattr(self, k))])
        return self
    def extend(self, other, turn=None, move=(0, 0, 0), mirror=False, rig=None):
        """Takes in another bag, turned, moved, or mirrored across x."""
        for p, n, uv, a in zip(other.p, other.n, other.uv, other.a):
            p, n, uv, a = p.copy(), n.copy(), uv.copy(), a.copy()
            if turn is not None: p, n = p @ turn.T, n @ turn.T
            p = p + np.asarray(move, float)
            if mirror:
                p[..., 0] *= -1; n[..., 0] *= -1
                p, n, uv, a = (each[:, [0, 2, 1]] for each in (p, n, uv, a))
            if rig is not None: a[..., 6] = rig / 255
            self.p.append(p); self.n.append(n); self.uv.append(uv); self.a.append(a)
        return self
    def both(self, half): return self.extend(half).extend(half, mirror=True)

def turn(axis, angle):
    c, s = math.cos(angle), math.sin(angle)
    return np.array({"x": [[1,0,0],[0,c,-s],[0,s,c]], "y": [[c,0,s],[0,1,0],[-s,0,c]], "z": [[c,-s,0],[s,c,0],[0,0,1]]}[axis], float)

def facet(tris, angle):
    """Normals smoothed only over edges gentler than `angle` degrees."""
    face = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    size = np.linalg.norm(face, axis=1, keepdims=True); flat = face / np.maximum(size, 1e-12)
    keys = np.round(tris.reshape(-1, 3) * 20000).astype(np.int64)
    _, ids = np.unique(keys, axis=0, return_inverse=True); ids = ids.reshape(-1)
    owner = {}
    for corner, i in enumerate(ids): owner.setdefault(int(i), []).append(corner // 3)
    limit = math.cos(math.radians(angle)); out = np.zeros((len(ids), 3))
    for corner, i in enumerate(ids):
        mine = flat[corner // 3]; near = owner[int(i)]
        near = [f for f in near if flat[f] @ mine > limit]
        out[corner] = unit(face[near].sum(0)) if near else mine
    return out.reshape(-1, 3, 3)

# ---- polygons in a plane ----
def dense(loop, step, closed=True):
    out = []; n = len(loop)
    for i in range(n if closed else n - 1):
        a, b = np.array(loop[i], float), np.array(loop[(i + 1) % n], float)
        k = max(1, math.ceil(np.linalg.norm(b - a) / step))
        out += [a + (b - a) * j / k for j in range(k)]
    if not closed: out.append(np.array(loop[-1], float))
    return out
def fillet(loop, radius, steps=5):
    """Rounds each corner of a polygon; `radius` is one or one a corner."""
    out = []; n = len(loop)
    for i in range(n):
        r = radius[i] if hasattr(radius, "__len__") else radius
        p, a, b = (np.array(loop[k % n], float) for k in (i, i - 1, i + 1))
        da, db = unit(a - p), unit(b - p)
        half = math.acos(np.clip(da @ db, -1, 1)) / 2
        if r <= 0 or half > 1.5 or half < .01: out.append(p); continue
        cut = min(r / math.tan(half), 0.45 * min(np.linalg.norm(a - p), np.linalg.norm(b - p)))
        s, e = p + da * cut, p + db * cut
        for k in range(steps + 1):
            t = k / steps; out.append((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e)
    return out
def inside(points, loop):
    points = np.asarray(points, float); loop = np.asarray(loop, float)
    x, y = points[:, 0], points[:, 1]; hit = np.zeros(len(points), bool)
    a, b = loop, np.roll(loop, -1, 0)
    for (x0, y0), (x1, y1) in zip(a, b):
        if y0 == y1: continue
        cross = (y0 > y) != (y1 > y)
        hit ^= cross & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return hit
def away(points, loop):
    points = np.asarray(points, float); best = np.full(len(points), 9e9)
    for a, b in zip(loop, np.roll(np.asarray(loop, float), -1, 0)):
        d = b - a; t = np.clip(((points - a) @ d) / max(1e-12, d @ d), 0, 1)
        best = np.minimum(best, np.linalg.norm(points - a - t[:, None] * d, axis=1))
    return best
def ellipse(cx, cy, rx, ry, power=2.0, n=40):
    out = []
    for k in range(n):
        a = 2 * math.pi * k / n; c, s = math.cos(a), math.sin(a)
        out.append((cx + rx * math.copysign(abs(c) ** (2 / power), c), cy + ry * math.copysign(abs(s) ** (2 / power), s)))
    return out

def patch(bag, surf, outer, look, holes=(), us=(), vs=(), step=0.05, offset=0.0, out=None, lip=0.0, lip_look=None, parts=(), uv=None, wear=None, keep=None):
    """Fills a polygon in (u, v) and lays it on `surf`. `us`/`vs` place the
    inner points; `lip` folds every edge inward that deep; `parts` is (loop,
    look) for panels that wear their own look. Returns nothing."""
    outer = dense(outer, step); holes = [dense(h, step) for h in holes]; inner = [dense(l, step) for l, _ in parts]
    verts, edges = [], []
    for loop in [outer, *holes, *inner]:
        base = len(verts); verts += loop; edges += [(base + i, base + (i + 1) % len(loop)) for i in range(len(loop))]
    grid = np.array([(u, v) for u in us for v in vs], float).reshape(-1, 2)
    if len(grid):
        ok = inside(grid, outer) & (away(grid, outer) > step * 0.35)
        for h in holes: ok &= ~inside(grid, h) & (away(grid, h) > step * 0.35)
        for h in inner: ok &= away(grid, h) > step * 0.3
        verts += list(grid[ok])
    done, _, faces, *_ = delaunay_2d_cdt([Vector((float(a), float(b))) for a, b in verts], edges, [], 0, 1e-6)
    done = np.array([(p.x, p.y) for p in done]); faces = np.array(faces)
    mid = done[faces].mean(1); ok = inside(mid, outer)
    for h in holes: ok &= ~inside(mid, h)
    faces, mid = faces[ok], mid[ok]
    pos, nor = lay(surf, done, out); pos = pos + nor * offset
    which = np.zeros(len(faces), int)
    #  An earlier part lies on a later one, and one with no look is a hole.
    for k in reversed(range(len(inner))): which[inside(mid, inner[k])] = k + 1
    for k, l in enumerate([look, *[l for _, l in parts]]):
        f = faces[which == k]
        if len(f) and l: bag.add(pos[f], nor[f], l, uv(pos[f], nor[f]) if uv else None, None if wear is None else np.array([wear(*done[i], pos[i]) for i in f.reshape(-1)]))
    if lip:
        for loop in [outer, *holes]:
            p, n = lay(surf, np.array(loop), out); p = p + n * offset; q = p - n * lip
            tris = []
            for i in range(len(p)):
                j = (i + 1) % len(p)
                if keep and not keep(p[i], p[j]): continue
                tris += [[p[i], p[j], q[j]], [p[i], q[j], q[i]]]
            if not tris: continue
            tris = np.array(tris); n3 = facet(tris, 45)
            #  The fold looks into its own hole, or out past the outer edge.
            c = p.mean(0) if loop is not outer else None
            face = n3.sum(1); at = tris.mean(1)
            way = (c - at) if c is not None else (at - p.mean(0))
            flip = (face * way).sum(1) < 0; n3[flip] *= -1
            bag.add(tris, n3, lip_look or look, uv(tris, n3) if uv else None)
def lay(surf, points, out=None):
    e = 1e-4; pos = np.array([surf(u, v) for u, v in points])
    du = np.array([surf(u + e, v) for u, v in points]) - np.array([surf(u - e, v) for u, v in points])
    dv = np.array([surf(u, v + e) for u, v in points]) - np.array([surf(u, v - e) for u, v in points])
    nor = np.cross(du, dv); nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-15)
    way = np.array([(out(p) if out else (p[0], 0.0, p[2])) for p in pos], float)
    nor[(nor * way).sum(1) < 0] *= -1
    return pos, nor

def grid(bag, rows, look, closed=False, angle=40, uv=None, normals=None, wear=None):
    """A skin over rows of points, each row as long as the next."""
    rows = np.asarray(rows, float); a, b = rows.shape[:2]; tris, ns, ws = [], [], []
    for i in range(a - 1):
        for j in range(b if closed else b - 1):
            k = (j + 1) % b; quad = [(i, j), (i, k), (i + 1, k), (i, j), (i + 1, k), (i + 1, j)]
            t = [rows[q] for q in quad]
            tris += [t[:3], t[3:]]
            if normals is not None: ns += [normals[q] for q in quad]
            if wear is not None: ws += [wear[q[0]][q[1]] for q in quad]
    tris = np.array(tris); size = np.linalg.norm(np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]), axis=1); ok = size > 1e-10
    n = facet(tris[ok], angle) if normals is None else np.array(ns).reshape(-1, 3, 3)[ok]
    bag.add(tris[ok], n, look, uv(tris[ok], n) if uv else None, np.array(ws).reshape(-1, 3)[ok] if wear is not None else None)

def sweep(bag, path, normals, profile, look, closed=False, angle=35, caps=True, uv=None):
    """Draws a profile of (across, out) points along a path on a surface."""
    path = np.asarray(path, float); normals = np.asarray(normals, float)
    if detail[0] < 1 and len(path) > 8: path, normals = path[::2] if closed else np.concatenate([path[:-1:2], path[-1:]]), normals[::2] if closed else np.concatenate([normals[:-1:2], normals[-1:]])
    n = len(path); rows = []
    for i in range(n):
        a = path[(i - 1) % n] if closed or i else path[0]; b = path[(i + 1) % n] if closed or i < n - 1 else path[-1]
        t = unit(b - a); up = unit(normals[i] - t * (normals[i] @ t)); side = np.cross(t, up)
        #  Held wide round a bend, so the band keeps its width.
        rows.append([path[i] + side * x + up * y for x, y in profile])
    if closed: rows.append(rows[0])
    rows = np.array(rows); before = len(bag.p); grid(bag, rows, look, angle=angle, uv=uv)
    #  Outward: away from the middle of the profile.
    p, nn = bag.p[before], bag.n[before]
    mid = path[np.argmin(((p.mean(1)[:, None] - path[None]) ** 2).sum(-1), axis=1)]
    mean = rows.mean(1); near = np.argmin(((p.mean(1)[:, None] - mean[None]) ** 2).sum(-1), axis=1)
    if ((nn.mean(1) * (p.mean(1) - mean[near])).sum(1)).sum() < 0:
        bag.p[before] = p[:, [0, 2, 1]]; bag.n[before] = -nn[:, [0, 2, 1]]; bag.a[before] = bag.a[before][:, [0, 2, 1]]
    if caps and not closed:
        for row, way in ((rows[0], path[0] - path[1]), (rows[-1], path[-1] - path[-2])):
            c = row.mean(0); t = [[c, row[k], row[(k + 1) % len(row)]] for k in range(len(row))]
            bag.add(t, np.tile(unit(way), (len(t) * 3, 1)), look)

def tube(bag, path, radius, look, sides=10, closed=False, ends=True):
    path = np.asarray(path, float); sides = fewer(sides, 4)
    if detail[0] < 1 and len(path) > 7: path = path[np.unique(np.linspace(0, len(path) - 1, max(4, len(path) // 2)).round().astype(int))] if not hasattr(radius, '__len__') else path
    n = len(path); rows, ns = [], []
    up = None
    for i in range(n):
        a = path[i - 1] if (closed or i) else path[0]; b = path[(i + 1) % n] if (closed or i < n - 1) else path[-1]
        t = unit(b - a)
        if up is None: up = unit(np.cross(t, V(0.31, 0.77, 0.21)))
        up = unit(up - t * (up @ t)); side = np.cross(t, up)
        r = radius[i] if hasattr(radius, "__len__") else radius
        ring = [math.cos(2*math.pi*k/sides) * up + math.sin(2*math.pi*k/sides) * side for k in range(sides)]
        rows.append([path[i] + r * d for d in ring]); ns.append(ring)
    if closed: rows.append(rows[0]); ns.append(ns[0])
    grid(bag, rows, look, closed=True, normals=np.array(ns))
    if ends and not closed:
        for row, way in ((rows[0], path[0] - path[1]), (rows[-1], path[-1] - path[-2])):
            c = np.mean(row, 0); t = [[c, row[k], row[(k + 1) % sides]] for k in range(sides)]
            bag.add(t, np.tile(unit(way), (len(t) * 3, 1)), look)
def bend(points, radius, steps=5):
    """A bent pipe's path: straight runs with rounded corners."""
    out = [V(*points[0])]
    for a, p, b in zip(points, points[1:], points[2:]):
        a, p, b = V(*a), V(*p), V(*b); cut = min(radius, 0.45 * np.linalg.norm(a - p), 0.45 * np.linalg.norm(b - p))
        s, e = p + unit(a - p) * cut, p + unit(b - p) * cut
        for k in range(steps + 1): t = k / steps; out.append((1-t)**2 * s + 2*t*(1-t) * p + t*t * e)
    return out + [V(*points[-1])]

def rbox(bag, size, at, look, r=0.02, turned=None, steps=None, squash=None):
    """A box with rounded edges; its normals follow the rounding."""
    if steps is None:
        if min(size) < .022 or max(size) < .06: return block(bag, size, at, look, turned)
        if detail[0] < 1 and (max(size) < .3 or r < .03): return block(bag, size, at, look, turned)
        steps = 2 if r >= .04 and detail[0] == 1 else 1
    half = np.array(size, float) / 2; r = min(r, *(half * 0.98)); core = half - r; made = Bag()
    ts = [math.tan(math.pi / 4 * k / steps) for k in range(steps, 0, -1)]
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for side in (-1, 1):
            rows, ns = [], []
            line = lambda k: [(-core[k], -t) for t in ts] + [(-core[k], 0), (core[k], 0)] + [(core[k], t) for t in reversed(ts)]
            for cu, tu in line(u):
                row, nrow = [], []
                for cv, tv in line(v):
                    d = np.zeros(3); d[axis] = side; d[u] = tu; d[v] = tv; d = unit(d)
                    c = np.zeros(3); c[axis] = side * core[axis]; c[u] = cu; c[v] = cv
                    row.append(c + d * r); nrow.append(d)
                rows.append(row); ns.append(nrow)
            wear = None
            grid(made, rows, look, normals=np.array(ns))
    if squash: 
        for k, p in enumerate(made.p): made.p[k] = squash(p); made.n[k] = facet(made.p[k], 50)
    bag.extend(made, turned, at)
def block(bag, size, at, look, turned=None):
    """A plain box: twelve triangles, for what is small or many."""
    h = np.array(size, float) / 2; t = np.eye(3) if turned is None else turned; tris, ns = [], []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for s in (-1, 1):
            c = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p = np.zeros(3); p[axis], p[u], p[v] = s * h[axis], a * h[u], b * h[v]; c.append(t @ p + np.asarray(at, float))
            n = np.zeros(3); n[axis] = s; tris += [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]; ns += [[t @ n] * 3] * 2
    bag.add(tris, ns, look)
def ball(bag, radii, at, look, turned=None, rings=8, sides=12, top=1.0, bottom=-1.0):
    rings, sides = fewer(rings, 3), fewer(sides, 6); radii = np.array(radii, float); rows, ns = [], []; a0, a1 = math.asin(bottom), math.asin(top)
    for i in range(rings + 1):
        a = lerp(a0, a1, i / rings); row = [V(math.cos(a) * math.cos(2*math.pi*k/sides), math.sin(a), math.cos(a) * math.sin(2*math.pi*k/sides)) for k in range(sides)]
        rows.append([p * radii for p in row]); ns.append([unit(p / radii) for p in row])
    made = Bag(); grid(made, rows, look, closed=True, normals=np.array(ns)); bag.extend(made, turned, at)
def limb(bag, points, radii, look, sides=10):
    """A sleeve or a leg: a tube with round ends."""
    pts = [V(*p) for p in points]; a, b = unit(pts[0] - pts[1]), unit(pts[-1] - pts[-2]); r0, r1 = radii[0], radii[-1]
    path = [pts[0] + a * r0 * .95, pts[0] + a * r0 * .6, *pts, pts[-1] + b * r1 * .6, pts[-1] + b * r1 * .95]
    tube(bag, path, [r0 * .3, r0 * .8, *radii, r1 * .8, r1 * .3], look, sides)
def lathe(bag, profile, look, sides=40, axis="x", at=(0, 0, 0), angle=35, turned=None):
    """Turns a profile of (along, radius) points round an axis."""
    sides = fewer(sides, 7)
    rows = []
    for x, r in profile:
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides; c, s = math.cos(a) * r, math.sin(a) * r
            ring.append({"x": (x, c, s), "y": (s, x, c), "z": (c, s, x)}[axis])
        rows.append(ring)
    made = Bag(); grid(made, rows, look, closed=True, angle=angle)
    #  Outward by the profile's own turning sense.
    p, n = made.p[0], made.n[0]; k = "xyz".index(axis); m = p.mean(1); prof = np.array(profile); mid = V(0, 0, 0); mid[k] = prof[:, 0].mean()
    radial = m.copy(); radial[:, k] = 0; rr = np.linalg.norm(radial, axis=1); core = radial / np.maximum(rr, 1e-9)[:, None] * prof[:, 1].mean(); core[:, k] = prof[:, 0].mean()
    if (n.mean(1) * (m - core)).sum() < 0: made.p[0] = p[:, [0, 2, 1]]; made.n[0] = -n[:, [0, 2, 1]]
    bag.extend(made, turned, at)

# ---- light and file ----
def shade(bags, reach=0.55, rays=32, seed=3):
    """How much open sky each corner sees past the car itself, as the look's alpha."""
    solid = np.concatenate([np.concatenate(b.p) for b in bags]); pts = solid.reshape(-1, 3)
    tree = BVHTree.FromPolygons([Vector(p) for p in pts], [(i, i + 1, i + 2) for i in range(0, len(pts), 3)], all_triangles=True)
    rng = np.random.default_rng(seed); u = (np.arange(rays) + 0.5) / rays; ang = np.arange(rays) * 2.39996
    r, z = np.sqrt(u), np.sqrt(1 - u); fan = np.stack([r * np.cos(ang), r * np.sin(ang), z], 1)
    corners = [(p, n) for b in bags for p, n in zip(b.p, b.n)]
    p = np.concatenate([c[0].reshape(-1, 3) for c in corners]); n = np.concatenate([c[1].reshape(-1, 3) for c in corners])
    _, first, back = np.unique(np.round(np.concatenate([p * 1000, n * 8], 1)).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    def look(some):
        seen = np.zeros(len(some), np.float32)
        for m, i in enumerate(some):
            w = unit(n[i]); t = unit(np.cross(w, V(0.3, 0.9, 0.1))); s = np.cross(w, t); o = Vector(p[i] + w * 0.004); shut = 0
            for d in fan @ np.stack([t, s, w]):
                hit = tree.ray_cast(o, Vector(d), reach)[3]
                if hit is not None: shut += (1 - (hit / reach) ** 1.5 * 0.7) * smooth(.006, .045, hit)
            seen[m] = 1 - shut / rays
        return seen
    #  Shared out over a few processes, each a copy of this one.
    share = np.array_split(first, 6); pipes = []
    for some in share:
        r, w = os.pipe(); child = os.fork()
        if child == 0:
            os.close(r)
            with os.fdopen(w, "wb") as f: f.write(look(some).tobytes())
            os._exit(0)
        os.close(w); pipes.append((r, child))
    seen = []
    for r, child in pipes:
        with os.fdopen(r, "rb") as f: seen.append(np.frombuffer(f.read(), np.float32))
        os.waitpid(child, 0)
    seen = np.concatenate(seen)[back.reshape(-1)]; at = 0
    for b in bags:
        for k in range(len(b.p)):
            m = len(b.p[k]) * 3; b.a[k][..., 3] = seen[at:at + m].reshape(-1, 3); at += m
            #  What folds away is seen only once it is out.
            rig = np.round(b.a[k][..., 6] * 255); b.a[k][..., 3] = np.where((rig > 3.5) & (rig < 8.5), np.maximum(b.a[k][..., 3], .8), b.a[k][..., 3])
def write(path, meshes, extra):
    """One small file: a line of JSON, then every number in columns, each as
    its step from the one before, squeezed. carModel.ts reads it back."""
    import zlib
    head, body = {"meshes": {}, **extra}, b""
    def column(x, wide):
        """The steps between numbers, their low bytes first and their high bytes after."""
        x = np.asarray(x).astype(np.int64); step = np.diff(x, prepend=0); step = step if wide > 1 else (step + 128 & 255) - 128; step = np.where(step >= 0, step * 2, -step * 2 - 1) & ((1 << (8 * wide)) - 1)
        return b"".join(((step >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(wide))
    for name, bag in meshes.items():
        p, n, uv, a = (np.concatenate(getattr(bag, k)).reshape(-1, w) for k, w in (("p", 3), ("n", 3), ("uv", 2), ("a", 8)))
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        q = np.concatenate([np.round(p / 4 * 16383), np.round(n * 127), np.round(np.clip(uv, 0, 1) * 16383), np.round(np.clip(a[:, :3], 0, 1) * 255), np.round(np.clip(a[:, 3:4], 0, 1) * 51) * 5, np.round(np.clip(a[:, 4:], 0, 1) * 255)], 1).astype(np.int64)
        q[:, 13] = np.round(q[:, 13] / 15) * 15
        same, back = np.unique(q, axis=0, return_inverse=True); tri = back.reshape(-1, 3); tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        #  Corners in the order the triangles first meet them.
        flat = tri.reshape(-1); met, first = np.unique(flat, return_index=True); order = met[np.argsort(first)]; turned = np.zeros(len(same), np.int64); turned[order] = np.arange(len(order)); same = same[order]; flat = turned[flat]
        top = np.maximum.accumulate(np.concatenate([[-1], flat[:-1]])) + 1; back_by = top - flat
        raw = b"".join(column(same[:, k], 2 if k < 3 or 5 < k < 8 else 1) for k in range(16)) + b"".join(((back_by >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(3))
        head["meshes"][name] = {"corners": len(same), "index": int(flat.size)}
        body += raw; print(f"  {name}: {len(same)} corners, {len(tri)} triangles, {len(zlib.compress(raw, 9)) // 1024} KB")
    with open(path, "wb") as f: f.write(zlib.compress(json.dumps(head).encode() + b"\n" + body, 9))
