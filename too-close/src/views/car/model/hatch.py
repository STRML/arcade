"""The small three-door hatchback on tall tires, its back window laid far over."""
from parts import *
from instrument import instrument

def build():
    skin, parts, glass = Bag(), Bag(), Bag(); hs, hp, hg = Bag(), Bag(), Bag()
    fold = .055
    width = curve((.38, .83), (.55, .862), (.70, .878), (.86, .872), (.98, .85), (1.05, .84))
    top = curve((-2.1, .90), (-1.9, .935), (-1.36, .995), (-.7, 1.022), (.6, 1.03), (2.1, 1.03))
    low = Shell(curve((.4, -1.92), (.6, -1.97), (.8, -1.965), (1.0, -1.90)), curve((.4, 1.93), (.6, 1.97), (.9, 1.98), (1.06, 1.95)), width, .75, r=.12, swell=(.045, .03))
    arches = [arch_line(low, z, .465, .44, 2.9) for z in axle]
    mouth = [(0, .872), (low.nose(.735, .872), .872), (low.nose(.735, .69), .69), (0, .69)]
    side = lambda loop: [(low.side(z, y), y) for z, y in loop]
    door = side([(-.60, .5), (-.60, 1.0), (.50, 1.0), (.50, .5)])
    patch(hs, low, walls(low, lambda u: .42 if low.at[1] < u < low.at[4] else .5, rim(low, top, fold), [("nose", mouth)], arches), body, (), low.columns(), [.47, .53, .59, .65, .71, .77, .83, .88, .93, .97], .05, lip=.035, parts=[(door, swings(frontdoor))], uv=spread, wear=rusty, keep=off)
    cap(hs, low, top, fold, .03, body, 0, 0, panel=[(-9, -.46, bonnet)], door=(-.60, .50), raised=hood, creases=(.38,)); doorway(hp, low, door)
    scoop(hs, hp, deck(top, .03), 0, .24, -1.42, -.86, .055, 1)
    # ---- the greenhouse
    hw = curve((.95, .815), (1.05, .795), (1.45, .685), (1.6, .655)); roof = curve((-.35, 1.512), (.1, 1.55), (.9, 1.548), (1.45, 1.505)); rb = .06
    up = Shell(lambda y: lerp(-.77, -.20, (y - 1.0) / .5), lambda y: lerp(1.93, 1.36, (y - 1.0) / .5), hw, 1.25, r=.1, swell=(.06, .035), bow=.02)
    greenhouse(hs, hp, hg, up, roof, rb, hw, [[(-.42, 1.068), (-.07, 1.445), (.45, 1.445), (.45, 1.068)], [(.56, 1.068), (.56, 1.445), (1.10, 1.445), (1.44, 1.068)]], (1.06, 1.452), (1.085, 1.438), inset=(.015, .055), base=1.02, door=[(-.58, .95), (-.55, 1.02), (-.09, 1.478), (.49, 1.478), (.50, 1.02), (.50, .95)])
    # ---- trim down the side
    for a in arches: flare(hp, low, a, trim, .085, .062)
    for z in axle: well(hp, z=z, reach=.5, rise=.47)
    for a, b, hung in ((-.85, -.608, trim), (-.592, .492, sheds(trim)), (.508, .80, trim)): p, n = on(low, [(low.side(z, .70), .70) for z in np.linspace(a, b, 10)]); sweep(hp, p, n, [(-.045, -.002), (-.04, .016), (.04, .016), (.045, -.002)], hung)
    p, n = on(low, [(low.side(z, .47), .47) for z in np.linspace(-.87, .82, 14)]); sweep(hp, p, n, [(-.05, -.002), (-.05, .03), (.03, .022), (.045, -.002)], trim)
    handle(hp, low, .36, .925, swings); mirror(hp, .925, 1.13, -.40)
    for z in axle: rbox(hp, (.24, .3, .014), (.86, .36, z + .525), rubber, .005, turn("x", -.06))
    # ---- the nose: four round lamps in one black band, a bar with two more
    rbox(hp, (.78, .24, .03), (.38, .78, -1.86), black, .008)
    for y in (.72, .75, .78, .81, .84): rbox(hp, (.33, .01, .03), (.165, y, -1.985), trim, .003)
    q, n = on(low, dense(mouth, .06, False)[0:]); sweep(hp, q + n * .002, n, [(-.01, -.03), (-.01, .012), (.01, .012), (.01, -.03)], trim)
    lamp(hp, hg, .625, .781, -1.972, .082, .06); lamp(hp, hg, .435, .781, -1.995, .068, .05)
    turnlamp = [(low.at[1] + .02, .72), (low.at[1] + .02, .84), (low.at[2] - .02, .84), (low.at[2] - .02, .72)]
    patch(hp, low, fillet(turnlamp, .02), amber, us=np.linspace(low.at[1] + .02, low.at[2] - .02, 5), vs=[.75, .81], step=.05, offset=.012, lip=.02, lip_look=trim, uv=local(.74, .88, .72, .84))
    bumper(hp, -2.08, -1, -1.9, 1, look=plastic, y=.565, tall=.085, half=.74); bumper(hp, 2.07, 1, 1.86, 2, look=plastic, y=.565, tall=.085, half=.74); hooks(hp, .5, (-2.1, -1), (2.08, 1))
    tube(hp, bend([(.40, .47, -2.06), (.40, .70, -2.17), (.36, .915, -2.13), (0, .915, -2.13)], .08), .023, rail, 10); tube(hp, [(.40, .70, -2.165), (0, .70, -2.165)], .017, rail, 8)
    rbox(hp, (.52, .02, .5), (.26, .44, -1.86), dull, .006, turn("x", .3))
    # ---- the tail: a band of lamps, the plate between them
    a, c = low.tail(.36, .85), low.at[3] - .06
    patch(hp, low, fillet([(a, .775), (a, .93), (c, .93), (c, .775)], .02), tail, us=np.linspace(c, a, 14)[1:-1], vs=np.linspace(.8, .9, 3), step=.05, offset=.016, lip=.03, lip_look=trim, uv=lambda p, n: np.stack([np.clip((p[..., 0] - .36) / .52, 0, 1), (p[..., 1] - .775) / .155], -1))
    q, n = on(low, dense(fillet([(a, .775), (a, .93), (c, .93), (c, .775)], .02), .05)); sweep(hp, q + n * .008, n, [(-.01, -.01), (-.01, .012), (.006, .013), (.008, -.01)], trim, closed=True)
    rbox(hp, (.52, .16, .02), (0, .852, 2.0), dull, .006); rbox(hp, (.40, .125, .006), (0, .852, 2.014), Look((.62, .6, .52), .5, 0, 10), .002); rbox(hp, (.26, .03, .04), (0, .962, 2.0), trim, .01)
    # a lip over the back window
    p, n = on(up, [(u, 1.468) for u in np.linspace(up.at[3] + .1, up.all, 12)]); sweep(hp, p, n, [(-.02, -.01), (.0, .075), (.012, .078), (.022, -.01)], trim)
    hs.join(); hp.join(); hg.join(); skin.both(hs); parts.both(hp); glass.both(hg)
    # ---- one of each
    for x in (-.5, .1): wiper(parts, x, 1.05, -.755, 1.13, .36, .32)
    wiper(parts, .0, 1.08, 1.895, -1.13, .3, .35, 1); aerial(parts, (.45, 1.545, -.1), .8)
    for x in (-.24, .24): spot(parts, glass, x, 1.03, -2.15, .092, .1)
    y = 1.655; rack(parts, y); mast = (0.0, y + .013, 1.02); instrument(parts, glass, mast)
    inner = Bag(); neck = cabin(inner); underneath(inner)
    return {"skin": skin, "parts": parts, "inner": inner, "glass": glass}, {"neck": list(neck), "mast": list(mast)}

