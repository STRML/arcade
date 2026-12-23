import {
    Color,
    HalfFloatType,
    LinearFilter,
    Matrix4,
    NodeMaterial,
    PerspectiveCamera,
    QuadMesh,
    RenderTarget,
    Vector2,
    Vector3,
    Vector4,
    Texture,
    type WebGPURenderer,
} from "three/webgpu";
import {
    abs,
    atan,
    clamp,
    cos,
    dot,
    exp,
    float,
    Fn,
    fract,
    If,
    length,
    Loop,
    max,
    min,
    mix,
    normalize,
    pow,
    screenCoordinate,
    sin,
    smoothstep,
    sqrt,
    texture,
    texture3D,
    renderGroup,
    uniform,
    screenUV,
    select,
    vec2,
    vec3,
    vec4,
    Break,
} from "three/tsl";
import { readStormNoise } from "./noise";

//  The sky, the cloud ceiling and the funnel as one ray-marched volume,
//  drawn at part of the screen's size before the scene. The sky dome and a
//  card at the funnel's own depth then sample the picture, so a barn before
//  the funnel hides it sharply and one behind it is hidden.

export const stormUniforms = {
    eye: uniform(new Vector3()).setGroup(renderGroup),
    /** Turns a clip-space point into a world direction. */
    unproject: uniform(new Matrix4()).setGroup(renderGroup),
    seconds: uniform(0).setGroup(renderGroup),
    /** The funnel's foot: x, z, and how grown it is, 0 to 1. */
    foot: uniform(new Vector3(0, 0, 1)).setGroup(renderGroup),
    /** The top's offset from the foot. */
    lean: uniform(new Vector2()).setGroup(renderGroup),
    /** Toward the low sun. */
    sun: uniform(new Vector3(-0.5, 0.125, -0.86).normalize()).setGroup(renderGroup),
    /** Lightning: where, xz, how bright, and its height's share. */
    flash: uniform(new Vector4(0, 0, 0, 0)).setGroup(renderGroup),
    frame: uniform(0).setGroup(renderGroup),
    /** The last frame's world to clip, for the history. */
    before: uniform(new Matrix4()).setGroup(renderGroup),
    /** How far the funnel went since the last frame, xz. */
    moved: uniform(new Vector2()).setGroup(renderGroup),
    /** How far round the funnel turned since the last frame, radians. */
    turned: uniform(0).setGroup(renderGroup),
    /** The land's height about the camera. */
    ground: uniform(0).setGroup(renderGroup),
    /** How much of the history a frame keeps. */
    keep: uniform(0).setGroup(renderGroup),
    /** The same for the funnel's own part, less of it from close by. */
    keepNear: uniform(0).setGroup(renderGroup),
    sunColor: uniform(new Color(1.0, 0.68, 0.3)).setGroup(renderGroup),
    /** How thick the torn vapor off the wall's face is, a metre of it. */
    veil: uniform(0.045).setGroup(renderGroup),
    /** How strong the full-size detail over the funnel's face is, 0 to 1. */
    crisp: uniform(1).setGroup(renderGroup),
};

/** Metres up where the funnel meets the cloud. */
export const cloudBase = 118;

const tau = Math.PI * 2;
const u = stormUniforms;

/** The strip of light under the cloud and the dark over it. */
const makeSkyBehind = (hasDisc: boolean) => Fn(([rd]: [any]) => {
    const up = rd.y;
    const flat = normalize(vec2(rd.x, rd.z).add(1e-5));
    const sunFlat = normalize(vec2(u.sun.x, u.sun.z));
    const toward = dot(flat, sunFlat).mul(0.5).add(0.5);
    const near = pow(toward, float(5));
    //  A band of clear air over the horizon, hot on the sun's side.
    const low = exp(max(up, 0).mul(-2.7));
    const cold = vec3(0.044, 0.064, 0.092);
    //  Slate away from the sun, mauve beside it, and fire only at it: the
    //  warm is worth something where most of the sky is cold.
    const strip = mix(
        mix(mix(vec3(0.24, 0.31, 0.38), vec3(0.52, 0.4, 0.49), smoothstep(0.3, 0.76, toward)), vec3(1.05, 0.5, 0.31), smoothstep(0.74, 0.97, toward)),
        vec3(2.05, 0.98, 0.36),
        near.mul(near).mul(0.4).add(near.mul(0.6)),
    );
    const sky = mix(cold, strip, low.mul(mix(float(0.85), float(1), toward)));
    const disc = pow(max(dot(rd, u.sun), 0), 1500).mul(16);
    const halo = pow(max(dot(rd, u.sun), 0), 22).mul(0.6);
    return sky.add(vec3(1.0, 0.62, 0.26).mul(hasDisc ? disc.add(halo) : halo));
});
export const skyBehind = /*@__PURE__*/ makeSkyBehind(true);
/** Without the sun's own disc, which is too small for a net's corners to hold. */
export const skyBroad = /*@__PURE__*/ makeSkyBehind(false);

/** The open sky past the storm: the strip, with banks of broken cloud whose
 *  sun side burns. Only the sky's picture draws it, never the air. */
