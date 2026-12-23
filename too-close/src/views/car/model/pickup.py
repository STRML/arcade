"""The old farm pickup: a short upright cab, a long open bed, hay in the back."""
from parts import *
from instrument import instrument

floor, front_wall = .665, .765     # the bed's floor, and where the bed begins
def build():
    skin, parts, glass = Bag(), Bag(), Bag(); hs, hp, hg = Bag(), Bag(), Bag()
    fold = .04
    width = curve((.38, .84), (.55, .88), (.72, .892), (.82, .899), (.90, .886), (1.0, .872), (1.1, .862))
    top = curve((-2.2, 1.0), (-2.0, 1.02), (-1.4, 1.055), (-.7, 1.07), (.5, 1.06), (2.2, 1.05))
    low = Shell(curve((.4, -1.98), (.6, -2.01), (.9, -2.03), (1.05, -1.99)), curve((.4, 2.05), (.6, 2.07), (.9, 2.08), (1.08, 2.08)), width, .75, r=.075, swell=(.05, .008))
    arches = [arch_line(low, z, .475, .455, 2.2) for z in axle]
    mouth = [(0, .92), (low.nose(.43, .92), .92), (low.nose(.43, .72), .72), (0, .72)]
    eye = [(low.nose(.625 + .122 * math.cos(a), .825 + .122 * math.sin(a)), .825 + .122 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 26, endpoint=False)]
    side = lambda loop: [(low.side(z, y), y) for z, y in loop]
    door = side([(-.64, .5), (-.64, 1.03), (.56, 1.03), (.56, .5)])
    patch(hs, low, walls(low, lambda u: .42 if low.at[1] < u < low.at[4] else .52, rim(low, top, fold), [("nose", mouth)], arches), body, [eye], low.columns(), [.47, .53, .59, .65, .71, .77, .82, .855, .88, .92, .96, 1.0], .05, lip=.04, parts=[(door, swings(frontdoor))], uv=spread, wear=rusty, keep=off)
    edge = cap(hs, low, top, fold, .035, body, 0, 0, panel=[(-9, -.52, bonnet), (.5, front_wall, body)], door=(-.64, .56), raised=hood, creases=(.21, .27)); scoop(hs, hp, bonnet_top(top, .035), .36, .58, -1.28, -.96, .05); doorway(hp, low, door)
    # ---- the bed: the rail turns in and drops to the floor
    us = np.linspace(0, low.all, 110); rows = []
    for u, p in zip(us, edge):
        if p[2] < front_wall: continue
        if not rows: p = V(p[0], p[1], front_wall)
        h = low.out(1.0, min(low.all - 1e-3, u)) if u < us[-1] else V(0, 0, 1); q = p - h * .022
        if u == us[-1]: q[0] = 0
        rows.append([p, q, q - h * .012 - V(0, .014, 0), V(q[0] - h[0] * .014, .97, q[2] - h[2] * .014), V(q[0] - h[0] * .02, floor + .02, q[2] - h[2] * .02), V(q[0] - h[0] * .04, floor, q[2] - h[2] * .04)])
    inward = lambda p, n: spread(p, n)
    def facing(bag, k, to):
        """Turns a new skin's triangles to face the point or line it stands round."""
        p, n = bag.p[k], bag.n[k]; bad = (n.mean(1) * (to(p.mean(1)) - p.mean(1))).sum(1) < 0; p[bad] = p[bad][:, [0, 2, 1]]; bag.uv[k][bad] = bag.uv[k][bad][:, [0, 2, 1]]; bag.a[k][bad] = bag.a[k][bad][:, [0, 2, 1]]; n[bad] = -n[bad][:, [0, 2, 1]]
    middle = lambda m: np.stack([m[:, 0] * 0, m[:, 1] * 0 + 1.6, np.clip(m[:, 2], 1.0, 1.8)], -1)
    worn = np.array([[.5, .75, .7, .45, .5, .6]] * len(rows)); k = len(hs.p); grid(hs, rows, body, uv=inward, wear=worn); facing(hs, k, middle)
    ends = [r[-1] for r in rows]; deck = [[e * V(t, 1, 1) for t in np.linspace(1, 0, 7)] for e in ends[:-1]]; k = len(hp.p); bedfloor = Look((.05, .046, .042), .85, .75, 1); grid(hp, deck, bedfloor); facing(hp, k, middle)
    for x in np.arange(.06, .82, .12): rbox(hp, (.05, .012, 1.24), (x, floor + .004, 1.39), bedfloor, .004)
    k = len(hs.p); grid(hs, [[V(x, y, front_wall + .004) for x in np.linspace(0, .85, 6)] for y in (floor, .85, 1.045)], body, uv=inward); facing(hs, k, lambda m: m + V(0, 0, 1)); patch(hp, lambda x, z: V(x, 1.052, z), [(0, front_wall - .03), (.84, front_wall - .03), (.84, front_wall + .03), (0, front_wall + .03)], trim, step=.3, out=lambda p: (0, 1, 0))
    rbox(hs, (.19, .34, 1.04), (.782, .80, axle[1]), body, .07)
    # ---- the cab
    hw = curve((1.0, .84), (1.1, .825), (1.6, .72), (1.76, .70)); roof = curve((-.5, 1.69), (-.1, 1.722), (.4, 1.722), (.75, 1.70)); rb = .065
    up = Shell(lambda y: lerp(-.77, -.40, (y - 1.03) / .66), lambda y: lerp(.735, .665, (y - 1.03) / .66), hw, 1.3, r=.1, swell=(.05, .02), bow=.012)
    greenhouse(hs, hp, hg, up, roof, rb, hw, [[(-.46, 1.1), (-.215, 1.585), (.46, 1.585), (.49, 1.1)]], (1.095, 1.6), (1.19, 1.56), inset=(.015, .07), door=[(-.62, .98), (-.58, 1.05), (-.235, 1.625), (.53, 1.625), (.56, 1.05), (.56, .98)])
    rbox(hp, (.02, .47, .022), (.765, 1.335, -.215), swings(trim), .006, turn("z", .19))       # the vent window's post
    # ---- trim down the side
    for a in arches: flare(hp, low, a, trim, .045, .04)
    well(hp, z=axle[0], reach=.5, rise=.48); well(hp, z=axle[1], reach=.5, back=.71, rise=.48)
    rbox(hp, (.2, .03, 1.16), (.86, .43, -.06), dull, .012); tube(hp, bend([(.95, .43, -.62), (.95, .43, .5)], .02), .018, steel, 8)      # a step
    handle(hp, low, .42, .955, swings); mirror(hp, .985, 1.22, -.44); tube(hp, [(.82, 1.3, -.46), (.95, 1.29, -.44)], .009, sheds(steel), 6); tube(hp, [(.86, 1.07, -.5), (.95, 1.15, -.44)], .009, sheds(steel), 6)
    for z in axle: rbox(hp, (.26, .34, .014), (.86, .35, z + .53), rubber, .005, turn("x", -.06))
    for z in (.95, 1.75): rbox(hp, (.045, .05, .08), (.838, 1.055, z), steel, .01)        # stake pockets
    # ---- the nose: lamps let into the steel, two heavy bars between them
    rbox(hp, (.5, .24, .03), (.23, .82, -1.93), black, .008)
    for y in (.755, .82, .885): rbox(hp, (.44, .03, .05), (.215, y, -2.035), chrome, .01)
    for x in (.14, .3): rbox(hp, (.014, .19, .03), (x, .82, -2.02), trim, .004)
    p, n = on(low, dense(mouth[1:3], .05, False)); sweep(hp, p, n, [(-.014, -.03), (-.014, .016), (.014, .016), (.014, -.03)], chrome)
    lathe(hp, [(.03, .124), (.03, .03), (.032, .001)], black, 20, "z", (.625, .825, -1.99)); lamp(hp, hg, .625, .825, -2.035, .108, .08)
    blink = [(low.nose(.55, .66), .625), (low.nose(.55, .66), .672), (low.nose(.70, .66), .672), (low.nose(.70, .66), .625)]
    patch(hp, low, fillet(blink, .012), amber, us=[low.nose(.6, .65), low.nose(.65, .65)], vs=[.65], step=.05, offset=.014, lip=.02, lip_look=trim, uv=local(.55, .70, .625, .672))
    bumper(hp, -2.15, -1, -1.95, 1, look=chrome, strip=False, tall=.085); hooks(hp, .5, (-2.17, -1), (2.2, 1))
    # ---- the tail: a gate with a lamp standing on each side
    bumper(hp, 2.18, 1, 1.95, 2, look=steel, strip=False, tall=.08, y=.53); rbox(hp, (.62, .012, .13), (.33, .618, 2.12), dull.but(rig=2), .004)
    a, c = low.tail(.765, .8), low.at[3] - .015
    patch(hp, low, fillet([(a, .665), (a, .985), (c, .985), (c, .665)], .02), tail, us=np.linspace(c, a, 7)[1:-1], vs=np.linspace(.7, .95, 5), step=.05, offset=.016, lip=.03, lip_look=trim, uv=lambda p, n: np.stack([np.clip((p[..., 0] - .765) / .125, 0, 1), (p[..., 1] - .665) / .32], -1))
    q, n = on(low, dense(fillet([(a, .665), (a, .985), (c, .985), (c, .665)], .02), .05)); sweep(hp, q + n * .008, n, [(-.01, -.01), (-.01, .012), (.006, .013), (.008, -.01)], chrome, closed=True)
    rbox(hp, (.10, .035, .03), (.0, 1.0, 2.095), trim, .01); tube(hp, [(.735, 1.0, 2.05), (.80, .985, 1.9), (.80, .98, 1.8)], .008, dull, 5)
    rbox(hp, (.40, .125, .008), (0, .535, 2.212), Look((.62, .6, .52), .5, 0, 10, 2), .002)
    # ---- a roll bar behind the cab, stays down to the bed
    tube(hp, bend([(.70, floor, .87), (.70, 1.55, .87), (.60, 1.80, .87), (0, 1.80, .87)], .14), .034, rail, 12); tube(hp, [(.66, 1.66, .89), (.70, 1.02, 1.62)], .027, rail, 10); tube(hp, [(.70, 1.3, .87), (0, 1.3, .87)], .02, rail, 8)
    rbox(hp, (.12, .02, .12), (.70, 1.03, 1.63), rail, .006)
    hs.join(); hp.join(); hg.join(); skin.both(hs); parts.both(hp); glass.both(hg)
    # ---- one of each
    for x in (-.5, .12): wiper(parts, x, 1.09, -.79, .56, .4, .35)
    aerial(parts, (-.76, 1.06, -.8), 1.05)
    for x in (-.4, .4): spot(parts, glass, x, 1.9, .84, .08, .1)
    load(parts); y = 1.79
    for s in (-1, 1):
        tube(parts, bend([(s * .42, y - .1, -.12), (s * .42, y, -.08), (s * .42, y, .56), (s * .42, y - .09, .6)], .05), .015, rail, 8)
        for z in (-.02, .5): rbox(parts, (.05, .1, .06), (s * .44, y - .045, z), rail, .012)
    for z in np.arange(-.06, .6, .15): tube(parts, [(-.42, y, z), (.42, y, z)], .01, rail, 6)
    inner = Bag(); rbox(inner, (1.34, .16, .5), (0, .78, .1), leather, .05, turn("x", .07)); rbox(inner, (1.34, .56, .13), (0, 1.08, .43), leather, .05, turn("x", .14)); rbox(inner, (1.5, .5, .03), (0, .88, .62), black, .01)
    neck = cockpit(inner, (-.8, .66), 1.665, door=(-.58, .5), wears="straw"); underneath(inner)
    mast = (0.0, y + .013, .24); instrument(parts, glass, mast)
    return {"skin": skin, "parts": parts, "inner": inner, "glass": glass}, {"neck": list(neck), "mast": list(mast)}

