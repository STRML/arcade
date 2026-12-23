"""What every car here is bolted together from."""
from kit import *

S = 4.4            # metres the skin's map covers, both ways
axle = (-1.36, 1.32); hub = 0.45; track = 0.875
matte = lambda c, r=0.85, **k: Look((c, c, c * 1.03), r, **k)
rubber, plastic, black = matte(0.016, 0.9), matte(0.03, 0.72), matte(0.008, 0.95)
steel = Look((0.22, 0.213, 0.2), 0.42, 0.55, 1); dull = Look((0.1, 0.095, 0.09), 0.6, 0.6, 1); chrome = Look((0.3, 0.295, 0.28), 0.25, 0.45, 1)
cloth = Look((0.085, 0.07, 0.055), 0.95); liner = Look((0.2, 0.175, 0.14), 0.95); leather = Look((0.05, 0.035, 0.026), 0.6)
canvas = Look((0.12, 0.115, 0.07), 0.95); case = Look((0.045, 0.05, 0.05), 0.55, 0.4); strap = Look((0.35, 0.16, 0.03), 0.8)
reflector, bulb, tail, amber, jacket, roofbulb = (Look((1, 1, 1), 0.85 if c == 7 else 0.2, 0, c) for c in (2, 3, 4, 5, 7, 8))
coat = Look((.05, .055, .058), .9)
skin_tone, hair, cap = Look((0.36, 0.2, 0.13), 0.6), Look((0.03, 0.018, 0.012), 0.9), Look((0.55, 0.5, 0.4), 0.95)
body, frontdoor, reardoor, bonnet, gate, wing = (Look((1, 1, 1), 0.4, 0, c) for c in range(6))

def spread(p, n):
    """Where a triangle lies on the skin's map: side, top, nose or tail."""
    way = n.mean(1); a = np.abs(way); uv = np.zeros((len(p), 3, 2)); ax = np.abs(p[..., 0])
    side = (a[:, 0] >= a[:, 1]) & (a[:, 0] >= a[:, 2]); top = ~side & (a[:, 1] >= a[:, 2]); nose = ~side & ~top & (way[:, 2] < 0); rear = ~side & ~top & ~nose
    uv[..., 0] = p[..., 2] + 2.2; uv[side, :, 1] = 1.75 - p[side, :, 1]; uv[top, :, 1] = 1.45 + ax[top]
    uv[nose, :, 0] = ax[nose]; uv[rear, :, 0] = 1.1 + ax[rear]
    for w in (nose, rear): uv[w, :, 1] = 2.45 + 1.75 - p[w, :, 1]
    return uv / S

class Shell:
    """Walls round a rounded box whose ends, width and lean change with height."""
    def __init__(self, front, rear, half, y, r=0.09, swell=(0.05, 0.03), bow=0.03):
        self.f, self.e, self.h, self.r, self.swell, self.bow = front, rear, half, r, swell, bow
        z0, z1 = front(y) + swell[0] + r, rear(y) - swell[1] - r; a = half(y) - r; q = r * math.pi / 2
        self.at = np.cumsum([0, a, q, z1 - z0, q, a]); self.all = self.at[-1]
    def ends(self, y): return self.f(y) + self.swell[0] + self.r, self.e(y) - self.swell[1] - self.r
    def side(self, z, y):
        a, b = self.ends(y); return lerp(self.at[2], self.at[3], (z - a) / (b - a))
    def nose(self, x, y): return self.at[1] * x / (self.h(y) - self.r)
    def tail(self, x, y): return self.all - self.nose(x, y)
    def __call__(self, u, y):
        k = max(0, min(4, int(np.searchsorted(self.at, u, "right")) - 1)); t = (u - self.at[k]) / (self.at[k + 1] - self.at[k])
        w, r = self.h(y), self.r; a, b = self.ends(y); mid, span = (a + b) / 2, (b - a) / 2
        bowed = lambda z: self.bow * min(1.3, abs((z - mid) / span)) ** 2.5
        if k == 0: x = t * (w - r); return V(x * (1 - self.bow / w), y, a - r - self.swell[0] * (1 - (x / (w - r)) ** 2) )
        if k == 1: g = t * math.pi / 2; return V(w - r - self.bow + r * math.sin(g), y, a - r * math.cos(g))
        if k == 2: z = lerp(a, b, t); return V(w - bowed(z), y, z)
        if k == 3: g = t * math.pi / 2; return V(w - r - self.bow + r * math.cos(g), y, b + r * math.sin(g))
        x = (1 - t) * (w - r); return V(x * (1 - self.bow / w), y, b + r + self.swell[1] * (1 - (x / (w - r)) ** 2))
    def columns(self, step=0.075):
        out = []
        for k in range(5): n = 5 if k in (1, 3) else max(2, round((self.at[k + 1] - self.at[k]) / step)); out += [lerp(self.at[k], self.at[k + 1], j / n) for j in range(n)]
        return out[1:]
    def out(self, y, u):
        e = 1e-3; d = self(u + e, y) - self(u - e, y); return unit(V(-d[2], 0, d[0]) * (1 if np.dot(V(-d[2], 0, d[0]), self(u, y) * V(1, 0, 0.3)) > 0 else -1))

def walls(shell, low, high, notches=(), arches=()):
    """The outline of a shell's half: up its nose's middle, round, and back."""
    outer = [(0, low(0))]
    def base(u0, u1):
        n = max(1, round((u1 - u0) / 0.06)); return [(lerp(u0, u1, k / n), low(lerp(u0, u1, k / n))) for k in range(n + 1)]
    at = 0
    for arch in arches: outer += base(at, arch[0][0])[1:] + list(arch); at = arch[-1][0]
    outer += base(at, shell.all)[1:]
    for loop in [n for n in notches if n[0] == "tail"]: outer += loop[1]
    n = 90; outer += [(shell.all * (1 - k / n), high(shell.all * (1 - k / n))) for k in range(n + 1)]
    for loop in [n for n in notches if n[0] == "nose"]: outer += loop[1]
    return outer