const makeOpenSky = (isBare: boolean) => Fn(([rd]: [any]) => {
    const noise = readStormNoise();
    const up = max(rd.y, 0);
    const flat = normalize(vec2(rd.x, rd.z).add(1e-5));
    const sunFlat = normalize(vec2(u.sun.x, u.sun.z));
    const toward = dot(flat, sunFlat).mul(0.5).add(0.5);
    //  Banks that keep their round shape down to the horizon, where a flat
    //  deck would be drawn out into smears.
    const plane = vec2(rd.x, rd.z).div(up.mul(0.62).add(0.44)).mul(1.25);
    const t = u.seconds;
    //  Wind has pulled the banks about, so no edge runs straight.
    const pull = (isBare ? vec4(0.5) : texture3D(noise, vec3(plane.x.mul(0.31), t.mul(0.0015).add(0.55), plane.y.mul(0.31)), 0)) as any;
    const spot = plane.add(vec2(pull.r, pull.a).sub(0.5).mul(0.16)).toVar();
    const bank = (at: any) =>
        texture3D(noise, vec3(at.x.mul(0.17), t.mul(0.0012).add(up.mul(0.35)), at.y.mul(0.17)), 0).r.mul(0.62)
            .add(texture3D(noise, vec3(at.x.mul(0.46), t.mul(0.002).add(0.4), at.y.mul(0.46)), 0).r.mul(0.38));
    const puff = (at: any) =>
        texture3D(noise, vec3(at.x.mul(1.25), t.mul(0.003).add(0.7), at.y.mul(1.25)), 0).r.mul(0.5)
            .add(texture3D(noise, vec3(at.x.mul(2.9), t.mul(0.004).add(0.2), at.y.mul(2.9)), 0).r.mul(0.32))
            .add(texture3D(noise, vec3(at.x.mul(6.7), t.mul(0.005).add(0.9), at.y.mul(6.7)), 0).r.mul(0.18));
    const big = bank(spot).toVar();
    const small = (isBare ? texture3D(noise, vec3(spot.x.mul(1.9), t.mul(0.003).add(0.7), spot.y.mul(1.9)), 0).r : puff(spot)).toVar();
    const here = big.add(small.sub(0.5).mul(0.34)).toVar();
    //  Lit on the side that faces the sun, the bank and each puff on it.
    //  Broken only where the sun gets in. Away from it the storm has shut the
    //  sky: one heavy lid, with a pale line of air left under it.
    const shut = smoothstep(0.86, 0.42, toward).toVar() as any;
    const open = shut.mul(0.2) as any;
    const cover = smoothstep(float(0.4).sub(open), float(0.465).sub(open.mul(0.55)), here).mul(mix(smoothstep(0.01, 0.06, up), smoothstep(0.035, 0.16, up.add(small.sub(0.5).mul(0.12))), shut)).toVar();
    const sky = skyBehind(rd);
    const cloudCol = sky.toVar();
    If(cover.greaterThan(0.004), () => {
        const lit = clamp(big.sub(bank(spot.add(sunFlat.mul(0.24)))).mul(5.5).add(isBare ? small.sub(0.5) : small.sub(puff(spot.add(sunFlat.mul(0.055)))).mul(2.6)).add(0.34), 0, 1);
        const shade = mix(vec3(0.034, 0.05, 0.07), vec3(0.19, 0.095, 0.1), smoothstep(0.45, 0.97, toward));
        const fire = mix(vec3(0.115, 0.135, 0.165), vec3(2.4, 1.05, 0.38), smoothstep(0.5, 0.96, toward));
        cloudCol.assign(mix(sky, mix(shade, fire, lit.mul(lit)), cover.mul(mix(float(0.9), float(0.97), shut))));
    });
    return cloudCol;
});

/** The funnel's axis at height h, xz. */
export const readAxis = /*@__PURE__*/ Fn(([h]: [any]) => {
    const share = clamp(h.div(cloudBase), 0, 1.4);
    const sway = vec2(
        sin(h.mul(0.034).add(u.seconds.mul(0.55))),
        cos(h.mul(0.029).add(u.seconds.mul(0.47))),
    ).mul(share.mul(5.5));
    return vec2(u.foot.x, u.foot.y).add(u.lean.mul(pow(share, 1.35))).add(sway);
});

/** The funnel's radius at height h. */
export const readRadius = /*@__PURE__*/ Fn(([h]: [any]) => {
    const share = clamp(h.div(cloudBase), 0, 1.3);
    return float(8.6)
        .add(share.mul(11))
        .add(pow(share, 2.4).mul(54))
        .mul(mix(float(0.35), float(1), u.foot.z));
});

/** Density of the funnel at p: x its cloud, y its dust, z how deep inside
 *  the wall it is. Bare, half of its eight looks at the noise stand for two. */
