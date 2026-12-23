"""The old four-door 4x4 wagon."""
from parts import *
from instrument import instrument

def build():
    skin, parts, glass = Bag(), Bag(), Bag(); hs, hp, hg = Bag(), Bag(), Bag()
    # ---- the lower body
    belt = 1.045; fold = .045
    width = curve((.38, .845), (.55, .885), (.74, .9), (.9, .893), (1.0, .872), (1.08, .862))
    top = curve((-2.2, .985), (-2.0, 1.0), (-1.4, 1.035), (-.7, 1.055), (.6, 1.06), (2.2, 1.06))
    low = Shell(curve((.4, -2.0), (.6, -2.03), (.9, -2.03), (1.05, -2.0)), curve((.4, 2.03), (.6, 2.06), (.9, 2.06), (1.08, 2.045)), width, .75, r=.085, swell=(.035, .025))
    arches = [arch_line(low, z, .47, .455) for z in axle]
    mouth = [(0, .925), (low.nose(.745, .925), .925), (low.nose(.745, .655), .655), (0, .655)]
    plate = [(low.all, .755), (low.tail(.215, .755), .755), (low.tail(.215, .905), .905), (low.all, .905)]
    high = rim(low, top, fold)
    outline = walls(low, lambda u: .42 if low.at[1] < u < low.at[4] else .5, high, [("nose", mouth), ("tail", plate)], arches)
    side = lambda loop: [(low.side(z, y), y) for z, y in loop]
    door1 = side([(-.66, .5), (-.66, 1.03), (.3, 1.03), (.3, .5)]); door2 = side([(.3, .5), (.3, 1.03), (1.2, 1.03), (1.2, .985), (.89, .9), (.81, .7), (.79, .5)])
    rear = [(low.tail(.7, .62), .62), (low.tail(.7, 1.012), 1.012), (low.tail(.225, 1.012), 1.012), (low.tail(.225, .62), .62)]
    patch(hs, low, outline, body, us=low.columns(), vs=[.47, .53, .59, .65, .71, .77, .83, .88, .92, .96, 1.0], step=.05, lip=.035, parts=[(door1, swings(frontdoor)), (door2, reardoor)], uv=spread, wear=rusty, keep=off)
    cap(hs, low, top, fold, .022, body, 0, 0, panel=[(-9, -.52, bonnet)], door=(-.66, .3), raised=hood, creases=(.31, .62)); doorway(hp, low, door1)
    scoop(hs, hp, deck(top, .022), 0, .2, -1.34, -.9, .07, 2)
    # ---- the greenhouse
    hw = curve((1.0, .835), (1.1, .815), (1.6, .705), (1.7, .69)); roof = curve((-.4, 1.662), (.2, 1.685), (1.2, 1.685), (1.95, 1.662)); rb = .05
    up = Shell(lambda y: lerp(-.8, -.375, (y - 1.03) / .6), lambda y: lerp(2.0, 1.87, (y - 1.03) / .6), hw, 1.3, r=.085, swell=(.045, .02), bow=.015)
    sill, head = 1.095, 1.565
    greenhouse(hs, hp, hg, up, roof, rb, hw, [[(-.5, sill), (-.19, head), (.27, head), (.27, sill)], [(.36, sill), (.36, head), (1.06, head), (1.14, sill)], [(1.24, sill), (1.165, head), (1.76, head), (1.8, sill)]], (1.085, 1.582), (1.105, 1.56), door=[(-.635, .98), (-.6, 1.05), (-.215, 1.605), (.31, 1.605), (.31, .98)])
    # ---- trim down the side
    for a in arches: flare(hp, low, a, trim, .072, .055)
    for z in axle: well(hp, z=z, reach=.5, rise=.485)
    for a, b, hung in ((-.86, -.668, trim), (-.652, .292, sheds(trim)), (.308, .81, trim)):
        p, n = on(low, [(low.side(z, .665), .665) for z in np.linspace(a, b, 14)]); sweep(hp, p, n, [(-.03, -.002), (-.026, .014), (.026, .014), (.03, -.002)], hung)
    tube(hp, bend([(.78, .43, -.72), (.92, .385, -.64), (.92, .385, .6), (.78, .43, .68)], .08), .028, trim, 12)
    handle(hp, low, .14, hung=swings); handle(hp, low, .8); mirror(hp, .955, 1.185, -.475)
    for z in axle: rbox(hp, (.24, .3, .014), (.87, .36, z + .525), rubber, .005, turn("x", -.06))
    # ---- the nose: a dark mouth, slats, lamps in square rims
    rbox(hp, (.80, .33, .03), (.38, .79, -1.9), black, .008); rbox(hp, (.05, .27, .05), (.42, .79, -2.02), trim, .012)
    for y in (.69, .735, .78, .825, .87): rbox(hp, (.47, .014, .045), (.215, y, -2.03), trim, .005, turn("x", .35))
    rbox(hp, (.03, .25, .03), (.0, .79, -2.05), trim, .008)
    for bx, by, bw, bh in ((.59, .905, .3, .025), (.59, .675, .3, .025), (.455, .79, .025, .25), (.725, .79, .025, .25)): rbox(hp, (bw, bh, .04), (bx, by, -2.03), chrome, .008)
    rbox(hp, (.29, .25, .012), (.59, .79, -1.93), black, .004); lamp(hp, hg, .59, .79, -2.03, .098, .075)
    turnlamp = [(low.at[1] + .0, .715), (low.at[1] + .0, .87), (low.at[2] + .03, .87), (low.at[2] + .03, .715)]
    patch(hp, low, fillet(turnlamp, .02), amber, us=np.linspace(low.at[1], low.at[2], 5), vs=[.75, .83], step=.05, offset=.012, lip=.02, lip_look=trim, uv=local(.7, .9, .715, .87))
    bumper(hp, -2.15, -1, -1.94, 1); bumper(hp, 2.16, 1, 1.92, 2); hooks(hp, .5, (-2.17, -1), (2.18, 1))
    # ---- the tail: tall lamps round the corner, a plate let in, a handle
    lens = [(low.tail(.665, .7), .70), (low.tail(.665, .995), .995), (low.at[3] - .1, .995), (low.at[3] - .1, .70)]
    patch(hp, low, fillet(lens, .02), tail, us=np.linspace(low.at[3] - .08, low.all - .7, 12), vs=np.linspace(.73, .97, 5), step=.05, offset=.016, lip=.03, lip_look=trim, uv=lambda p, n: np.stack([np.clip((p[..., 0] - .66) / .25, 0, 1), (p[..., 1] - .7) / .295], -1))
    q, n = on(low, dense(fillet([(u, y) for u, y in lens], .02), .05)); sweep(hp, q + n * .008, n, [(-.01, -.01), (-.01, .012), (.006, .013), (.008, -.01)], trim, closed=True)
    rbox(hp, (.43, .15, .02), (.0, .83, 2.025), dull, .006); rbox(hp, (.2, .03, .03), (.0, .925, 2.075), trim, .01)
    rbox(hp, (.40, .125, .006), (0, .828, 2.045), Look((.62, .6, .52), .5, 0, 10), .002)
    rbox(hp, (.05, .05, .03), (.6, 1.03, 2.05), trim, .012)
    hs.join(); hp.join(); hg.join(); skin.both(hs); parts.both(hp); glass.both(hg)
    # ---- one of each: wipers, aerial, plates and the cabin
    for x in (-.5, .12): wiper(parts, x, 1.08, -.818, .705, .4, .35)
    wiper(parts, .05, 1.115, 2.02, -.256, .36, .3, 1); aerial(parts, (.74, 1.05, -.95))
    inner = Bag(); neck = cabin(inner); underneath(inner)
    rack(parts, glass); mast = (0.0, 1.803, 1.32); instrument(parts, glass, mast)
    return {"skin": skin, "parts": parts, "inner": inner, "glass": glass}, {"neck": list(neck), "mast": list(mast)}