hood = fold_up(.38, .026, -1.8, -.74)
deck = lambda top, crown: (lambda x, z: top(z) + crown * max(0, 1 - (x / .72) ** 2) ** 2 * smooth(0, .5, z + 1.9) + hood(x, z))
def cabin(b):
    low = Bag()
    for x in (-.36, .36): seat(low, x, .16, wide=.47)
    b.extend(low, move=(0, -.12, 0)); rbox(b, (1.2, .14, .46), (0, .68, .86), cloth, .05, turn("x", .06)); rbox(b, (1.2, .42, .12), (0, .88, 1.13), cloth, .05, turn("x", .2))
    rbox(b, (1.2, .03, .45), (0, .98, 1.42), plastic, .01); rbox(b, (.42, .12, .28), (-.3, 1.05, 1.4), case, .02); rope(b, (.3, 1.0, 1.42), .11, 3)
    return cockpit(b, (-.75, 1.6), 1.495, -.12, 1.5, (-.55, .45), wears="headset")

def rack(b, y):
    for s in (-1, 1):
        tube(b, bend([(s * .5, y - .1, .02), (s * .5, y, .06), (s * .5, y, 1.28), (s * .5, y - .1, 1.32)], .05), .015, rail, 8)
        for z in (.12, 1.2): rbox(b, (.05, .11, .06), (s * .53, y - .06, z), rail, .012)
    for z in np.arange(.1, 1.3, .165): tube(b, [(-.5, y, z), (.5, y, z)], .009, rail, 6)
    # a rolled tarp and two poles, tied down
    limb(b, [(-.34, y + .1, .32), (.34, y + .1, .32)], [.088, .092], rides(canvas), 14); limb(b, [(-.3, y + .075, .52), (.36, y + .075, .5)], [.066, .064], rides(Look((.10, .035, .025), .95)), 12)
    for x in (-.24, .22): lathe(b, [(-.02, .097), (-.02, .102), (.02, .102), (.02, .097)], rides(strap), 14, "x", (x, y + .1, .32))
    for x in (.40, .45): tube(b, [(x, y + .03, -.02), (x + .01, y + .035, 1.5)], .014, rides(dull), 7)
    rbox(b, (.2, .15, .3), (-.38, y + .085, .98), rides(Look((.16, .035, .02), .6, .5)), .03)