ridge = fold_up(.24, .046, -1.95, -.78, .03)
hood = lambda x, z: ridge(x, z) * (1 - .22 * smooth(.2, .0, abs(x)))
bonnet_top = lambda top, crown: (lambda x, z: top(z) + crown * max(0, 1 - (x / .78) ** 2) ** 2 * smooth(0, .5, z + 2.0) + hood(x, z))
def load(b):
    # a steel box across the rails, hay, a spare, a can, posts and a rope
    z = 1.06; rbox(b, (1.52, .19, .28), (0, 1.12, z), steel.but(wear=.8), .02); rbox(b, (1.56, .03, .31), (0, 1.225, z), steel, .01); rbox(b, (1.3, .32, .2), (0, .9, z), dull, .02)
    for x in (-.45, .45): rbox(b, (.09, .06, .02), (x, 1.17, z + .15), black, .006)
    across = turn("y", math.pi / 2); bale(b, (.80, .37, .47), (-.42, floor + .19, 1.62), across, 1); bale(b, (.78, .36, .45), (-.40, floor + .555, 1.60), turn("y", .13) @ across, 2, rig=10)
    spare(b, (.27, floor + .15, 1.60)); rbox(b, (.34, .24, .16), (-.02, 1.35, z), rides(Look((.16, .035, .02), .6, .5)), .03); rbox(b, (.36, .03, .05), (-.02, 1.475, z), rides(strap), .006)
    for k, x in enumerate((.60, .535, .47)): tube(b, [(x, 1.275, .94), (x - .03 * k, 1.09, 2.22 + .07 * k)], .032, rides(Look((.15, .11, .07), .95, .3)), 8)
    rope(b, (-.5, 1.245, z), .1, 3)

