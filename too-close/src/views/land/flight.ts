import { cameraPosition, clamp, cos, cross, dFdx, dFdy, dot, float, floor, fract, length, max, min, mix, normalize, positionView, sign, sin, smoothstep, sqrt, uniformArray, vec2, vec3 } from "three/tsl";
import { Vector2 } from "three/webgpu";
import { particleClock } from "../effects/particles";
import { stormUniforms } from "../storm/atmosphere";

//  How a loose thing goes: out along its throw, then down to lie where it
//  fell, or up and round in the funnel.

export const turnBy = (point: any, axis: any, angle: any): any => {
    const c = cos(angle) as any;
    const s = sin(angle) as any;
    return point.mul(c).add(cross(axis, point).mul(s)).add(axis.mul(dot(axis, point)).mul(c.oneMinus()));
};

/** A piece's own axis, from its number. */
export const axisOf = (seed: any): any => normalize(vec3(sin(seed.mul(91)), cos(seed.mul(57)), sin(seed.mul(33).add(1))).add(0.01));

/** Turns `point`, a corner or a normal of a thing made long in z, so it flies
 *  with its length along `way`: it rolls by `roll` about that, and noses up
 *  and aside by `nod` and `sway`. Wind lays what it carries along itself. */
export const layAlong = (point: any, way: any, roll: any, nod: any, sway: any): any => {
    const aside = normalize(vec3(way.z, 0, way.x.negate())) as any;
    const fore = normalize(way.add(vec3(0, 1, 0).mul(nod)).add(aside.mul(sway))) as any;
    const right = normalize(cross(vec3(0, 1, 0), fore)) as any;
    const over = cross(fore, right) as any;
    const c = cos(roll) as any;
    const s = sin(roll) as any;
    return right.mul(point.x.mul(c).sub(point.y.mul(s))).add(over.mul(point.x.mul(s).add(point.y.mul(c)))).add(fore.mul(point.z));
};

//  Where the funnel's foot was, a knot each `knot` seconds, so what it took
//  keeps the side it was taken from. Read from where the foot is now, a piece
//  would whip round as the foot goes by the place it stood.
const knot = 0.4;
const knots = 64;
const feet = Array.from({ length: knots }, () => new Vector2());
const footPath = uniformArray(feet as never, "vec2") as any;
let lastKnot = -1;
const lastFoot = new Vector2(1e6, 0);
const pace = new Vector2();

/** Notes where the foot stands. Once a frame. */
export function noteFoot(delta: number) {
    const { x, y } = stormUniforms.foot.value;
    const at = particleClock.value / knot;
    const now = Math.floor(at);
    const isNew = Math.hypot(x - lastFoot.x, y - lastFoot.y) > 25;
    if (isNew) for (const each of feet) each.set(x, y);
    if (!isNew && delta > 0) pace.set(x - lastFoot.x, y - lastFoot.y).divideScalar(delta);
    else pace.set(0, 0);
    lastFoot.set(x, y);
    //  The knot ahead is a guess until its second comes.
    for (let each = Math.max(lastKnot + 1, now - knots + 3); each <= now; each++) feet[each % knots]?.set(x + pace.x * (each - at) * knot, y + pace.y * (each - at) * knot);
    feet[(now + 1) % knots]?.set(x + pace.x * (now + 1 - at) * knot, y + pace.y * (now + 1 - at) * knot);
    lastKnot = now;
}

/** Where the foot was `age` seconds ago, up to about 20. */
export const footBefore = (age: any): any => {
    const at = max((particleClock as any).sub(clamp(age, 0, 20)).div(knot), 0) as any;
    const low = floor(at) as any;
    const pick = (each: any): any => footPath.element(each.mod(knots).toInt());
    return mix(pick(low), pick(low.add(1)), fract(at));
};

/** How far round a thing has gone `age` seconds after it was taken `from`
 *  metres out, on its way to `to` by `inward` seconds, at about `speed` metres
 *  a second. The rate changes as it goes in, so this is the rate's sum over
 *  that time: the time times the rate would run away with its age. */