def cap(bag, shell, top, bend, crown, look, z0, z1, uv=spread, wear=0.5, panel=None, door=None, raised=None, creases=()):
    """Rolls a shell's rim over and closes it with a deck between z0 and z1.
    What stands over the `door`, two places along z, opens with it. `raised`
    is how much higher the deck stands at (x, z), folded along x = `creases`."""
    raised = raised or (lambda x, z: 0)
    us = np.linspace(0, shell.all, 110)
    if door: us = np.unique(np.concatenate([us, [shell.side(z, 1.0) for z in door]]))
    rows, ns, edge, ws = [], [], [], []
    for u in us:
        p = shell(u, 1.0)
        for _ in range(3): p = shell(u, top(p[2]) - bend)
        h = shell.out(p[1], max(1e-3, min(shell.all - 1e-3, u))); row, nrow = [], []
        if u == 0 or u == us[-1]: h = V(0, 0, math.copysign(1, p[2]))
        for k in range(6):
            a = math.pi / 2 * k / 5; q = p - h * bend * (1 - math.cos(a)); q[1] = top(q[2]) - bend + bend * math.sin(a)
            row.append(q); nrow.append(unit(h * math.cos(a) + V(0, math.sin(a), 0)))
        rows.append(row); ns.append(nrow); edge.append(row[-1]); ws.append([wear * math.sin(math.pi * k / 5) for k in range(6)])
    k = len(bag.p); grid(bag, rows, look, uv=uv, normals=np.array(ns), wear=np.array(ws))
    if door: m = bag.p[k].mean(1); bag.a[k][(m[:, 0] > .5) & (m[:, 2] > door[0]) & (m[:, 2] < door[1]), :, 6] = 9 / 255
    edge = np.array(edge)
    for a, b, l in ([(z0, z1, look)] if panel is None else panel):
        rim = [(p[0], p[2]) for p in edge if a < p[2] < b]
        wide = lambda z: float(np.interp(z, *zip(*sorted((p[2], p[0]) for p in edge if p[0] > 0.3)))) if True else 0
        outer = ([(0, a), (wide(a), a)] if a > edge[0][2] + 0.01 else []) + rim + ([(wide(b), b), (0, b)] if b < edge[-1][2] - 0.01 else [])
        lift = lambda x, z: V(x, top(z) + crown * max(0, 1 - (x / max(0.2, wide(z))) ** 2) ** 2 * smooth(0, .5, z - edge[0][2]) * smooth(0, .5, edge[-1][2] - z) + raised(x, z), z)
        patch(bag, lift, outer, l, us=sorted([u for u in np.arange(0.06, 1, 0.08) if all(abs(u - c) > .04 for c in creases)] + [c + d for c in creases for d in (-.02, -.007, .007, .02)]), vs=np.arange(-2.2, 2.2, 0.08), step=0.08, out=lambda p: (0, 1, 0), uv=uv)
    return edge

def fold_up(edge, tall, z0, z1, wide=.018):
    """A hood's raised middle: up over one hard fold at x = edge, fading at both ends."""
    return lambda x, z: tall * smooth(edge + wide, edge - wide, abs(x)) * smooth(z0, z0 + .22, z) * smooth(z1, z1 - .16, z)
def scoop(hs, hp, deck, x0, x1, z0, z1, tall, slats=0):
    """Air for the engine: a pressed hump on the hood from x0 to x1, open at
    its front z0 and run out at z1. x0 0 is half of one on the middle line."""
    n, m = 13, 14; mid = x0 <= 0
    def row(z, off=0.0):
        k = (z - z0) / (z1 - z0); h = tall * (smooth(-.05, .12, k) * .12 + .88) * (1 - smooth(.25, 1, k)) - off; pinch = .02 * k; out = []
        for t in np.linspace(0, 1, m):
            a = t if mid else 2 * t - 1; w = x1 - pinch if mid else (x1 - x0) / 2 - pinch; c = 0 if mid else (x0 + x1) / 2
            s = min(1, abs(a) * 1.18); up = (1 - s ** 6) ** .5 if s < 1 else 0; x = c + a * (w - off * .8); out.append(V(x, deck(x, z) + max(h, 0) * up - (.004 if up == 0 else 0), z))
        return out
    rows = [row(z) for z in z0 + (z1 - z0) * np.linspace(0, 1, n) ** 1.2]; grid(hs, [r[::-1] for r in rows], bonnet, uv=spread, angle=50)
    inner = [row(z0, .010), [p + V(0, -.004, .07) for p in row(z0, .014)]]; grid(hs, [rows[0], inner[0]], bonnet, uv=spread, angle=20); t = Bag(); grid(t, inner, black); hp.extend(t)
    foot = [V(p[0], deck(p[0], z0 + .06) + .002, z0 + .06) for p in inner[1]]; grid(hp, [inner[1], foot], black)
    if slats:
        for k in range(1, slats + 1): y = tall * k / (slats + 1); w = x1 * .74 if mid else (x1 - x0) * .7; c = w / 2 if mid else (x0 + x1) / 2; rbox(hp, (w, .006, .02), (c, deck(c, z0) + y, z0 + .02), trim, .002)

def arch_line(shell, z, reach, rise, power=2.6, low=0.42, n=26):
    """A wheel's opening, front foot to back foot, as (u, y) on the shell."""
    out = []
    for k in range(n + 1):
        a = math.pi * (1 - k / n); c, s = math.cos(a), math.sin(a)
        y = max(low, hub + rise * abs(s) ** (2 / power)) if 0 < k < n else low; out.append((shell.side(z + reach * math.copysign(abs(c) ** (2 / power), c), y), y))
    return out
def on(shell, loop, out=1):
    p = np.array([shell(u, y) for u, y in loop]); _, n = lay(shell, np.array(loop)); return p, n
def flare(bag, shell, line, look, out=0.07, wide=0.06):
    p, n = on(shell, dense(line, 0.09, False))
    sweep(bag, p, n, [(-wide, -0.004), (-wide * .93, 0.012), (-wide * .45, out * .7), (-0.004, out), (0.016, out * .97), (0.018, out * .8), (0.012, -0.06), (0.0, -0.06)], look, angle=30)