const makeFunnel = (isBare: boolean) => Fn(([p]: [any]) => {
    const noise = readStormNoise();
    const h = p.y;
    //  Read at a level of its own: beside a jittered march the card's guess is
    //  its blurriest, and the wall turns to haze.
    const level = clamp(length(p.sub(u.eye)).div(170), 0, 2);
    const off = vec2(p.x, p.z).sub(readAxis(h)).toVar();
    const r = length(off).toVar();
    const angle = atan(off.y, off.x).div(tau);
    const t = u.seconds;
    //  Two shells of streaks that climb as they turn, the fine one faster.
    const climb = h.div(110);
    const a = texture3D(
        noise,
        vec3(angle.mul(2).add(climb.mul(2.9)).sub(t.mul(0.42)), climb.sub(t.mul(0.05)), r.div(95)),
        level,
    );
    const b = texture3D(
        noise,
        vec3(angle.mul(5).add(climb.mul(7.2)).sub(t.mul(1.35)), climb.mul(2.1).sub(t.mul(0.16)), r.div(48)),
        level,
    );
    const radius = readRadius(h);
    const c = texture3D(
        noise,
        vec3(angle.mul(11).add(climb.mul(15.7)).sub(t.mul(2.6)), climb.mul(5).sub(t.mul(0.4)), r.div(24)),
        level,
    );
    //  The finest one is what a driver beside it sees move.
    const e = isBare ? c : texture3D(
        noise,
        vec3(angle.mul(17).add(climb.mul(24)).sub(t.mul(4.4)), climb.mul(13).sub(t.mul(1.1)), r.div(13)),
        level,
    );
    const ragged = a.r.sub(0.5).mul(1.3).add(b.r.sub(0.5).mul(0.75)).add(c.r.sub(0.5).mul(0.5)).add(e.r.sub(0.5).mul(0.42));
    const rough = mix(float(4.2), float(38), pow(clamp(h.div(cloudBase), 0, 1), 1.7));
    //  At the foot it flares into a collar of torn earth, all lumps.
    const collar = exp(max(h, 0).div(-6.8)).mul(u.foot.z).toVar();
    const depth = radius.sub(r).add(collar.mul(8.5)).add(ragged.mul(rough.add(collar.mul(13))));
    //  Down where the cars are its face is a wall. Higher up it frays: thin
    //  first, in the strands of the finest streaks, and solid only well in.
    const fray = clamp(h.sub(26).div(60), 0, 1).toVar();
    const lumps = a.r.toVar() as any;
    if (!isBare) {
        If(h.greaterThan(17), () => {
            lumps.assign(texture3D(noise, vec3(p.x.div(95), h.div(80).sub(t.mul(0.03)), p.z.div(95)), 0).r);
        });
    }
    //  The cloud's belly hangs round it: over that the funnel is gone, in
    //  lumps, and the cloud goes on in its color.
    const melt = smoothstep(128, 52, h.add(lumps.sub(0.5).mul(70))).toVar() as any;
    //  The wider it gets the more of it is only vapor, until the cloud above
    //  and the funnel are one.
    const high = smoothstep(46, cloudBase, h).toVar() as any;
    //  Where it tears the ground it is no wall: it boils out into its dust.
    const inside = smoothstep(mix(float(-0.4), float(-3), fray).sub(high.mul(12)).sub(collar.mul(1.5)), mix(float(2.6), float(8), fray).add(high.mul(44)).add(collar.mul(13)), depth);
    const cloud = mix(inside, inside.mul(inside).mul(smoothstep(0.36, 0.6, mix(c.r.mul(0.4).add(e.r.mul(0.6)), float(1), inside))), fray).mul(smoothstep(-3, 0.5, h));
    //  Vapor torn off the face, so its edge frays out and is no cut line.
    const veil = smoothstep(mix(float(-5), float(-40), high), -0.5, depth)
        .mul(smoothstep(0.46, 0.64, mix(c.r.mul(0.45).add(e.r.mul(0.55)), b.r.mul(0.6).add(c.r.mul(0.4)), high)))
        .mul(smoothstep(2, 14, h))
        .mul(u.veil);
    //  The skirt: dust thrown out at the foot, thick low down, in curls.
    const dust = float(0).toVar() as any;
    If(h.lessThan(46), () => {
        const curl = texture3D(
            noise,
            vec3(angle.mul(4).sub(t.mul(0.8)).add(r.div(60)), h.div(38).sub(t.mul(0.22)), r.div(42).sub(t.mul(0.1))),
            level,
        );
        const curl2 = isBare ? curl : texture3D(
            noise,
            vec3(angle.mul(9).sub(t.mul(1.7)).add(r.div(21)), h.div(15).sub(t.mul(0.6)), r.div(16).sub(t.mul(0.25))),
            level,
        );
        const roll = curl.r.mul(0.58).add(curl2.r.mul(0.42)).toVar();
        //  From far off it stands in a wide low bank of what it tears up. Beside
        //  it that bank would hide the cars, so it thins as the eye comes near.
        const far = smoothstep(45, 130, length(vec2(u.foot.x, u.foot.y).sub(vec2(u.eye.x, u.eye.z)))) as any;
        const reach = float(27).add(far.mul(20)).add(roll.sub(0.5).mul(mix(float(26), float(46), far))).add(h.mul(0.3));
        dust.assign(
            smoothstep(reach, reach.sub(17), r)
                .mul(mix(float(1.25), float(2.4), far))
                .mul(exp(h.div(mix(float(-4.6), float(-11), far)).mul(mix(float(1.8), float(0.7), roll))))
                .mul(smoothstep(0.3, 0.56, roll))
                .mul(smoothstep(46, 22, h))
                .mul(u.foot.z),
        );
    });
    //  The streaks' own light and dark, which the eye reads the turn by.
    //  Up in the cloud they part into lumps, or they would ring it like a bowl.
    const wound = a.r.mul(0.42).add(b.r.mul(0.34)).add(c.r.mul(0.14)).add(e.r.mul(0.1)) as any;
    const streak = smoothstep(0.38, 0.62, mix(wound, lumps, smoothstep(40, 100, h).mul(0.7)));
    return vec4(cloud.add(veil).mul(melt) as any, dust, depth, streak);
});