up, side = fold_up(.31, .024, -1.93, -.8), fold_up(.62, .014, -1.93, -.8)
hood = lambda x, z: up(x, z) + side(x, z)
deck = lambda top, crown: (lambda x, z: top(z) + crown * max(0, 1 - (x / .78) ** 2) ** 2 * smooth(0, .5, z + 2.0) + hood(x, z))
def cabin(b):
    for x in (-.38, .38): seat(b, x, .16)
    rbox(b, (1.3, .15, .5), (0, .76, .95), cloth, .05, turn('x', .06)); rbox(b, (1.3, .46, .13), (0, .98, 1.27), cloth, .05, turn('x', .16))
    # what rides behind: two instrument cases, a coil of rope
    rbox(b, (.5, .3, .36), (-.4, .95, 1.62), case, .03); rbox(b, (.52, .02, .38), (-.4, 1.0, 1.62), dull, .006); rbox(b, (.44, .22, .34), (.35, .9, 1.62), Look((.3, .13, .03), .6, .4), .03); rope(b, (.35, 1.04, 1.62))
    return cockpit(b, (-.8, 1.95), 1.632)

def rack(b, glass, y=1.79):
    for s in (-1, 1):
        tube(b, bend([(s * .6, y - .1, -.12), (s * .6, y, -.06), (s * .6, y, 1.6), (s * .6, y - .1, 1.66)], .05), .015, rail, 8); tube(b, [(s * .6, y + .075, -.05), (s * .6, y + .075, 1.58)], .012, rail, 8)
        for z in (-.05, .5, 1.05, 1.58): tube(b, [(s * .6, y - .01, z), (s * .6, y + .075, z)], .01, rail, 6)
        for z in (.05, .8, 1.5): rbox(b, (.05, .1, .07), (s * .63, y - .05, z), rail, .012)
    for z in np.arange(-.05, 1.6, .165): tube(b, [(-.6, y, z), (.6, y, z)], .009, rail, 6)
    for z in (-.05, 1.58): tube(b, [(-.6, y + .075, z), (.6, y + .075, z)], .012, rail, 8)
    spare(b, (-.16, y + .15, .42))
    rbox(b, (.4, .2, .52), (.36, y + .125, .3), rides(case), .025); rbox(b, (.42, .025, .54), (.36, y + .17, .3), rides(case), .01)
    for dz in (-.13, .13): rbox(b, (.05, .05, .02), (.36 + .0, y + .16, .3 + dz * 2.1), rides(steel), .006)
    limb(b, [(.36, y + .11, .72), (.36, y + .11, 1.02)], [.1, .095], rides(canvas), 12)
    for z in (.78, .95): lathe(b, [(-.02, .105), (-.02, .11), (.02, .11), (.02, .105)], rides(strap), 14, "z", (.36, y + .11, z))
    rbox(b, (.13, .34, .26), (-.5, y + .18, .93), rides(Look((.16, .035, .02), .6, .5)), .03); rbox(b, (.03, .03, .15), (-.5, y + .37, .93), rides(black), .01)
    tube(b, [(.6, y + .02, 1.45), (.62, y + .5, 1.5), (.63, y + .95, 1.56)], [.007, .005, .003], dull, 5)
    for x in (-.46, .46): spot(b, glass, x, y + .13, -.13)