def seal(bag, shell, loop, look, wide=0.013, tall=0.008, closed=True, offset=0.0):
    p, n = on(shell, dense(loop, 0.12, closed)); p = p + n * offset
    sweep(bag, p, n, [(-wide, -0.012), (-wide * .7, tall), (wide * .7, tall), (wide, -0.012)], look, closed=closed, angle=50)

def well(bag, reach=0.56, z=0, back=0.5, rise=0.53):
    """The dark a wheel turns in."""
    ring = [V(0, hub + rise * math.sin(a), z + reach * math.cos(a)) for a in np.linspace(-0.36, math.pi + 0.36, 20)]
    rows = [[p + V(x, 0, 0) for x in (0.80, (.82 + back) / 2, back)] for p in ring]; made = Bag(); grid(made, rows, black, angle=60)
    p, n = made.p[0], made.n[0]; m = p.mean(1) - V(0, hub, z); m[:, 0] = 0; bad = (n.mean(1) * m).sum(1) > 0
    p[bad] = p[bad][:, [0, 2, 1]]; n[bad] *= -1; bag.extend(made)
    c = V(back, hub, z); pts = [q * V(0, 1, 1) + V(back, 0, 0) for q in ring]; bag.add([[c, a, b] for a, b in zip(pts, pts[1:])], np.tile([1., 0, 0], ((len(pts) - 1) * 3, 1)), black)

def lamp(bag, glass, x, y, z, r, deep=0.06, way=-1, light=bulb, rim=chrome, lens=True):
    """A round lamp with a dish, a bulb and a fluted glass, looking along z."""
    lathe(bag, [(0, r * 1.12), (way * 0.012, r * 1.1), (way * 0.014, r * 1.0), (0, r * .98)], rim, 28, "z", (x, y, z))
    dish = [(-way * deep * (1 - (k / 6) ** 2), r * (0.12 + 0.86 * k / 6)) for k in range(7)]; rows, ns = [], []
    for d, q in dish: rows.append([V(x + q * math.cos(a), y + q * math.sin(a), z + d) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)])
    for d, q in dish: ns.append([unit(V(-math.cos(a) * q / r, -math.sin(a) * q / r, way * 0.7)) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)])
    uvs = lambda p, n: np.stack([(p[..., 0] - x) / r * .5 + .5, (p[..., 1] - y) / r * .5 + .5], -1)
    grid(bag, rows, Look((1, 1, 1), 0.2, 0, light.code - 1 if light is bulb else light.code), closed=True, normals=np.array(ns), uv=uvs)
    ball(bag, (r * .17, r * .17, r * .26), (x, y, z - way * deep * .62), light, rings=5, sides=8)
    if lens:
        rows, ns = [], []
        for k in range(5): q = r * k / 4 + 1e-4; rows.append([V(x + q * math.cos(a), y + q * math.sin(a), z + way * (0.004 + r * .14 * (1 - (k / 4) ** 2))) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)]); ns.append([unit(V(math.cos(a) * k * .09, math.sin(a) * k * .09, way)) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)])
        grid(glass, rows, Look((1, 1, 1), 0.1, 0, 3), closed=True, normals=np.array(ns), uv=uvs)

def seat(bag, x, z, look=cloth, wide=0.5, high=0.6):
    rbox(bag, (wide, 0.15, 0.52), (x, 0.78, z - 0.12), look, 0.05, turn("x", 0.08)); lean = turn("x", 0.2)
    rbox(bag, (wide * .96, high, 0.13), (x, 0.82 + high / 2, z + 0.2 + high * .1), look, 0.05, lean)
    for s in (-1, 1): rbox(bag, (0.07, high * .75, 0.17), (x + s * wide * .44, 0.82 + high * .42, z + 0.17 + high * .08), look, 0.03, lean)
    rbox(bag, (0.23, 0.13, 0.08), (x, 0.885 + high, z + 0.26 + high * .19), look, 0.04, lean)
    for s in (-1, 1): tube(bag, [(x + s * .06, .8 + high, z + .24 + high * .14), (x + s * .06, .9 + high, z + .26 + high * .17)], 0.008, dull, 6)

def bump(x, wide): return np.exp(-(x / wide) ** 2)
def face(b, beard):
    """A head of one skin: brow, nose, cheeks and jaw pushed out of a ball."""
    n, m = (34, 40) if detail[0] == 1 else (12, 14); rows, tint = [], []
    for i in range(n + 1):
        lat = math.pi * (i / n - .5); row = []
        for k in range(m):
            a = 2 * math.pi * k / m + math.pi / 2; d = V(math.cos(lat) * math.cos(a), math.sin(lat), math.cos(lat) * math.sin(a))
            p = d * V(.077, .118, .097); f = max(0, -d[2]); y, x = p[1], abs(p[0]); low = smooth(.0, -.09, y)
            p[0] *= 1 - .2 * low + .05 * bump(y - .005, .03) * f; p[2] += .02 * low * max(0, d[2])
            p[2] -= f * (.016 * bump(y + .092, .022) * bump(x, .03) + .03 * bump(x, .0135) * bump(y + .016, .021) + .012 * bump(x, .011) * bump(y - .012, .02) + .007 * bump(y - .036, .012) + .005 * bump(x - .042, .016) * bump(y + .012, .018) + .005 * bump(y + .052, .008) * bump(x, .024))
            p[2] += f * (.013 * bump(x - .031, .014) * bump(y - .016, .011) + .003 * bump(y + .0585, .004) * bump(x, .024))
            if beard: p += d * (.011 if y < -.03 and (y < -.066 or x > .03 or y > -.043) and d[2] < .35 else 0) * f ** .4
            row.append(p)
        rows.append(row)
    t = Bag(); grid(t, rows[::-1], skin_tone, closed=True, angle=70); q = t.p[0]; x, y, z = np.abs(q[..., 0]), q[..., 1], q[..., 2]; c = t.a[0][..., :3] ** 2; front = z < -.02
    def paint(where, tone, much): c[:] = c * (1 - (where * much)[..., None]) + np.array(tone) * (where * much)[..., None]
    paint(front * bump(x - .05, .02) * bump(y + .02, .025), (.42, .15, .1), .5); paint(front * bump(x - .031, .016) * bump(y - .02, .012), (.13, .06, .04), .6)
    paint(front * bump(y + .058, .006) * bump(x, .026), (.2, .06, .05), .9)
    if beard: paint((y < -.028) * ((y < -.064) | (x > .026) | (y > -.045)) * (z < .03) * 1.0, (.11, .07, .045), .92)
    else: paint((y < -.035) * front * 1.0, (.2, .13, .1), .28)
    paint((y > .03) * (z > -.035) * 1.0 + (z > .015) * (y > -.05), hair.color, 1.0) if True else None
    t.a[0][..., :3] = np.sqrt(np.clip(c, 0, 1)); b.extend(t)
    for s in (-1, 1):
        ball(b, (.0125, .0085, .008), (s * .031, .015, -.0755), Look((.55, .53, .5), .25), rings=6, sides=10); ball(b, (.0058, .0066, .004), (s * .031, .0145, -.0825), Look((.02, .014, .01), .15), rings=4, sides=8)
        rbox(b, (.03, .0075, .012), (s * .031, .04, -.0885), hair, .003, turn("z", s * -.12)); ball(b, (.009, .022, .014), (s * .079, .004, .006), skin_tone, turn("y", s * .35), rings=5, sides=8)