/** Coarse sun-shadow density (x: cloud, y: dust) using 2 octaves + gated curl. */
const makeFunnelShadow = () => Fn(([p]: [any]) => {
    const noise = readStormNoise();
    const h = p.y;
    const level = clamp(length(p.sub(u.eye)).div(170), 0, 2);
    const off = vec2(p.x, p.z).sub(readAxis(h)).toVar();
    const r = length(off).toVar();
    const angle = atan(off.y, off.x).div(tau);
    const t = u.seconds;
    const climb = h.div(110);
    const a = texture3D(noise, vec3(angle.mul(2).add(climb.mul(2.9)).sub(t.mul(0.42)), climb.sub(t.mul(0.05)), r.div(95)), level);
    const b = texture3D(noise, vec3(angle.mul(5).add(climb.mul(7.2)).sub(t.mul(1.35)), climb.mul(2.1).sub(t.mul(0.16)), r.div(48)), level);
    const ragged = a.r.sub(0.5).mul(1.3).add(b.r.sub(0.5).mul(0.75));
    const rough = mix(float(4.2), float(38), pow(clamp(h.div(cloudBase), 0, 1), 1.7));
    const collar = exp(max(h, 0).div(-6.8)).mul(u.foot.z).toVar();
    const depth = readRadius(h).sub(r).add(collar.mul(8.5)).add(ragged.mul(rough.add(collar.mul(13))));
    const fray = clamp(h.sub(26).div(60), 0, 1).toVar();
    const melt = smoothstep(128, 52, h.add(a.r.sub(0.5).mul(70))).toVar() as any;
    const high = smoothstep(46, cloudBase, h).toVar() as any;
    const inside = smoothstep(mix(float(-0.4), float(-3), fray).sub(high.mul(12)).sub(collar.mul(1.5)), mix(float(2.6), float(8), fray).add(high.mul(44)).add(collar.mul(13)), depth);
    const cloud = mix(inside, inside.mul(inside), fray).mul(smoothstep(-3, 0.5, h));
    const dust = float(0).toVar() as any;
    If(h.lessThan(46), () => {
        const curl = texture3D(noise, vec3(angle.mul(4).sub(t.mul(0.8)).add(r.div(60)), h.div(38).sub(t.mul(0.22)), r.div(42).sub(t.mul(0.1))), level).r;
        const far = smoothstep(45, 130, length(vec2(u.foot.x, u.foot.y).sub(vec2(u.eye.x, u.eye.z)))) as any;
        const reach = float(27).add(far.mul(20)).add(curl.sub(0.5).mul(mix(float(26), float(46), far))).add(h.mul(0.3));
        dust.assign(
            smoothstep(reach, reach.sub(17), r)
                .mul(mix(float(1.25), float(2.4), far))
                .mul(exp(h.div(mix(float(-4.6), float(-11), far)).mul(mix(float(1.8), float(0.7), curl))))
                .mul(smoothstep(0.3, 0.56, curl))
                .mul(smoothstep(46, 22, h))
                .mul(u.foot.z),
        );
    });
    return vec2(cloud.mul(melt) as any, dust);
});

/** Lightweight signed-depth query for lump normal shading (drops lumps/curl/dust). */
const makeFunnelDepthOnly = () => Fn(([p]: [any]) => {
    const noise = readStormNoise();
    const h = p.y;
    const level = clamp(length(p.sub(u.eye)).div(170), 0, 2);
    const off = vec2(p.x, p.z).sub(readAxis(h)).toVar();
    const r = length(off).toVar();
    const angle = atan(off.y, off.x).div(tau);
    const t = u.seconds;
    const climb = h.div(110);
    const a = texture3D(noise, vec3(angle.mul(2).add(climb.mul(2.9)).sub(t.mul(0.42)), climb.sub(t.mul(0.05)), r.div(95)), level);
    const b = texture3D(noise, vec3(angle.mul(5).add(climb.mul(7.2)).sub(t.mul(1.35)), climb.mul(2.1).sub(t.mul(0.16)), r.div(48)), level);
    const c = texture3D(noise, vec3(angle.mul(11).add(climb.mul(15.7)).sub(t.mul(2.6)), climb.mul(5).sub(t.mul(0.4)), r.div(24)), level);
    const ragged = a.r.sub(0.5).mul(1.3).add(b.r.sub(0.5).mul(0.75)).add(c.r.sub(0.5).mul(0.5));
    const rough = mix(float(4.2), float(38), pow(clamp(h.div(cloudBase), 0, 1), 1.7));
    const collar = exp(max(h, 0).div(-6.8)).mul(u.foot.z);
    return readRadius(h).sub(r).add(collar.mul(8.5)).add(ragged.mul(rough.add(collar.mul(13))));
});

/** Density of the ceiling at p. */
const makeCeiling = (isBare: boolean) => Fn(([p]: [any]) => {
    const noise = readStormNoise();
    const t = u.seconds;
    const off = vec2(p.x, p.z).sub(readAxis(float(cloudBase))).toVar();
    const r = length(off).toVar();
    //  The ceiling turns with the funnel, slower farther out: a twist that
    //  falls off with the distance, plus the whole deck's slow turn.
    const twist = float(520).div(r.add(190)).add(t.mul(0.028));
    const c = cos(twist);
    const s = sin(twist);
    const turned = vec2(off.x.mul(c).sub(off.y.mul(s)), off.x.mul(s).add(off.y.mul(c)));
    const q = vec3(turned.x.div(560), p.y.div(330), turned.y.div(560));
    const big = texture3D(noise, q);
    const lump = texture3D(noise, q.mul(2.3).add(vec3(0.31, t.mul(0.003), 0.17)));
    const fine = isBare ? lump : texture3D(noise, q.mul(5.6).add(vec3(0, t.mul(0.004), 0)));
    //  The wall cloud: the deck hangs lower round the funnel, in a step.
    const wall = smoothstep(210, 60, r).mul(58);
    //  One storm's base, not a ceiling: past its ragged rim the sky is open,
    //  so the funnel stands dark on light.
    const rim = r.add(big.r.sub(0.5).mul(330)).add(lump.r.sub(0.5).mul(150));
    const lift = smoothstep(330, 560, rim).mul(260);
    const base = float(cloudBase + 38)
        .sub(wall)
        .add(lift)
        .sub(big.r.sub(0.42).mul(135))
        .sub(lump.r.sub(0.45).mul(74));
    return clamp(
        //  It never parts right round the funnel, whose top would show there.
        p.y.sub(base).div(26).add(fine.r.sub(0.55).mul(1.15)).add(smoothstep(170, 70, r).mul(smoothstep(cloudBase - 62, cloudBase - 18, p.y)).mul(1.1)),
        0,
        1,
    );
});