def lines(s):
    s.groove("side", [(-.60, .5), (-.60, 1.05)]); s.groove("side", [(.50, .5), (.50, 1.48)]); s.groove("side", [(-.60, .5), (.50, .5)])
    f = fillet([(-.55, 1.02), (-.09, 1.478), (.48, 1.478), (.5, 1.02)], .05); s.groove("side", [(-.55, 1.02), *f[6:-6], (.5, 1.02)], .006, .9)
    s.groove("side", fillet([(1.5, .83), (1.5, .94), (1.64, .94), (1.64, .83)], .05), .005, .9, True); s.groove("side", [(-1.83, .62), (-1.83, .93)], .006); s.paint("side", [(.44, 1.06), (.44, 1.455), (.57, 1.455), (.57, 1.06)])
    s.press("side", fillet([(-1.86, .845), (-1.86, .885), (1.9, .885), (1.9, .845)], .015), -.6, .012)
    s.groove("top", [(-1.84, 0), (-1.84, .58), (-1.79, .64), (-.8, .73), (-.66, .73)], .0085); s.groove("top", [(-.70, 0), (-.70, .8)], .02, .9, worn=.2)
    for x in (.14, .3, .46): s.ridge("top", [(.05, x), (1.25, x)], .035, .5)
    for k in range(6): s.groove("top", [(-1.25 + .04 * k, .46), (-1.25 + .04 * k, .6)], .012, .8, worn=.3)
    s.groove("tail", [(.69, .7), (.69, .99), (.60, 1.46), (0, 1.46)], .0085); s.groove("tail", [(0, .7), (.69, .7)], .0085); s.press("tail", fillet([(-.1, .945), (-.1, 1.01), (.6, 1.01), (.6, .945)], .02), -.4, .014)