def hand(b, at, side):
    """A fist closed on the rim: palm behind it, fingers over it, the thumb along."""
    t = Bag(); ball(t, (.036, .044, .026), (0, 0, .028), skin_tone, rings=6, sides=10)
    for k in range(4): y = .030 - k * .0195; limb(t, [(0, y, .022), (side * -.024, y, .004), (side * -.018, y - .002, -.019), (side * .010, y - .003, -.021)], [.0098, .0096, .009, .008], skin_tone, 6)
    limb(t, [(side * -.02, .018, .032), (side * -.034, .045, .016)], [.012, .0095], skin_tone, 6); b.extend(t, turn("x", -.45) @ turn("z", side * -.55), at)

def driver(bag, x=-0.36, z=0.1, y=0.0, wears="cap"):
    """Sat forward with both hands on the wheel. The head is a part of its own
    (rig 3); the rest leans and gives with the car (rig 11, carData.ts)."""
    b = Bag(); hip, neck = V(x, 0.92 + y, z + 0.06), V(x, 1.3 + y, z + 0.13); wheel = V(x - .01, 1.1 + y, z - .37); t = turn("x", -.45)
    chest = Bag(); limb(chest, [V(0, -.38, -.07), V(0, -.24, -.045), V(0, -.1, -.01), V(0, -.01, .0)], [.155, .165, .178, .09], jacket, 18)
    for q, n in zip(chest.p, chest.n): q[..., 2] *= .74; q[..., 0] *= 1.08; n[..., 2] /= .74; n /= np.linalg.norm(n, axis=-1, keepdims=True)
    b.extend(chest, move=neck); limb(b, [neck + V(0, -.05, .005), neck + V(0, .075, -.012)], [.054, .05], skin_tone, 12)
    lathe(b, [(-.045, .083), (-.02, .078), (.022, .068), (.03, .063), (.012, .058)], jacket, 16, "y", neck + V(0, .0, .002), turned=turn("x", -.16))
    # the belt, from over one shoulder to the far hip, and the coat's zip
    tube(b, [neck + V(s, h, d) for s, h, d in ((-.16, .03, .06), (-.135, .03, -.05), (-.07, -.06, -.131), (.02, -.17, -.158), (.12, -.3, -.14))], .013, Look((.1, .1, .1), .7), 6)
    tube(b, [neck + V(0, h, d) for h, d in ((-.03, -.085), (-.1, -.137), (-.2, -.16), (-.32, -.165))], .004, steel, 5)
    for s in (-1, 1):
        rim_at = wheel + t @ V(s * .160, .092, 0); shoulder, elbow = neck + V(s * .185, -.07, .0), V(x + s * .285, 1.015 + y, z - .10); wrist = rim_at + V(s * .012, -.034, .068)
        # one sleeve from the collar over the shoulder to the cuff, its cloth
        # bunched above and below the elbow
        line = [neck + V(s * .05, -.045, .004), neck + V(s * .115, -.052, .004), shoulder + V(s * -.012, .0, 0), lerp(shoulder, elbow, .3) + V(s * .012, 0, .004), lerp(shoulder, elbow, .55) + V(s * .012, 0, .004), lerp(shoulder, elbow, .7) + V(s * .009, 0, .004), lerp(shoulder, elbow, .84), elbow + V(0, -.004, .008), lerp(elbow, wrist, .16), lerp(elbow, wrist, .3), lerp(elbow, wrist, .55), wrist]
        limb(b, line, [.062, .072, .079, .069, .0655, .0585, .064, .0545, .06, .0515, .049, .038], jacket, 12)
        limb(b, [lerp(elbow, wrist, .92), wrist + (wrist - elbow) * .03], [.043, .042], Look((.03, .03, .032), .9), 12); hand(b, rim_at, s)
        limb(b, [V(x + s * .1, .87 + y, z), V(x + s * .13, .9 + y, z - .42), V(x + s * .11, .68 + y, z - .6)], [.085, .07, .05], Look((.03, .04, .07), .95))
    bag.extend(b, rig=11)
    h = Bag(); face(h, wears == "straw")
    if wears == "cap":
        ball(h, (.0835, .083, .104), (0, .036, .004), jacket, rings=8, sides=22, bottom=.0); lathe(h, [(-.012, .001), (0, .009), (.006, .001)], jacket, 8, "y", (0, .119, .004))
        n, m = 6, 14; rows = [[V(math.sin(a) * (.079 + .0 * r) * (1 - .12 * r * abs(math.sin(a))), .044 - .030 * r * r - .035 * math.sin(a) ** 2 * (.4 + r) + .006, -math.cos(a) * (.098 + .068 * r) + .004) for a in np.linspace(-1.05, 1.05, m)] for r in np.linspace(0, 1, n)]
        grid(h, rows, jacket); grid(h, [[p - V(0, .004, 0) for p in r] for r in rows], Look((.03, .03, .03), .9), normals=np.tile(V(0, -1, .1), (n, m, 1)))
        rbox(h, (.05, .026, .006), (0, .072, -.0915), Look((.6, .57, .48), .8), .003, turn("x", .35))
    elif wears == "straw":
        straw = Look((.5, .36, .16), .95); lathe(h, [(.0, .16), (.006, .162), (.002, .13), (-.002, .094), (.03, .092), (.075, .083), (.09, .066), (.082, .03), (.088, .001)][::-1], straw, 28, "y", (0, .042, .008), turned=turn("x", .1)); h.p[-1][..., 1] += .9 * np.maximum(0, np.abs(h.p[-1][..., 0]) - .09) ** 1.1
        lathe(h, [(.004, .096), (.004, .099), (.026, .097), (.026, .094)], Look((.05, .025, .02), .9), 24, "y", (0, .042, .008), turned=turn("x", .1))
    else:
        ball(h, (.086, .092, .106), (0, .026, .014), hair, rings=9, sides=20, bottom=-.35); ball(h, (.036, .036, .034), (0, .085, .098), hair, rings=6, sides=10)
        for k in range(5): tube(h, [(s * (.02 + .012 * k), .112 - .004 * k * k * .6, -.02 + dz) for s, dz in ((-1, .0), (0, -.045), (1, .0))], .006, hair, 5)
        ring = [(math.cos(a) * .096, .02 + math.sin(a) * .106, .012) for a in np.linspace(-.05, math.pi + .05, 16)]; tube(h, ring, .008, black, 6)
        for s in (-1, 1): lathe(h, [(-.016, .001), (-.016, .03), (.01, .034), (.014, .026)], black, 14, "x", (s * .09, .008, .01))
        tube(h, [(-.094, -.006, -.006), (-.085, -.045, -.06), (-.045, -.062, -.098)], .003, black, 5); ball(h, (.009, .007, .007), (-.04, -.063, -.1), black, rings=4, sides=6)
    at = neck + V(0, .06, -.01); bag.extend(h, turn("x", .03), move=at + V(0, .112, -.012), rig=3); return at