/** Coarse 2-octave ceiling shadow query. */
const makeCeilingShadow = () => Fn(([p]: [any]) => {
    const noise = readStormNoise();
    const t = u.seconds;
    const off = vec2(p.x, p.z).sub(readAxis(float(cloudBase))).toVar();
    const r = length(off).toVar();
    const twist = float(520).div(r.add(190)).add(t.mul(0.028));
    const c = cos(twist);
    const s = sin(twist);
    const turned = vec2(off.x.mul(c).sub(off.y.mul(s)), off.x.mul(s).add(off.y.mul(c)));
    const q = vec3(turned.x.div(560), p.y.div(330), turned.y.div(560));
    const big = texture3D(noise, q);
    const lump = texture3D(noise, q.mul(2.3).add(vec3(0.31, t.mul(0.003), 0.17)));
    const wall = smoothstep(210, 60, r).mul(58);
    const rim = r.add(big.r.sub(0.5).mul(330)).add(lump.r.sub(0.5).mul(150));
    const lift = smoothstep(330, 560, rim).mul(260);
    const base = float(cloudBase + 38).sub(wall).add(lift).sub(big.r.sub(0.42).mul(135)).sub(lump.r.sub(0.45).mul(74));
    return clamp(p.y.sub(base).div(26).add(lump.r.sub(0.55).mul(1.15)).add(smoothstep(170, 70, r).mul(smoothstep(cloudBase - 62, cloudBase - 18, p.y)).mul(1.1)), 0, 1);
});

const marchSteps = uniform(60);
const deckSteps = uniform(20);
/** How finely the storm is walked through: it is most of a picture's cost. */
export function setStormDetail([march, deck]: readonly [number, number]) {
    marchSteps.value = march;
    deckSteps.value = deck;
}

const historyNode = texture(new Texture());

const grainyNode = texture(new Texture());
/** One dot of the picture, as a share of it. */
const dotSize = uniform(new Vector2());
/** The picture with its grain taken out: four looks between its dots, which even out a jitter
 *  that goes from dot to dot. Laid over the screen as it is, that jitter shows as a mesh. */
const soften = /*@__PURE__*/ Fn(() => {
    const at = (x: number, y: number) => grainyNode.sample(screenUV.add(dotSize.mul(vec2(x, y)))) as any;
    return at(-0.5, -0.5).add(at(0.5, -0.5)).add(at(-0.5, 0.5)).add(at(0.5, 0.5)).mul(0.25);
});