def lines(s):
    s.groove("side", [(-.64, .47), (-.64, 1.07)]); s.groove("side", [(.56, .47), (.56, 1.65)]); s.groove("side", [(-.64, .47), (.56, .47)])
    f = fillet([(-.58, 1.05), (-.235, 1.625), (.5, 1.625), (.56, 1.05)], .05); s.groove("side", [(-.58, 1.05), *f[6:-6], (.56, 1.05)], .006, .9)
    # the bed is a body of its own: a wide dark gap behind the cab
    s.groove("side", [(.745, .4), (.745, 1.1)], .022, 1.0, worn=.5); s.groove("side", [(-1.85, .64), (-1.85, 1.02)], .006)
    # one long crease along the whole side, and a panel pressed under it
    s.ridge("side", [(-2.0, .855), (2.05, .855)], .035, .5); s.press("side", fillet([(-.56, .56), (-.56, .8), (.48, .8), (.48, .56)], .03), -.4, .014); s.groove("side", fillet([(.80, .88), (.80, .985), (.90, .985), (.90, .88)], .025), .005, .9, True)
    s.groove("top", [(-1.97, 0), (-1.97, .70), (-1.92, .75), (-.8, .765), (-.70, .765)], .0085); s.groove("top", [(-.75, 0), (-.75, .8)], .02, .9, worn=.2)
    for k in range(5): s.groove("top", [(-.80, .1 + .05 * k), (-.86, .1 + .05 * k)], .012, .8, worn=.2)
    s.ridge("top", [(-.3, .3), (.55, .3)], .05, .5)
    # the gate, its pressed field, hinges
    s.groove("tail", [(.735, .6), (.735, 1.04)], .012); s.groove("tail", [(0, .625), (.735, .625)], .012); s.press("tail", fillet([(-.1, .69), (-.1, .955), (.62, .955), (.62, .69)], .04), -.5, .02); s.groove("tail", [(-.0, 1.075), (.7, 1.075)], .006)