def wheel_ring(into, x, y, z, lean=0.45):
    """Turned by the driver's hands (rig 13)."""
    bag = Bag(); t = turn("x", -lean); ring = [V(x, y, z) + t @ V(.185 * math.cos(a), .185 * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 26, endpoint=False)]
    tube(bag, ring, 0.014, plastic, 8, closed=True); ball(bag, (.05, .05, .025), (x, y, z), plastic, t)
    for a in (0.2, math.pi - .2, -math.pi / 2): tube(bag, [V(x, y, z), V(x, y, z) + t @ V(.18 * math.cos(a), .18 * math.sin(a), 0)], .011, plastic, 6)
    into.extend(bag, rig=13); tube(into, [V(x, y, z), V(x, y - .12, z - .3)], .025, plastic, 8)

def underneath(bag):
    """Seen when a car is in the air: axles, shaft, exhaust, rails, tank."""
    rust = Look((.12, .07, .045), .8, .8, 1)
    for z in axle: tube(bag, [(-.78, hub - .1, z), (.78, hub - .1, z)], .045, dull, 10)
    ball(bag, (.17, .15, .17), (.05, hub - .1, axle[1]), dull); ball(bag, (.13, .13, .15), (-.15, hub - .1, axle[0]), dull)
    tube(bag, [(.05, .37, axle[1] - .1), (.03, .42, -.35)], .032, dull); rbox(bag, (.36, .26, .7), (.0, .46, -.62), dull, .08)
    tube(bag, bend([(-.2, .42, -1.0), (-.3, .39, -.4), (-.32, .39, .4), (-.32, .39, 1.0), (-.44, .47, 1.35), (-.5, .42, 2.12)], .15), .028, rust); tube(bag, [(-.32, .39, .3), (-.32, .39, .88)], .085, rust, 14)
    #  A second tail, off the silencer and round behind the tank.
    tube(bag, [(.5, .42, 1.42), (.5, .42, 2.12)], .028, rust)
    for s in (-1, 1): lathe(bag, [(0, .044), (.06, .047), (.06, .036), (-.05, .034)], rust, 12, "z", (s * .5, .42, 2.12))
    for s in (-1, 1):
        rbox(bag, (.07, .12, 4.0), (s * .52, .48, 0), dull, .015); rbox(bag, (.05, .035, 1.1), (s * .52, .36, axle[1]), dull, .012); rbox(bag, (.05, .035, 1.0), (s * .52, .36, axle[0]), dull, .012)
        for z in axle: tube(bag, [(s * .6, .38, z + .1), (s * .56, .8, z + .06)], .028, Look((.3, .22, .03), .5, .3, 1)); lathe(bag, [(k * .035 - .12, .055 + .008 * (k % 2)) for k in range(9)], black, 10, "y", (s * .5, .55, z))
    for z in (-.7, .1, .9): rbox(bag, (1.05, .06, .09), (0, .47, z), dull, .012)
    rbox(bag, (.5, .17, .62), (.22, .44, 1.78), Look((.05, .05, .055), .7), .06); rbox(bag, (1.0, .02, .7), (0, .4, -1.72), dull, .008, turn("x", .18)); floor = Look((.155, .135, .11), .85, .45, 1)
    rbox(bag, (1.5, .02, 4.0), (0, .545, 0), floor, .008)
    # the floor's pressed ribs, and the tunnel over the shaft
    for s in (-1, 1):
        for k in range(3): rbox(bag, (.05, .02, .95), (s * (.2 + .11 * k), .533, -.2), floor, .009); rbox(bag, (.05, .02, .6), (s * (.2 + .11 * k), .533, .62), floor, .009)
    tube(bag, [(-.44, .5, -1.5), (-.44, .5, 1.6)], .009, rust, 6); tube(bag, [(.42, .5, -1.2), (.42, .5, 1.5)], .009, dull, 6)