const drawSky = (isBare: boolean) => Fn(() => {
    const [readFunnel, readFunnelShadow, readFunnelDepthOnly, readCeiling, readCeilingShadow, readOpenSky] = [
        makeFunnel(isBare),
        makeFunnelShadow(),
        makeFunnelDepthOnly(),
        makeCeiling(isBare),
        makeCeilingShadow(),
        makeOpenSky(isBare),
    ];
    //  Below the horizon open sky clouds are 0, so skip all 11 3D noise reads.
    const readSkyAbove = (dir: any) => {
        const res = skyBehind(dir).toVar();
        If(dir.y.greaterThan(0.005), () => {
            res.assign(readOpenSky(dir));
        });
        return res;
    };
    const ndc = vec2(screenUV.x, screenUV.y.oneMinus()).mul(2).sub(1);
    const far = u.unproject.mul(vec4(ndc.x, ndc.y, 0.5, 1));
    const rd = normalize(far.xyz.div(far.w).sub(u.eye)).toVar();
    const ro = u.eye;
    //  Interleaved gradient noise, turned each frame, hides the steps.
    const jitter = fract(
        float(52.9829189).mul(
            fract(
                dot(
                    screenCoordinate.xy.add(u.frame.mul(5.588238)),
                    vec2(0.06711056, 0.00583715),
                ),
            ),
        ),
    ).toVar();
    const color = vec3(0).toVar();
    const clear = float(1).toVar();
    const funnelClear = float(1).toVar();
    //  Where along the ray the funnel's face stands, weighed by what is seen.
    const face = float(0).toVar();
    const faceWeight = float(0).toVar();
    const sun = u.sun;
    const toSun = clamp(dot(rd, sun), 0, 1);
    //  With the sun at the driver's back the face it shines on is what is seen.
    const fromSun = smoothstep(0.35, -0.75, dot(rd, sun)).toVar();

    //  The funnel.
    const flatLength = max(length(vec2(rd.x, rd.z)), 0.02);
    const toFoot = vec2(u.foot.x, u.foot.y).add(u.lean.mul(0.4)).sub(vec2(ro.x, ro.z));
    const nearest = dot(toFoot, vec2(rd.x, rd.z)).div(flatLength.mul(flatLength));
    const heightThere = clamp(ro.y.add(rd.y.mul(max(nearest, 0))), 0, cloudBase + 60);
    const axisThere = readAxis(heightThere);
    const toAxis = axisThere.sub(vec2(ro.x, ro.z));
    const mid = dot(toAxis, vec2(rd.x, rd.z)).div(flatLength.mul(flatLength));
    const bound = readRadius(heightThere)
        .add(26)
        .add(smoothstep(74, 44, heightThere).mul(34))
        .add(smoothstep(50, cloudBase, heightThere).mul(70));
    const half = min(bound.div(flatLength), 230);
    const miss = abs(rd.x.mul(toAxis.y).sub(rd.z.mul(toAxis.x))).div(flatLength);
    const enter = max(mid.sub(half), 0.5).toVar();
    const leave = mid.add(half).toVar();
    //  Stop at the ground and at the cloud's belly.
    If(rd.y.lessThan(-0.0001), () => {
        leave.assign(min(leave, max(ro.y.sub(u.ground), 0.1).div(rd.y.negate())));
    });
    If(rd.y.greaterThan(0.0001), () => {
        leave.assign(min(leave, float(cloudBase + 50).sub(ro.y).div(rd.y)));
    });
    If(miss.lessThan(bound).and(leave.greaterThan(enter)), () => {
        const stepLength = leave.sub(enter).div(marchSteps);
        //  Long strides through clear air, short ones at the wall, so the ray
        //  finds its face and its lumps stay hard beside the car.
        const stride = stepLength.toVar();
        const at = enter.add(stepLength.mul(jitter)).toVar();
        Loop({ start: 0, end: marchSteps as any, type: "int", condition: "<" }, () => {
            const p = ro.add(rd.mul(at)).toVar();
            const h = p.y;
            const axis = readAxis(h).toVar();
            const offLoop = vec2(p.x, p.z).sub(axis).toVar();
            const rApprox = length(offLoop).toVar();
            const collarBound = exp(max(h, 0).div(-6.8)).mul(u.foot.z);
            const roughBound = mix(float(4.2), float(38), pow(clamp(h.div(cloudBase), 0, 1), 1.7));
            const highBound = smoothstep(46, cloudBase, h);
            const maxR = max(
                readRadius(h).add(collarBound.mul(22)).add(roughBound.mul(1.55)).add(mix(float(6), float(42), highBound)),
                select(h.lessThan(46), float(72).add(h.mul(0.3)), float(0)),
            );
            const stride = stepLength.toVar();
            If(rApprox.greaterThan(maxR), () => {
                stride.assign(max(stepLength, rApprox.sub(maxR).mul(0.5)));
            }).Else(() => {
                const d = readFunnel(p).toVar();
                const density = d.x.mul(1.1).add(d.y.mul(0.17)).toVar();
                //  With few steps each must be longer, or a ray ends before the wall is shut.
                const least = isBare ? max(float(1.2), at.mul(0.022)) : max(float(0.5), at.mul(0.011));
                stride.assign(select(d.z.greaterThan(-0.5), least, clamp(d.z.negate().mul(0.5), least, stepLength)));
                If(density.greaterThan(0.0015), () => {
                    //  Which side of the whole column this is: the sun's is warm and
                    //  open, the other falls into shade. That is its roundness.
                    const round = dot(normalize(offLoop.add(1e-4)), normalize(vec2(sun.x, sun.z))).mul(0.5).add(0.5) as any;
                    //  How much of the low sun gets here, from one coarse look toward it.
                    //  Bare or deep behind opacity, its round alone says so.
                    const shade = isBare
                        ? smoothstep(0.4, 0.95, round)
                        : (() => {
                            const sVal = smoothstep(0.4, 0.95, round).toVar();
                            If(clear.greaterThan(0.06), () => {
                                const s1 = readFunnelShadow(p.add(sun.mul(11)));
                                sVal.assign(exp(s1.x.mul(-3.4).sub(s1.y.mul(0.9))));
                            });
                            return sVal;
                        })();
                    //  Which way the lump under this point faces: its sun side is
                    //  lit, the crease behind it is not. Bare, pure dust, or deep behind
                    //  opacity, its streaks stand for its lumps.
                    const facing = isBare
                        ? d.w.mul(0.7).add(0.1)
                        : (() => {
                            const fVal = d.w.mul(0.7).add(0.1).toVar();
                            If(clear.greaterThan(0.08).and(d.x.greaterThan(0.01)), () => {
                                const s2z = readFunnelDepthOnly(p.add(vec3(sun.x, 0.55, sun.z).mul(1.9)));
                                fVal.assign(clamp(d.z.sub(s2z).mul(0.2).add(0.42), 0, 1));
                            });
                            return fVal;
                        })();
                    const up = clamp(p.y.div(cloudBase), 0, 1);
                    const dusty = clamp(
                        d.y.mul(0.8).add(exp(p.y.div(-7)).mul(0.95)),
                        0,
                        1,
                    );
                    const body = mix(vec3(0.0135, 0.0195, 0.0235), vec3(0.034, 0.0215, 0.013), dusty);
                    //  The foot is heavy wet earth: the sun does not get far in.
                    const heavy = exp(max(p.y.sub(u.ground), 0).div(-7)).mul(0.62).oneMinus();
                    //  Deep between the streaks is dark, their backs catch sky.
                    const relief = smoothstep(-3, 16, d.z);
                    const soft = body
                        .mul(mix(float(1.5), float(0.34), relief))
                        .mul(mix(float(0.42), float(1.45), d.w))
                        .mul(mix(float(0.22), float(2.1), facing))
                        .mul(mix(float(1.25), float(0.7), up));
                    const gold = u.sunColor
                        .mul(shade)
                        .mul(float(0.04).add(pow(toSun, 5).mul(0.42)).add(fromSun.mul(0.036)))
                        .mul(mix(float(0.3), float(1.3), d.w))
                        .mul(mix(float(0.12), float(1.9), facing))
                        .mul(mix(float(1), float(0.5), up))
                        .mul(mix(float(0.25), mix(float(2.1), float(0.95), fromSun), pow(round, 3)))
                        .mul(heavy);
                    //  Never quite black: the sky gets into every crease.
                    const lit = soft.mul(mix(float(1), float(0.42), fromSun)).add(vec3(0.0075, 0.0098, 0.0115)).add(gold.mul(mix(mix(vec3(0.72, 0.9, 1.35), vec3(0.5, 0.66, 0.92), fromSun), vec3(0.62, 0.42, 0.26), dusty))).toVar();
                    const fromFlash = vec2(p.x, p.z).sub(u.flash.xy);
                    lit.addAssign(vec3(0.62, 0.74, 1).mul(u.flash.z).mul(exp(dot(fromFlash, fromFlash).div(-42000))).mul(d.w.mul(0.34).add(0.03)).mul(up));
                    const take = float(1).sub(exp(density.mul(stride).negate()));
                    color.addAssign(lit.mul(take).mul(clear));
                    const weight = take.mul(clear);
                    face.addAssign(at.mul(weight));
                    faceWeight.addAssign(weight);
                    clear.mulAssign(float(1).sub(take));
                    funnelClear.mulAssign(float(1).sub(take));
                });
            });
            at.addAssign(stride);
            If(clear.lessThan(0.015).or(at.greaterThan(leave)), () => {
                Break();
            });
        });
    });

    //  The wall is solid: what little a ray that ran out of steps lets by is
    //  shut, or the field shows through the dark of it.
    const shut = clamp(funnelClear.sub(0.16).div(0.84), 0, 1).toVar();
    color.mulAssign(float(1).sub(shut).div(max(float(1).sub(funnelClear), 0.001)));
    clear.assign(shut);
    funnelClear.assign(shut);

    //  The ceiling.
    If(rd.y.greaterThan(0.012).and(clear.greaterThan(0.02)), () => {
        const low = float(cloudBase - 78);
        const t0 = max(low.sub(ro.y).div(rd.y), 0);
        const t1 = float(cloudBase + 150).sub(ro.y).div(rd.y);
        const stretch = min(t1.sub(t0), 900);
        const stepLength = stretch.div(deckSteps);
        const at = t0.add(stepLength.mul(jitter)).toVar();
        const deckClear = float(1).toVar();
        const deck = vec3(0).toVar();
        const deckAxis = readAxis(float(cloudBase)).toVar();
        Loop({ start: 0, end: deckSteps as any, type: "int", condition: "<" }, () => {
            const p = ro.add(rd.mul(at)).toVar();
            const rDeck = length(vec2(p.x, p.z).sub(deckAxis));
            If(rDeck.lessThan(800), () => {
                const d = readCeiling(p).toVar();
                If(d.greaterThan(0.01), () => {
                    const toward = vec3(sun.x, -0.25, sun.z).mul(46);
                    const open = isBare
                        ? d.oneMinus().mul(0.22)
                        : (() => {
                            const oVal = d.oneMinus().mul(0.22).toVar();
                            If(deckClear.greaterThan(0.08), () => {
                                oVal.assign(clamp(d.sub(readCeilingShadow(p.add(toward))).add(0.06), 0, 1));
                            });
                            return oVal;
                        })();
                    const above = clamp(p.y.sub(cloudBase - 40).div(150), 0, 1);
                    const cool = mix(vec3(0.075, 0.1, 0.11), vec3(0.006, 0.0105, 0.0135), smoothstep(0.05, 0.75, d));
                    const flat = normalize(vec2(rd.x, rd.z));
                    const side = pow(dot(flat, normalize(vec2(sun.x, sun.z))).mul(0.5).add(0.5), 3);
                    const warm = u.sunColor
                        .mul(open)
                        .mul(mix(float(0.004), float(0.13), side))
                        .mul(float(1).sub(above.mul(0.6)));
                    const away = vec2(p.x, p.z).sub(u.flash.xy);
                    const bolt = u.flash.z.mul(exp(dot(away, away).div(-42000))).mul(d);
                    //  The strip under the deck lights the bellies that hang lowest.
                    const hang = exp(p.y.sub(cloudBase - 70).div(-34));
                    const belly = mix(vec3(0.014, 0.03, 0.038), vec3(0.72, 0.29, 0.17), side.mul(side))
                        .mul(hang)
                        .mul(float(1).sub(smoothstep(0.2, 0.95, d).mul(0.75)));
                    //  Round the funnel it is as dark as the funnel.
                    const near = smoothstep(520, 110, length(vec2(p.x, p.z).sub(u.foot.xy).sub(u.lean))) as any;
                    const lit = mix(cool.add(warm).add(belly), vec3(0.017, 0.024, 0.029).mul(d.oneMinus().mul(1.6).add(0.45)).add(warm.mul(0.3)), near.mul(0.88)).add(vec3(0.62, 0.74, 1).mul(bolt));
                    const take = float(1).sub(exp(d.mul(stepLength).mul(-0.05)));
                    deck.addAssign(lit.mul(take).mul(deckClear));
                    deckClear.mulAssign(float(1).sub(take));
                });
            });
            If(deckClear.lessThan(0.02), () => {
                Break();
            });
            at.addAssign(stepLength);
        });
        //  Far cloud melts into the strip.
        //  From high up it would begin on a line at the eye's own height.
        const fade = exp(t0.div(-2600)).mul(smoothstep(0.012, 0.085, rd.y));
        const through = deck.toVar();
        If(deckClear.mul(fade).add(fade.oneMinus()).greaterThan(0.004), () => {
            const behind = readSkyAbove(rd);
            through.assign(mix(behind, deck.add(behind.mul(deckClear)), fade));
        });
        color.addAssign(through.mul(clear));
        clear.assign(0);
    });
    If(clear.greaterThan(0.01), () => {
        color.addAssign(readSkyAbove(rd).mul(clear));
    });
    const drawn = vec4(color, float(1).sub(funnelClear));
    //  One bad number would live in the history for good.
    const now = select(color.r.add(color.g).add(color.b).greaterThanEqual(0), drawn, vec4(0)).toVar();
    //  The history, found where this direction stood last frame: the funnel
    //  at its own distance, the sky far off.
    const isFunnel = smoothstep(0.05, 0.4, now.w);
    const faceAt = select(faceWeight.greaterThan(0.02), face.div(max(faceWeight, 0.02)), max(mid, 5));
    const away = mix(float(2500), faceAt, isFunnel);
    const stands = ro.add(rd.mul(away)).toVar();
    //  The face turned and went on since the last frame, so its past is
    //  looked for where it was, and its streaks stay sharp.
    const hub = readAxis(clamp(stands.y, 0, cloudBase));
    const arm = vec2(stands.x, stands.z).sub(hub);
    const c0 = cos(u.turned);
    const s0 = sin(u.turned);
    const wasArm = vec2(arm.x.mul(c0).add(arm.y.mul(s0)), arm.y.mul(c0).sub(arm.x.mul(s0)));
    const wasFlat = hub.add(wasArm).sub(u.moved);
    const stood = mix(stands, vec3(wasFlat.x, stands.y, wasFlat.y), isFunnel);
    const was = u.before.mul(vec4(stood, 1));
    const wasAt = vec2(was.x.div(was.w), was.y.div(was.w).negate()).mul(0.5).add(0.5).toVar();
    const isIn = wasAt.x.greaterThan(0.001).and(wasAt.x.lessThan(0.999)).and(wasAt.y.greaterThan(0.001)).and(wasAt.y.lessThan(0.999)).and(was.w.greaterThan(0));
    const old = (historyNode.sample(wasAt) as any).toVar();
    const isSound = old.r.greaterThanEqual(0).and(old.r.lessThan(1000));
    //  In a fast swing the past of a pixel by the funnel's edge can be the
    //  funnel where now there is sky: such a past is let go, or the edge
    //  leaves steps behind it.
    const swept = length(wasAt.sub(screenUV).mul(vec2(960, 540)));
    const isStale = smoothstep(0.12, 0.45, abs(old.w.sub(now.w))).mul(smoothstep(3, 12, swept));
    return mix(now, select(isSound, old, now), select(isIn, mix(u.keep, u.keepNear, isFunnel).mul(isStale.oneMinus()), float(0)));
});