export const goneRound = (age: any, from: any, to: any, inward: any, speed: any): any => {
    const slow = float(speed).div(float(from).add(7)) as any;
    const fast = float(speed).div(float(to).add(7)) as any;
    const share = clamp(age.div(inward), 0, 1) as any;
    const eased = inward.mul(share.mul(share).mul(share).sub(share.mul(share).mul(share).mul(share).mul(0.5))).add(max(age.sub(inward), 0)) as any;
    return slow.mul(age).add(fast.sub(slow).mul(eased));
};

/** The same for what goes up the funnel over and over, `life` seconds each
 *  time: it goes round slower as it climbs. */
export const goneRoundFor = (age: any, reach: any, life: any, speed: any): any => {
    const turns = age.div(life) as any;
    const share = fract(turns) as any;
    return float(speed).div(float(reach).add(7)).mul(life).mul(floor(turns).mul(0.8).add(share).sub(share.mul(share).mul(0.2)));
};

/** Round and up about the funnel's foot: `reach` out, `lift` up, `angle` round. */
export const orbitAt = (reach: any, lift: any, low: any, angle: any): any => {
    const share = clamp(lift.div(165), 0, 1);
    return vec3(
        stormUniforms.foot.x.add((cos(angle) as any).mul(reach)).add(stormUniforms.lean.x.mul(share)),
        lift.add(low),
        stormUniforms.foot.y.add((sin(angle) as any).mul(reach)).add(stormUniforms.lean.y.mul(share)),
    );
};

/** 1 for a place that stands between the eye and the funnel's foot. */
export const hidesFoot = (place: any): any => {
    const toEye = cameraPosition.xz.sub(vec2(stormUniforms.foot.x, stormUniforms.foot.y)) as any;
    const toPlace = place.xz.sub(vec2(stormUniforms.foot.x, stormUniforms.foot.y)) as any;
    const eyeOut = max(length(toEye), 1) as any;
    const out = max(length(toPlace), 1) as any;
    return smoothstep(0.45, 0.9, dot(toEye, toPlace).div(eyeOut).div(out)).mul(smoothstep(6, 13, out)).mul(smoothstep(110, 70, eyeOut));
};

/** As hidesFoot, but slowly on the way round, or a thing would leap. */
const risesOver = (place: any): any => {
    const toEye = cameraPosition.xz.sub(vec2(stormUniforms.foot.x, stormUniforms.foot.y)) as any;
    const toPlace = place.xz.sub(vec2(stormUniforms.foot.x, stormUniforms.foot.y)) as any;
    const eyeOut = max(length(toEye), 1) as any;
    const out = max(length(toPlace), 1) as any;
    return smoothstep(-0.35, 0.92, dot(toEye, toPlace).div(eyeOut).div(out)).mul(smoothstep(4, 16, out)).mul(smoothstep(110, 70, eyeOut));
};

/** Lifts what would pass between the eye and the funnel's foot over the
 *  picture, so nothing big stands in front of the storm. Only for an eye near
 *  the ground: from high up it would lift things into view. */
export const passOver = (place: any): any => place.add((vec3 as any)(0, risesOver(place).mul(smoothstep(16, 8, cameraPosition.y)).mul(15), 0));

/** Bends a sheet about its middle as a cylinder bends: `off` a place on it and
 *  `facing` its face there, both from the middle, `by` in radians a metre. */
export function bendSheet(off: any, facing: any, seed: any, by: any): { off: any; facing: any } {
    //  Both faces of a sheet must bend the same way.
    const side = sign(dot(facing, vec3(0.31, 0.87, 0.39)).add(1e-4)) as any;
    const out = facing.mul(side) as any;
    const along = normalize(cross(out, vec3(sin(seed.mul(47)), cos(seed.mul(29)).mul(0.6), cos(seed.mul(71))).add(0.013))) as any;
    const reach = dot(off, along) as any;
    const k = max(by, 0.01) as any;
    const turned = k.mul(reach) as any;
    return {
        off: off.add(along.mul((sin(turned) as any).div(k).sub(reach))).add(out.mul((cos(turned) as any).oneMinus().div(k))),
        facing: out.mul(cos(turned)).sub(along.mul(sin(turned))).mul(side),
    };
}