def tyre():
    """A tall old all-terrain tire, turned round x."""
    bag = Bag(); w = .125; prof = [(-.098, .235), (-.112, .25), (-w, .30), (-w - .003, .345), (-w * .97, .395), (-.112, .42), (-.1, .433), (0, .437), (.1, .433), (.112, .42), (w * .97, .395), (w + .003, .345), (w, .30), (.112, .25), (.098, .235)]
    lathe(bag, prof, rubber, 32, "x")
    for s in (-1, 1):
        lathe(bag, [(s * (w + .001), .318), (s * (w + .007), .322), (s * (w + .007), .328), (s * (w + .001), .333)], rubber, 28, "x")
        for k in range(24):
            a = 2 * math.pi * (k + (.5 if s > 0 else 0)) / 24; t = turn("x", a)
            block(bag, (.062, .02, .07), t @ V(s * .086, .441, 0), rubber, t @ turn("y", s * .22))
            block(bag, (.026, .036, .052), t @ V(s * .122, .41, 0), rubber, t @ turn("z", s * -.5)); block(bag, (.04, .018, .052), t @ turn("x", .12) @ V(s * .028, .442, 0), rubber, t @ turn("x", .12) @ turn("y", -s * .5))
    return bag
def steelie():
    """A pressed steel wheel, its face to +x."""
    bag = Bag(); paint = Look((.105, .1, .09), .62, .6, 1)
    lathe(bag, [(.1, .238), (.108, .243), (.112, .236), (.1, .222), (.07, .214), (-.07, .2), (-.095, .222), (-.108, .243), (-.1, .238)], paint, 30, "x")
    deep = curve((0, .055), (.055, .055), (.075, .035), (.12, .05), (.165, .045), (.205, .02), (.216, .02)); ring = lambda r, n: [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    holes = [[(.158 * math.cos(b) + .02 * (math.cos(b) * math.cos(a) - 1.35 * math.sin(b) * math.sin(a)), .158 * math.sin(b) + .02 * (math.sin(b) * math.cos(a) + 1.35 * math.cos(b) * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)] for b in np.arange(8) * math.pi / 4]
    patch(bag, lambda y, z: V(deep(math.hypot(y, z)), y, z), ring(.214, 28), paint, holes, np.arange(-.21, .22, .045), np.arange(-.21, .22, .045), .05, out=lambda p: (1, 0, 0), lip=.012)
    lathe(bag, [(.05, .04), (.085, .038), (.09, .03), (.092, .0001)], dull, 16, "x")
    for k in range(5): a = 2 * math.pi * k / 5; tube(bag, [(.03, .066 * math.cos(a), .066 * math.sin(a)), (.06, .066 * math.cos(a), .066 * math.sin(a))], .01, chrome, 6)
    rows = [[V(-.02, r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False)] for r in (.05, .205)]
    grid(bag, rows, black, closed=True, normals=np.tile([1., 0, 0], (2, 24, 1))); lathe(bag, [(-.09, .15), (-.02, .15), (-.02, .03)], Look((.13, .06, .035), .8, .6, 1), 20, "x")
    return bag
def plain_wheel():
    """The same wheel for far off, on a low graphics setting: no lugs, its holes painted on."""
    bag = Bag(); paint = Look((.105, .1, .09), .62, .6, 1); w = .126
    lathe(bag, [(-.1, .235), (-w, .31), (-w, .39), (-.1, .436), (.1, .436), (w, .39), (w, .31), (.1, .235)], rubber, 18, "x")
    lathe(bag, [(.1, .238), (.112, .236), (.07, .214), (-.07, .2), (-.108, .243)], paint, 18, "x")
    holes = Look((.065, .062, .056), .7, .5, 1); ring = lambda r, x, n=16: [V(x, r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    out = np.tile([1., 0, 0], (2, 16, 1))
    for (r0, x0), (r1, x1), look in (((.055, .055), (.12, .05), paint), ((.12, .05), (.138, .049), paint), ((.138, .049), (.178, .04), holes), ((.178, .04), (.216, .02), paint)): grid(bag, [ring(r0, x0), ring(r1, x1)], look, closed=True, normals=out)
    lathe(bag, [(.05, .055), (.09, .034), (.092, .0001)], dull, 8, "x")
    return bag

trim = matte(.028, .75, wear=.35)
def swings(look): return look.but(rig=9)     # what hangs on the front door
def sheds(look): return look.but(rig=12)     # what a slam knocks off the door
def rides(look): return look.but(rig=10)     # what a hard landing throws off
def doorway(b, low, loop):
    """The edge of the front door and of the hole it leaves, under the skin."""
    p, n = on(low, dense(loop, .1)); q = p.mean(0) * V(0, 1, 1)
    sweep(b, p, n, [(-.016, -.045), (-.016, -.006), (.016, -.006), (.016, -.045)], trim, closed=True)
    sweep(b, p + (q - p) * V(0, .03, .03), n, [(-.02, -.06), (-.02, -.008), (.02, -.008), (.02, -.06)], swings(trim), closed=True)
off = lambda a, b: abs(a[0]) > 1e-3 or abs(b[0]) > 1e-3   # a fold on the middle line would be seen twice
local = lambda x0, x1, y0, y1, k=0: (lambda p, n: np.stack([(p[..., k] - x0) / (x1 - x0), (p[..., 1] - y0) / (y1 - y0)], -1))
rusty = lambda u, y, p: 0.9 * smooth(.1, .0, min(abs(math.hypot((p[2] - z) / .545, (y - hub) / .5) - 1) for z in axle)) + .5 * smooth(.52, .42, y)
def rim(shell, top, bend, y=1.0):
    """How high a shell's wall climbs at u, under a deck of height top(z)."""
    def high(u):
        p = shell(u, y)
        for _ in range(3): p = shell(u, top(p[2]) - bend)
        return p[1]
    return high

def greenhouse(hs, hp, hg, up, roof, rb, hw, windows, front, back, inset=(.012, .03), gutter=True, base=1.05, door=()):
    """Pillars, roof, panes and seals. windows are loops of (z, y); front and
    back are the heights of the screens' lower and upper edges. The first window
    is the `door`'s, whose frame that loop goes round."""
    eave = rim(up, roof, rb, 1.6)
    windows = [[(up.side(z, y), y) for z, y in dense(fillet(loop, .045), .06)] for loop in windows]
    def screen(k, wide, y0, y1): return [(k(0, y1), y1), *[(k(x, y), y) for x, y in dense(fillet([(0, y1), (wide(y1), y1), (wide(y0), y0), (0, y0)], [0, .05, .05, 0]), .06, False)][1:-1], (k(0, y0), y0)]
    front = screen(up.nose, lambda y: hw(y) - up.r - inset[0], *front); back = screen(up.tail, lambda y: hw(y) - up.r - inset[1], *back)
    frame = walls(up, lambda u: base - .05, eave, [("nose", front), ("tail", back[::-1])]); cols = up.columns()
    hung = [(up.side(z, y), y) for z, y in door]; lining = Look((.09, .08, .068), .9)
    patch(hs, up, frame, body, windows[1:], cols, [base, 1.1, 1.2, 1.3, 1.4, 1.5, 1.58], .05, lip=.028, lip_look=body, uv=spread, keep=off, parts=[(windows[0], None), (hung, swings(body))])
    patch(hp, up, frame, lining, windows[1:], up.columns(.2), [1.2, 1.4], .1, offset=.026, out=lambda p: (-p[0], 0, -p[2]), parts=[(windows[0], None), (hung, swings(lining))])
    p, n = on(up, dense(windows[0], .1)); sweep(hs, p, n, [(0, 0), (0, -.028)], swings(body), closed=True, uv=spread)
    cap(hs, up, roof, rb, .02, body, -9, 9, wear=.35)
    for loops, code in ((windows, 1), ([front], 0), ([back[::-1]], 2)):
        #  A pane's wear is how far in from its edge a spot lies: broken, it keeps its rim.
        for l in loops: patch(hg, up, l, Look((1, 1, 1), .06, 0, code, 9 if l is windows[0] else 0), us=cols[::2], vs=[1.2, 1.35, 1.5], step=.08, offset=-.014, uv=lambda p, n: spread(p, n), wear=lambda u, y, p, l=l: min(1, away([(u, y)], l)[0] / .16))
    for w in windows: seal(hp, up, w, swings(rubber) if w is windows[0] else rubber, .012, .007)
    seal(hp, up, front, rubber, .016, .008, closed=False); seal(hp, up, back, rubber, .018, .009, closed=False)
    if gutter:
        us = np.linspace(up.at[2] - .06, up.at[3] + .06, 40); p, n = on(up, [(u, eave(u) - .004) for u in us]); sweep(hp, p, n, [(-.008, -.004), (-.008, .012), (.004, .014), (.008, .008), (.008, -.004)], trim)

def bumper(b, z, way, zin, code, y=.555, tall=.075, look=steel, half=.76, strip=True):
    g = [V(0, y, z), V(.4, y, z - way * .008), V(half - .06, y, z - way * .03)]; c = V(half, y, z - way * .16); g += [c + V(.13 * math.sin(a), 0, way * .13 * math.cos(a)) for a in np.linspace(.15, math.pi / 2, 7)]; g += [V(half + .135, y, z - way * .24), V(half + .13, y, zin)]
    ns = [V(0, 0, way)] * 3 + [V(math.sin(a), 0, way * math.cos(a)) for a in np.linspace(.15, math.pi / 2, 7)] + [V(1, 0, 0)] * 2
    sweep(b, g, ns, [(-tall, -.045), (-tall, .0), (-tall * .78, .022), (-tall * .1, .028), (tall * .55, .022), (tall * .9, .008), (tall, -.01), (tall, -.05)], look.but(rig=code), angle=28)
    if strip: sweep(b, [p + n * .024 for p, n in zip(g, ns)], ns, [(-.026, -.004), (-.022, .014), (.022, .014), (.026, -.004)], rubber.but(rig=code))
    rbox(b, (.06, .08, .2), (.52, y, z - way * .13), dull.but(rig=code), .012)
def hooks(b, x, *ends):
    for z, w in ends: tube(b, bend([(x - .035, .47, z - w * .06), (x - .035, .43, z + w * .03), (x + .035, .43, z + w * .03), (x + .035, .47, z - w * .06)], .03), .011, Look((.4, .12, .03), .6, .5, 1), 8)
def wiper(b, x, y, z0, lean, reach, a, way=-1):
    """An arm lying on a screen that leans `lean` along z for each metre up."""
    arm = lambda r, t: V(x + r * math.cos(t), y + r * math.sin(t), z0 + lean * r * math.sin(t) + way * .013)
    tube(b, [arm(0, a), arm(reach * .5, a), arm(reach * .8, a)], .006, plastic, 6); tube(b, [arm(reach * .5, a - .28), arm(reach * .8, a), arm(reach * 1.14, a + .14)], .0065, rubber, 6); ball(b, (.02, .02, .02), arm(0, a), plastic, rings=4, sides=8)
def mirror(b, x, y, z):
    rbox(b, (.03, .13, .2), (x - .025, y, z + .015), sheds(black), .012, turn("y", -.12)); rbox(b, (.075, .165, .235), (x, y, z), sheds(trim), .04, turn("y", -.12)); limb(b, [(x - .135, y - .095, z + .005), (x - .035, y - .055, z + .005)], [.026, .024], sheds(trim))
def handle(b, low, z, y=.925, hung=lambda look: look):
    q = low(low.side(z, y), y); rbox(b, (.03, .035, .19), q + V(.02, 0, 0), hung(trim), .012); rbox(b, (.008, .055, .2), q + V(.002, 0, 0), hung(black), .003)
def aerial(b, foot, reach=1.0):
    x, y, z = foot; tube(b, [foot, (x + .01, y + .55 * reach, z + .05), (x + .02, y + .95 * reach, z + .11)], [.006, .004, .003], dull, 5); ball(b, (.018, .014, .018), foot, plastic, rings=4, sides=8)
rail = Look((.035, .035, .036), .55, .5, 1)
def spot(b, glass, x, y, z, r=.088, foot=.13):
    """A round work lamp on a rail at height y - foot."""
    lathe(b, [(.0, r * 1.11), (.05, r * 1.09), (.09, r * .68), (.1, .001)], black, 24, "z", (x, y, z)); lamp(b, glass, x, y, z, r, .05, light=roofbulb, rim=rail); tube(b, [(x, y - foot, z + .07), (x, y - r * .9, z + .05)], .017, rail, 6); rbox(b, (.07, .016, .06), (x, y - foot + .004, z + .07), rail, .004)
def spare(b, at, lying=True):
    t = Bag(); t.extend(tyre()); t.extend(steelie()); b.extend(t, turn("z", math.pi / 2) if lying else turn("z", 1.25), at)

def lining(b, s, x, thick, y, z, look):
    """A panel inside a door, with enough corners that it caves in with the skin over it."""
    ys = list(np.linspace(y[0], y[1], max(2, round((y[1] - y[0]) / .07)) + 1)); lip = .008
    line = [(x + thick, ys[0]), (x, ys[0] + lip), *((x, v) for v in ys[1:-1]), (x, ys[-1] - lip), (x + thick, ys[-1])]
    rows = [[V(s * across, v, w) for across, v in line] for w in np.linspace(z[0], z[1], max(2, round((z[1] - z[0]) / .09)) + 1)]
    t = Bag(); grid(t, rows, look); bad = t.n[0].mean(1)[:, 0] * s > .2
    if bad.any(): t.p[0] = t.p[0][:, [0, 2, 1]]; t.n[0] = -t.n[0][:, [0, 2, 1]]
    b.extend(t)

def cockpit(b, ends, roof, y=0.0, wide=1.6, door=(-.6, .27), wears="cap"):
    """Floor, dash, wheel, door cards and roof lining between two places along z."""
    a, c = ends; mid, long = (a + c) / 2, c - a; f = Bag()
    rbox(f, (1.52, .2, .34), (0, .99, -.56), plastic, .06); rbox(f, (.42, .09, .2), (-.38, 1.09, -.5), plastic, .035); rbox(f, (.32, .3, .3), (0, .82, -.42), plastic, .03)
    rbox(f, (.15, .1, .02), (.05, 1.12, -.42), Look((.05, .5, .3), .3, 0, 6), .006, turn("x", -.25)); rbox(f, (.18, .13, .03), (.05, 1.12, -.432), black, .01, turn("x", -.25))
    wheel_ring(f, -.37, 1.1, -.27); neck = driver(f, wears=wears); b.extend(f, move=(0, y, 0))
    rbox(b, (wide, .04, long), (0, .58, mid), Look((.035, .032, .03), .95), .01)
    card, back = Look((.07, .06, .05), .9), c - .12 - door[1]
    for s in (-1, 1):
        lining(b, s, .73, .05, (.58, 1.02), door, swings(card)); lining(b, s, .705, .03, (.835, .885), (sum(door) / 2 - .05, sum(door) / 2 + .25), swings(trim))
        if back > .1: lining(b, s, .675, .05, (.63, 1.05), (door[1], c - .12), card)
    lo, hi = a + .5, c - .1; patch(b, lambda x, z: V(x, roof, z), fillet([(-.62, lo), (.62, lo), (.6, hi), (-.6, hi)], .08), liner, us=np.arange(-.6, .6, .2), vs=np.arange(lo + .1, hi, .25), step=.2, out=lambda p: (0, -1, 0))
    rbox(b, (.24, .06, .02), (0, roof - .11, a + .5), black, .012); return neck + V(0, y, 0)
def rope(b, at, r=.13, turns=4):
    ring = [V(at[0] + r * math.cos(a), at[1] + .012 * math.sin(a * 3) + .018 * k / 18, at[2] + r * .85 * math.sin(a)) for k, a in enumerate(np.linspace(0, math.pi * 2 * turns, turns * 18))]; tube(b, ring, .012, Look((.32, .26, .16), .95), 6)
def bale(b, size, at, turned=None, seed=1, rig=None):
    """Pressed hay: slices side by side in a box nobody could keep square, two strings, loose ends."""
    rng = np.random.default_rng(seed); half = np.array(size) / 2; hay = Look((.47, .29, .10), .97, 0, 13); made = Bag(); fine = .032 if detail[0] == 1 else .12
    def bump(p):
        q = p * (1 - .035 * np.sort(np.abs(p) / half)[1] ** 8); wave = np.sin(np.array([p[1] * 9 + seed, p[0] * 7 + seed * 2, p[0] * 8 + p[1] * 5])) * .012
        return q + wave - unit(p) * .016 * max(0, 1 - abs((p[0] / .095 + .5) % 1 - .5) * 9) + rng.normal(0, .0045 if detail[0] == 1 else 0, 3)
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3; nu, nv = (max(3, round(half[k] * 2 / fine)) for k in (u, v))
        for s in (-1, 1):
            rows = []
            for i in range(nu + 1):
                row = []
                for j in range(nv + 1): p = np.zeros(3); p[axis] = s * half[axis]; p[u] = half[u] * (2 * i / nu - 1); p[v] = half[v] * (2 * j / nv - 1); row.append(bump(p))
                rows.append(row)
            t = Bag(); grid(t, rows, hay, angle=70); bad = (t.n[0].mean(1)[:, axis] * s) < 0; t.p[0][bad] = t.p[0][bad][:, [0, 2, 1]]; t.n[0][bad] *= -1; t.n[0][bad] = t.n[0][bad][:, [0, 2, 1]]
            #  Straw is never one color: each slice, and each few straws in it.
            m = t.p[0]; tint = .86 + .10 * np.sin(np.floor(m[..., 0] / .095) * 5.1 + seed) + .16 * np.sin(m[..., 1] * 310 + m[..., 2] * 270) * np.sin(m[..., 0] * 190); t.a[0][..., :3] *= np.clip(tint, .4, 1.2)[..., None]; made.extend(t)
    for k in (-.5, .5): tube(made, [V(k * half[0], a * (half[1] + .002), c * (half[2] + .002)) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))], .005, Look((.25, .08, .03), .8), 5, closed=True)
    if detail[0] == 1:
        for _ in range(90):
            axis = rng.integers(0, 3); p = (rng.random(3) * 2 - 1) * half * .95; p[axis] = half[axis] * rng.choice((-1, 1)); block(made, (.003, .003, .05 + .07 * rng.random()), p, hay.but(color=(.52, .35, .13)), turn("x", rng.normal(0, .7)) @ turn("y", rng.random() * 6.3))
    b.extend(made, turned, at, rig=rig)