export interface Atmosphere {
    /** The picture, sampled at `screenUV`. */
    picture: ReturnType<typeof texture>;
    /** Draws the volume for `camera` before the scene. */
    draw(renderer: WebGPURenderer, camera: PerspectiveCamera): void;
    setSize(width: number, height: number): void;
    /** Draws it with a sixth of the looks at the noise, from the next picture on. */
    setBare(isBare: boolean): void;
    dispose(): void;
}

const inverse = new Matrix4();

export function createAtmosphere(): Atmosphere {
    const makeTarget = () =>
        new RenderTarget(960, 540, {
            type: HalfFloatType,
            depthBuffer: false,
            magFilter: LinearFilter,
            minFilter: LinearFilter,
        });
    let front = makeTarget();
    let back = makeTarget();
    /** Bare, what the screen is laid with. The history keeps the picture as it was drawn. */
    const smooth = makeTarget();
    let softener: NodeMaterial | undefined;
    const picture = texture(front.texture);
    let hasHistory = false;
    let lastBolt = 0;
    const lastEye = new Vector3();
    const makeFlat = (name: string, paint: any) => {
        const material = new NodeMaterial();
        material.name = name;
        material.fragmentNode = paint();
        material.depthTest = false;
        material.depthWrite = false;
        return material;
    };
    let isMadeBare = false;
    /** The plain one and the other, each kept once made: a switch of level shows at once. */
    const materials = new Map<boolean, NodeMaterial>();
    const quad = new QuadMesh(undefined as never);
    return {
        picture,
        setSize(width, height) {
            const w = Math.max(8, Math.round(width));
            const h = Math.max(8, Math.round(height));
            if (front.width === w && front.height === h) return;
            front.setSize(w, h);
            back.setSize(w, h);
            smooth.setSize(w, h);
            hasHistory = false;
        },
        setBare(isBare) {
            isMadeBare = isBare;
        },
        draw(renderer, camera) {
            let material = materials.get(isMadeBare);
            if (!material) materials.set(isMadeBare, (material = makeFlat("atmosphere", drawSky(isMadeBare))));
            quad.material = material;
            camera.updateMatrixWorld();
            u.eye.value.setFromMatrixPosition(camera.matrixWorld);
            inverse.copy(camera.projectionMatrixInverse);
            u.unproject.value.multiplyMatrices(camera.matrixWorld, inverse);
            u.frame.value = (u.frame.value + 1) % 64;
            const before = renderer.getRenderTarget();
            if (lastEye.distanceToSquared(u.eye.value) > 400) hasHistory = false;
            lastEye.copy(u.eye.value);
            //  Beside it the streaks outrun the history, so less of it is kept.
            const away = Math.hypot(u.foot.value.x - u.eye.value.x, u.foot.value.y - u.eye.value.z);
            u.keep.value = hasHistory ? 0.82 : 0;
            u.keepNear.value = hasHistory ? 0.62 + 0.2 * Math.min(1, Math.max(0, (away - 40) / 70)) : 0;
            //  A flash is new light everywhere at once: the past is dropped, or
            //  it shows in blocks where the view has just come round.
            const bolt = u.flash.value.z;
            const change = Math.min(1, Math.abs(bolt - lastBolt) / (Math.max(bolt, lastBolt) * 0.35 + 0.05));
            lastBolt = bolt;
            u.keep.value *= 1 - change * 0.9;
            u.keepNear.value *= 1 - change * 0.9;
            historyNode.value = front.texture;
            renderer.setRenderTarget(back);
            quad.render(renderer);
            [front, back] = [back, front];
            picture.value = front.texture;
            if (isMadeBare) {
                //  Once at the picture's own size, so each dot of the screen looks once.
                softener ??= makeFlat("atmosphere soften", soften);
                quad.material = softener;
                grainyNode.value = front.texture;
                dotSize.value.set(1 / front.width, 1 / front.height);
                renderer.setRenderTarget(smooth);
                quad.render(renderer);
                picture.value = smooth.texture;
            }
            renderer.setRenderTarget(before);
            u.before.value.multiplyMatrices(
                camera.projectionMatrix,
                camera.matrixWorldInverse,
            );
            hasHistory = true;
        },
        dispose() {
            front.dispose();
            back.dispose();
            smooth.dispose();
            softener?.dispose();
            for (const material of materials.values()) material.dispose();
        },
    };
}

export { texture, sqrt };