/** Where a thing is `age` seconds after it left `start` thrown at `push`, and
 *  how far it has turned. `taken` 1 goes up the funnel for `life` seconds, 0
 *  falls and lies on the land. `ease` is how slowly it lets go, `pace` how
 *  fast it goes round and turns over against its neighbors. */
export function flyFrom(start: any, push: any, age: any, seed: any, taken: any, life: any, ease: any, pace: any = float(1), isKept = false) {
    const slow = age.mul(age).div(age.add(ease));
    const gravity = 15;
    //  Down to the land, which it leaves its height above.
    const fall = push.y.add(sqrt(push.y.mul(push.y).add(max(start.w, 0).mul(2 * gravity)))).div(gravity);
    const down = min(slow, fall);
    const flown = start.xyz
        .add(vec3(push.x, 0, push.z).mul(down.mul(float(1).sub(clamp(down.mul(0.12), 0, 0.6)))))
        .add(vec3(0, push.y.mul(down).sub(down.mul(down).mul(gravity / 2)), 0));
    const toFoot = start.xz.sub(footBefore(age)) as any;
    const cycle = clamp(slow.div(life), 0, 1);
    const out = max(length(toFoot), 6) as any;
    const last = float(15).add(seed.mul(25)) as any;
    const reach = mix(out, last, smoothstep(0, 0.45, cycle)) as any;
    const angle = (toFoot.y as any).atan(toFoot.x).add(goneRound(slow, out, last, float(life).mul(0.45), float(33).mul(pace)));
    const lift = cycle.mul(cycle).mul(push.y.mul(3).add(34)).add(cycle.mul(push.y));
    const orbit = orbitAt(reach, lift, start.y, angle);
    const outward = start.xyz.add(vec3(push.x, push.y.mul(0.5), push.z).mul(slow.mul(0.6)));
    const caught = mix(outward, passOver(orbit), smoothstep(0, 0.8, slow));
    const rate = float(1).add(seed.mul(2.2)).mul(pace);
    const thrown = push.xz.div(max(length(push.xz), 0.1)) as any;
    return {
        /** The way it goes over the land, for what the wind lays along it. */
        way: normalize(mix(vec3(thrown.x, 0, thrown.y), vec3((sin(angle) as any).negate(), 0.16, cos(angle)), taken)) as any,
        place: mix(flown, caught, taken) as any,
        turned: mix(down.mul(rate.mul(1.8)), slow.mul(rate), taken) as any,
        /** 1 once it lies on the land. */
        rest: smoothstep(fall.mul(0.86), fall.add(0.2), slow).mul(float(1).sub(taken)) as any,
        /** 1 while it is there, 0 once the cloud has it, or the land unless it `isKept`. */
        kept: mix(isKept ? float(1) : smoothstep(26, 21, age), smoothstep(1, 0.8, cycle), taken) as any,
    };
}

/** Leans the normal of a face by a slope read along its u and v, with no
 *  tangents in the geometry. In view space. */
export function bumpNormal(normalAt: any, uvAt: any, slope: any): any {
    const q0 = dFdx(positionView) as any;
    const q1 = dFdy(positionView) as any;
    const s0 = dFdx(uvAt) as any;
    const s1 = dFdy(uvAt) as any;
    const across = cross(q1, normalAt).mul(s0.x).add(cross(normalAt, q0).mul(s1.x)) as any;
    const up = cross(q1, normalAt).mul(s0.y).add(cross(normalAt, q0).mul(s1.y)) as any;
    const size = max(max(dot(across, across), dot(up, up)), 1e-12);
    const by = float(1).div(sqrt(size));
    return normalize(normalAt.add(across.mul(by).mul(slope.x)).add(up.mul(by).mul(slope.y)));
}