def lines(s):
    f = lambda pts, r=.03, closed=False: fillet(pts, r) if closed else [pts[0], *fillet(pts, r)[6:-6], pts[-1]]
    # doors, their windows' frames, the fuel flap, the wing's edge
    s.groove("side", [(-.66, .47), (-.66, 1.06)]); s.groove("side", [(.3, .47), (.3, 1.6)]); s.groove("side", [(1.2, 1.6), (1.2, .985), *[(1.32 - .54 * np.cos(a), .45 + .515 * np.sin(a)) for a in np.linspace(1.36, .25, 14)], (.79, .47)])
    s.groove("side", [(-.66, .47), (.735, .47)]); 
    s.groove("side", f([(-.6, 1.05), (-.215, 1.605), (1.09, 1.605), (1.2, 1.05)], .05), .006, .9)
    s.groove("side", fillet([(1.55, .78), (1.55, .93), (1.72, .93), (1.72, .78)], .025), .005, .9, True); s.groove("side", [(-1.93, .66), (-1.93, .99)], .006)
    # two pressed lines down the flank, black between the windows
    s.press("side", fillet([(-1.98, .80), (-1.98, .885), (2.0, .885), (2.0, .80)], .02), -.55, .014)
    s.paint("side", [(.265, 1.08), (.265, 1.58), (.365, 1.58), (.365, 1.08)]); s.paint("side", [(1.135, 1.08), (1.055, 1.58), (1.17, 1.58), (1.245, 1.08)])
    # the bonnet: its cut, two pressed ribs, washer jets
    s.groove("top", [(-1.945, 0), (-1.945, .66), (-1.90, .715), (-.8, .755), (-.72, .755)], .0085); s.dot("top", (-.86, .3), .009); s.groove("top", [(-.79, 0), (-.79, .8)], .02, .9, worn=.2)
    # the roof's pressed ribs
    for x in (.16, .34, .52): s.ridge("top", [(-.1, x), (1.75, x)], .04, .55)
    # the tail: the gate's cut and the panel under its window
    s.groove("tail", [(.645, .63), (.645, 1.0), (.63, 1.2), (.575, 1.61), (0, 1.61)], .0085); s.groove("tail", [(0, .63), (.645, .63)], .0085);
    s.press("tail", fillet([(-.1, .67), (-.1, .985), (.6, .985), (.6, .67)], .03), -.45, .016)
