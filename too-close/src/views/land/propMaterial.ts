import { MeshLambertNodeMaterial, MeshStandardNodeMaterial, Vector3 } from "three/webgpu";
import { attribute, cameraPosition, clamp, cos, dFdx, dFdy, dot, float, floor, Fn, fract, If, length, max, min, mix, normalGeometry, normalize, positionGeometry, positionWorld, pow, reflect, screenCoordinate, sin, smoothstep, step, texture3D, transformNormalToView, uniform, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { withAir } from "../air";
import { particleClock } from "../effects/particles";
import { readReflectedSky } from "../sky";
import { stormUniforms } from "../storm/atmosphere";
import { readStormNoise } from "../storm/noise";
import { axisOf, bendSheet, bumpNormal, flyFrom, hidesFoot, turnBy } from "./flight";
import { lies, Skin } from "./pieces";
import { Build, Ground, readBuildDetailGrad, readBuildScan, readBuildScanGrad, readGroundScanGrad } from "./scans";
import { readSprays } from "./sprays";

//  One material for everything that stands on the land. The vertex half holds
//  each thing up until it breaks, then carries its pieces off one after
//  another. The other half paints boards, tin, brick and leaves.

const isSkin = (skin: any, value: Skin): any => step(value - 0.5, skin).mul(step(skin, value + 0.5));
export const hashOf = /*@__PURE__*/ Fn(([value]: [any]) => fract(sin(value.mul(78.233).add(1.7)).mul(43758.5453)));

const scanBySkin: readonly Build[] = [
    Build.Planks, Build.Planks, Build.Siding, Build.Tin, Build.Rust, Build.Shingles, Build.Brick, Build.Bark,
    Build.Planks, Build.Planks, Build.Planks, Build.Planks, Build.Tin, Build.Bark, Build.Planks,
];

/** What a face is painted with: `tint` with its skin, the face's own metres,
 *  the thing's own metres, and `weather`: 0 red boards, 0.45 white, 0.9 bare. */
export function paintSkin(tint: any, at: any, local: any, own: any, weather: any) {
    const skin = tint.w.add(0.01).toVar() as any;
    const atDx = dFdx(at).toVar() as any;
    const atDy = dFdy(at).toVar() as any;
    const noise = readStormNoise();
    const layer = scanBySkin.slice(1).reduce((held: any, value, index) => skin.greaterThan(index + 0.5).select(float(value), held), float(scanBySkin[0] ?? 0)) as any;
    const isBark = isSkin(skin, Skin.Bark);
    const span = float(2).sub(isBark.mul(0.7)) as any;
    const isBoards = isSkin(skin, Skin.Boards);
    const isTinOnly = isSkin(skin, Skin.Tin);
    const isScanned = step(0.5, skin).mul(step(skin, Skin.Bark + 0.5)).add(isSkin(skin, Skin.Timber)).add(isSkin(skin, Skin.Sail)) as any;
    const scan = readBuildScan(at.div(span), layer) as any;
    const detail = Fn(() => {
        const res = vec3(0, 0, 0.5).toVar() as any;
        If(isScanned.greaterThan(0.5), () => {
            res.assign(readBuildDetailGrad(at.div(span), layer, atDx.div(span), atDy.div(span)));
        });
        return res;
    })();
    const blotch = texture3D(noise, local.mul(vec3(0.21, 0.09, 0.21)).add(own)).r as any;
    const streak = Fn(() => {
        const res = float(0.5).toVar() as any;
        If(isBoards.add(isTinOnly).greaterThan(0.5), () => {
            res.assign(texture3D(noise, vec3(at.x.mul(0.45), at.y.mul(0.035).add(own), 0.3), 0).r);
        });
        return res;
    })();
    //  Some barns were never painted, and some only once.
    const bareWood = vec3(0.135, 0.112, 0.09);
    const paint = weather.greaterThan(0.7).select(bareWood, weather.greaterThan(0.3).select(vec3(0.4, 0.38, 0.33), tint.xyz));
    let color: any = mix(tint.xyz, paint, isBoards).mul(mix(vec3(1), scan, isScanned));
    const bare = smoothstep(0.5, 0.68, streak.mul(0.6).add(blotch.mul(0.3)).add(scan.x.mul(0.06))).mul(isBoards);
    color = mix(color, bareWood.mul(scan), bare.mul(0.8));
    //  Rust runs down tin from its nails and laps.
    const rust = smoothstep(0.52, 0.66, streak.mul(0.6).add(blotch.mul(0.4))).mul(isTinOnly);
    color = mix(color, vec3(0.16, 0.06, 0.025).mul(scan), rust.mul(0.8));
    color = mix(color, color.mul(vec3(1.05, 0.62, 0.42)), isSkin(skin, Skin.Rust));
    color = color.mul(mix(float(1), mix(float(0.7), float(1.12), blotch), isScanned));
    const isHay = isSkin(skin, Skin.Straw);
    //  Stalks laid along the face's own grain: the field's scan, drawn out
    //  twice over so no straw is met again. Sun and rain have grayed the skin.
    const straws = Fn(() => {
        const res = vec3(1).toVar() as any;
        If(isHay.greaterThan(0.5), () => {
            const s1 = readGroundScanGrad(vec2(at.x.mul(1.35), at.y.mul(0.42)), float(Ground.Straw), vec2(atDx.x.mul(1.35), atDx.y.mul(0.42)), vec2(atDy.x.mul(1.35), atDy.y.mul(0.42)));
            const uv2Dx = vec2(atDx.x.mul(0.52).add(atDx.y.mul(0.07)), atDx.y.mul(0.2));
            const uv2Dy = vec2(atDy.x.mul(0.52).add(atDy.y.mul(0.07)), atDy.y.mul(0.2));
            const s2 = readGroundScanGrad(vec2(at.x.mul(0.52).add(at.y.mul(0.07)).add(0.31), at.y.mul(0.2)), float(Ground.Straw), uv2Dx, uv2Dy);
            res.assign(s1.mul(s2.mul(0.7).add(0.3)));
        });
        return res;
    })();
    const weathered = mix(tint.xyz, (vec3 as any)(dot(tint.xyz, vec3(0.4, 0.45, 0.15))).mul(vec3(1.1, 0.96, 0.66)), smoothstep(0.35, 0.65, blotch).mul(0.42).add(0.06)) as any;
    color = mix(color, weathered.mul(mix(vec3(1), straws, 0.9)), isHay);
    const isTin = max(isTinOnly, isSkin(skin, Skin.Sail)) as any;
    return { color, detail, rust, isTin, isScanned, skin };
}

/** The same for what has been torn loose already: its broken ends are raw. */
export function paintLoot(tint: any, at: any, local: any, own: any, weather: any) {
    const isEnd = step(Skin.TornBoards - 0.5, tint.w) as any;
    return mix(paintSkin(vec4(tint.xyz, mix(tint.w, float(Skin.Timber), isEnd)), at, local, own, weather).color, rawWood(at), isEnd);
}
const rawWood = (at: any): any => vec3(0.38, 0.262, 0.15).mul(readBuildScan(at.mul(vec2(2.2, 0.35)), float(Build.Planks)));

/** The player's car as drawn: what stands over it is thinned. */
export const mineAt = uniform(new Vector3(0, -999, 0));

/** 0 for a loose thing at `place` that would fill the lens or come between it
 *  and the player's car, 1 once it is `room` metres clear of both. */
export const clearOfSight = (place: any, room: any): any => {
    const toCar = mineAt.sub(cameraPosition) as any;
    const far = max(length(toCar), 0.1) as any;
    const onward = toCar.div(far) as any;
    const off = place.sub(cameraPosition) as any;
    //  Another's car, or none, is not to be kept in sight.
    const along = clamp(dot(off, onward), 0, far.lessThan(40).select(far.add(2), 0)) as any;
    return smoothstep(float(room).mul(0.45), room, length(off.sub(onward.mul(along))));
};

export enum Stand {
    Plain,
    /** Trees: cards of leaves, cut out, that sway. */
    Leafy,
    /** Poles, which thicken far off so their wires are never left alone. */
    Thin,
}

/** The material of a standing thing. Each instance has `stand` (its place and
 *  its yaw), `broke` (when it broke, the blow's x and z, 1 for the funnel's)
 *  and `own` (size, its own number, weather, seconds it takes to go). */
export function makePropMaterial(kind: Stand, isBare = false) {
    const isLeafy = kind === Stand.Leafy;
    //  Leaves have no gloss: seen from behind, the low sun would whiten them.
    const material = (isLeafy || isBare ? new MeshLambertNodeMaterial({ side: isLeafy ? 2 : 0 }) : new MeshStandardNodeMaterial({ roughness: 0.9 })) as MeshStandardNodeMaterial;
    const tint = attribute("tint", "vec4") as any;
    const pivot = attribute("pivot", "vec4") as any;
    const stand = attribute("stand", "vec4") as any;
    const broke = attribute("broke", "vec4") as any;
    const own = attribute("own", "vec4") as any;
    const c = cos(stand.w) as any;
    const s = sin(stand.w) as any;
    const yawed = (v: any): any => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const seed = hashOf(pivot.x.mul(3.1).add(pivot.y.mul(7.7)).add(pivot.z.mul(1.3)).add(own.y.mul(31))) as any;
    const seedB = hashOf(seed.mul(17).add(0.3)) as any;
    const skin = tint.w;
    const seconds = stormUniforms.seconds;
    const toFoot = vec2(stormUniforms.foot.x, stormUniforms.foot.y).sub(stand.xz) as any;
    const far = max(length(toFoot), 1) as any;
    const isStaying = step(5, pivot.w);
    const since = particleClock.sub(broke.x).sub(pivot.w.mul(own.w)) as any;
    const age = max(since, 0).mul(isStaying.oneMinus()) as any;
    const pivotSeed = hashOf(seed.mul(5.7).add(0.9)) as any;
    const scale = own.x;

    //  No two trees are cut to one pattern: each is drawn taller or broader, is
    //  fuller on one side, and wants a few of the limbs another has.
    const own2 = hashOf(own.y.mul(13.7).add(0.21)) as any;
    const stretch = (isLeafy ? vec3(mix(float(1.16), float(0.86), own2), mix(float(0.84), float(1.22), own2), mix(float(1.16), float(0.86), own2).mul(mix(float(0.86), float(1.1), hashOf(own.y.mul(5.3))))) : vec3(1)) as any;
    const isLimb = step(0.27, pivot.w).mul(step(pivot.w, 0.79)) as any;
    const isWanting = isLimb.mul(step(hashOf(pivot.x.mul(2.3).add(pivot.z.mul(5.9)).add(pivot.y).add(own.y.mul(47))), 0.1)) as any;
    const middleOf = pivot.xyz.mul(stretch) as any;

    let raw: any = isLeafy ? mix(positionGeometry, vec3(0, pivot.y, 0), isWanting).mul(stretch) : positionGeometry;
    let facing: any = normalGeometry;
    if (kind === Stand.Thin) {
        const eye = length(cameraPosition.sub(stand.xyz)) as any;
        raw = (vec3 as any)(raw.x.mul(eye.div(150).add(1).min(3.2)), raw.y, raw.z.mul(eye.div(150).add(1).min(3.2)));
    } else if (!isLeafy) {
        //  A wind pump's sails turn, washing stands out from its line, and
        //  loose tin lifts and slaps before it goes.
        const sail = isSkin(skin, Skin.Sail);
        const hub = vec3(0, 10.6, 0);
        const round = seconds.mul(4.2).add(own.y.mul(9)).mul(sail) as any;
        raw = turnBy(raw.sub(hub), vec3(0, 0, 1), round).add(hub);
        facing = turnBy(facing, vec3(0, 0, 1), round);
        const cloth = isSkin(skin, Skin.Cloth);
        const hang = max(pivot.y.sub(raw.y), 0) as any;
        const billow = sin(seconds.mul(9).add(raw.x.mul(2.4)).add(raw.y.mul(3)).add(own.y.mul(20))).mul(0.2).add(0.8) as any;
        raw = raw.add(vec3(0, hang.mul(0.45), hang.mul(billow)).mul(cloth));
        const slap = max(sin(seconds.mul(21).add(seed.mul(60))), 0).mul(step(0.8, seedB)).mul(smoothstep(120, 45, far)).mul(isSkin(skin, Skin.Tin)).mul(0.14) as any;
        raw = raw.add((vec3 as any)(0, slap, 0));
        //  A sheet curls off its nails before it goes, and buckles as it flies.
        const own3 = pivotSeed as any;
        const curl = smoothstep(-0.4, 0.25, since).mul(own3.mul(0.62).add(0.3)) as any;
        const buckle = sin(seconds.mul(own3.mul(4).add(5)).add(own3.mul(40))).mul(0.26).mul(smoothstep(0, 0.3, since)).mul(smoothstep(9, 4, since)) as any;
        const bent = bendSheet(raw.sub(pivot.xyz), facing, own3, curl.add(buckle).mul(isStaying.oneMinus())) as any;
        const bends = step(0.2, fract(skin)) as any;
        raw = mix(raw, pivot.xyz.add(bent.off), bends);
        facing = mix(facing, bent.facing, bends);
        //  What will lie here waits under the floor.
        const down = smoothstep(0.75, 1.05, particleClock.sub(broke.x).div(own.w)) as any;
        raw = raw.sub((vec3 as any)(0, step(lies - 0.5, pivot.w).mul(step(pivot.w, lies + 0.5)).mul(down.oneMinus()).mul(2.5), 0));
    }

    const middle = yawed(middleOf.mul(scale)).add(stand.xyz) as any;
    //  Of what the funnel breaks, half goes up it. The rest is flung out along
    //  the wind and falls, so the pieces of one thing do not hang together.
    const windward = vec2(toFoot.y, toFoot.x.negate()).div(far).add(toFoot.div(far).mul(0.35)) as any;
    const isFlung = broke.w.mul(step(0.5, hashOf(seed.mul(41).add(0.7)))) as any;
    const taken = broke.w.sub(isFlung) as any;
    const outward = yawed(normalize(vec3(pivot.x, 0, pivot.z).add(1e-3))) as any;
    const wide = mix(float(2.6), float(6), broke.w) as any;
    const push = vec3(
        broke.y.mul(seed.mul(0.6).add(0.45)).add(outward.x.mul(wide)).add(seedB.sub(0.5).mul(5)),
        mix(float(2).add(seedB.mul(5)), float(4).add(seedB.mul(8)), broke.w),
        broke.z.mul(seed.mul(0.6).add(0.45)).add(outward.z.mul(wide)).add(seed.sub(0.5).mul(5)),
    ).add((vec3 as any)(windward.x, 0, windward.y).mul(isFlung).mul(seedB.mul(13).add(6))) as any;
    const flight = flyFrom(vec4(middle, max(pivot.y.mul(scale).sub(0.25), 0)), push, age, seed, taken, float(6.5).add(seed.mul(6)), float(0.6), float(0.6).add(seedB.mul(0.4)), !isLeafy);
    const axis = axisOf(seed);
    //  A few pieces ride the funnel. The rest fall back out of sight in it, or
    //  a barn would trail a swarm.
    //  Of a tree's bare limbs one in nine does, or the storm is full of sticks.
    const rides = mix(float(1), isLeafy ? smoothstep(3, 1.5, age) : smoothstep(3.6, 2, age), taken.mul(step(isLeafy ? 0.11 : 0.24, seedB))) as any;
    const gone = age.greaterThan(0).select(flight.kept.mul(rides), 1);
    const turn = flight.turned.mul(step(0.0001, age)) as any;
    //  One that comes at the lens is gone before it fills it.
    //  Before the funnel's foot most of a row of trees dwindles as it flies: a
    //  dozen limbs at once would be a hedge in front of the storm.
    const hedge = hidesFoot(flight.place).mul(smoothstep(0.3, 0.8, age)).mul(flight.rest.oneMinus()).mul(step(0.2, hashOf(seed.mul(23).add(own.y)))) as any;
    const clear = age.greaterThan(0.05).select(clearOfSight(flight.place, float(isLeafy ? 13 : 11)), 1).mul(hedge.mul(0.8).oneMinus()) as any;
    //  Nothing long comes to rest on its end.
    //  A limb swings round until its twigs trail down the wind, then rolls so.
    const limbway = yawed(normalize(vec3(pivot.x, 0, pivot.z).add(1e-3))) as any;
    const trail = flight.way.negate() as any;
    const flatTrail = trail.xz.div(max(length(trail.xz), 0.01)) as any;
    const swing = (flatTrail.x.mul(limbway.z).sub(flatTrail.y.mul(limbway.x)) as any).atan(flatTrail.x.mul(limbway.x).add(flatTrail.y.mul(limbway.z))).mul(smoothstep(0, 0.9, age)) as any;
    const flown = (v: any): any => (isLeafy ? turnBy(turnBy(v, vec3(0, 1, 0), swing), trail, turn.mul(0.55)) : turnBy(v, axis, turn));
    const laid = flown(yawed(raw.sub(middleOf).mul(scale))) as any;
    const flat = mix(float(1), float(isLeafy ? 0.2 : 0.42), flight.rest.mul(step(0.0001, age)));
    let place: any = flight.place.add(laid.mul((vec3 as any)(1, flat, 1)).mul(gone).mul(clear));
    if (!isLeafy) {
        //  What stands between the eye and the player's car draws in, a piece at
        //  a time: a post, a tank, the wall the eye is behind.
        const toCar = mineAt.xz.sub(cameraPosition.xz) as any;
        const long = max(length(toCar), 0.1) as any;
        const off = middle.xz.sub(cameraPosition.xz) as any;
        const along = dot(off, toCar).div(long) as any;
        const aside = length(off.sub(toCar.div(long).mul(clamp(along, 0, long)))) as any;
        const isStanding = kind === Stand.Thin ? float(1) : step(age, 0.0001).mul(step(0.5, middleOf.y)) as any;
        const hides = smoothstep(2.7, 1.7, aside).mul(step(along, long.sub(1.5))).mul(step(0, along.add(3))).mul(step(long, 40)).mul(isStanding) as any;
        place = mix(place, (vec3 as any)(middle.x, stand.y, middle.z), hides);
    }
    if (isLeafy) {
        //  Crowns lean and thrash in the wind round the funnel, and each spray
        //  shakes on its own. A torn limb keeps the lean it left with, and one
        //  that is breaking goes over as a whole first.
        const pull = clamp(float(64).div(far), 0.14, 1.35) as any;
        const isFoot = isStaying.mul(isSkin(skin, Skin.Leaf)) as any;
        const high = mix(smoothstep(0.8, 10, positionGeometry.y), max(positionGeometry.y, 0).mul(0.16), isFoot) as any;
        const gust = sin(seconds.mul(1.9).add(stand.x.mul(0.05)).add(stand.z.mul(0.04)).add(own.y.mul(6))).mul(0.24).add(sin(seconds.mul(5.3).add(own.y.mul(17))).mul(0.12)).add(1) as any;
        const going = max(particleClock.sub(broke.x), 0) as any;
        const over = smoothstep(0, 1, clamp(going, 0, pivot.w.mul(own.w)).div(own.w)).mul(isStaying.oneMinus()) as any;
        const blow = mix(broke.yz.div(max(length(broke.yz), 0.01)), windward, broke.w) as any;
        const lean = windward.mul(pull.mul(high).mul(gust).mul(2.6)).add(blow.mul(over.mul(positionGeometry.y).mul(0.62))) as any;
        const shake = sin(seconds.mul(15).add(seed.mul(40)).add(positionGeometry.x.mul(3)).add(positionGeometry.y.mul(2))).mul(pull).mul(isSkin(skin, Skin.Leaf)).mul(0.1) as any;
        const held = smoothstep(1.6, 0, age) as any;
        place = place.add(vec3(lean.x.add(shake), dot(lean, lean).mul(-0.07).add(shake.mul(0.6)), lean.y.sub(shake)).mul(held).mul(clear));
    }
    material.positionNode = place;
    const normalWorld = varying(flown(yawed(facing))) as any;
    const normalView = normalize(transformNormalToView(normalize(normalWorld))) as any;

    const seenTint = varying(tint) as any;
    const local = varying(positionGeometry) as any;
    const number = varying(own.y) as any;
    const at = uv() as any;
    const eye = normalize(positionWorld.sub(cameraPosition)) as any;
    if (isLeafy) {
        const isLeaf = step(Skin.Leaf - 0.5, seenTint.w) as any;
        const atDx = dFdx(at).toVar() as any;
        const atDy = dFdy(at).toVar() as any;
        const spray = readSprays(at) as any;
        const bark = isBare ? vec3(0.8) : Fn(() => {
            const res = vec3(0.8).toVar() as any;
            If(isLeaf.lessThan(0.5), () => {
                res.assign(readBuildScanGrad(at.div(1.3), float(Build.Bark), atDx.div(1.3), atDy.div(1.3)));
            });
            return res;
        })() as any;
        const away = length(positionWorld.sub(cameraPosition)) as any;
        const hue = mix(vec3(1.22, 0.95, 0.72), vec3(0.86, 1.02, 1.04), spray.g.mul(0.55).add(number.mul(0.45)));
        const leaf = seenTint.xyz.mul(spray.r.mul(2.6)).mul(hue);
        //  The gold sun on green leaves goes to lime: a little gray keeps them leaves.
        const calm = mix((vec3 as any)(dot(leaf, vec3(0.3, 0.5, 0.2))), leaf, 0.82) as any;
        //  A crown seen from its dark side shows leaves with the sun behind
        //  them: less of it comes through, and yellower.
        const crownward = normalize(normalWorld) as any;
        const behind = smoothstep(-0.15, 0.55, dot(crownward, eye)).mul(isLeaf) as any;
        const color = mix(seenTint.xyz.mul(bark), calm.mul(mix(vec3(1), vec3(0.72, 0.6, 0.36), behind)), isLeaf);
        material.colorNode = color;
        //  Each leaf is tilted its own way.
        const tilt = isBare ? vec3(0) : vec3(spray.b.sub(0.5), spray.g.sub(0.5).mul(0.7), spray.r.sub(0.4)).mul(isLeaf.mul(smoothstep(90, 15, away)).mul(0.9)) as any;
        material.normalNode = normalize(transformNormalToView(normalize(crownward.add(tilt))));
        //  A crown between the eye and the car, or over it, lets the picture
        //  through: leaf by leaf, and the wood by dots. So does one at the lens.
        const sightLine = mineAt.sub(cameraPosition) as any;
        const toCar = length(sightLine) as any;
        const onward = sightLine.div(toCar) as any;
        const along = clamp(dot(positionWorld.sub(cameraPosition), onward), 0, toCar.add(9)) as any;
        //  Upward counts less, so the crown above the car goes with it.
        const aside = length((positionWorld.sub(cameraPosition).sub(onward.mul(along)) as any).mul((vec3 as any)(1, 0.42, 1))) as any;
        const over = smoothstep(9.5, 5, aside).mul(smoothstep(40, 24, toCar)) as any;
        //  What lies on the ground hides nothing.
        const upright = step(age, 0.0001).max(flight.rest.oneMinus()) as any;
        const thin = max(over.mul(1.02), smoothstep(14, 7, away).mul(1.02)).mul(varying(upright)) as any;
        //  A trunk keeps its foot, but not in front of the car.
        const before = smoothstep(2.6, 1.7, aside).mul(step(along, toCar.sub(1.5))) as any;
        //  The storm has the leaves a handful at a time, each limb in its own
        //  turn: a limb leaves with most of them on and is bare seconds later.
        //  Each patch has its own luck, since far off the sheet's own is all one.
        const begun = particleClock.sub(broke.x).sub(seedB.mul(0.5)) as any;
        //  One the funnel is about to take has lost a third already, and more
        //  where its crown would hide the storm's foot.
        const bared = smoothstep(46, 26, far).mul(hidesFoot(stand.xyz).mul(0.34).add(0.3)) as any;
        const torn = smoothstep(0, 1.6, begun).mul(0.5).add(smoothstep(1.4, 3.6, begun).mul(broke.w.mul(0.3).add(0.2))) as any;
        const stripped = varying(max(torn, bared).mul(isStaying.oneMinus())) as any;
        const patch = floor(at.mul(vec2(104, 52))) as any;
        const luck = isBare ? float(0.5) : hashOf(patch.x.add(patch.y.mul(57)).add(floor((varying(seed) as any).mul(9)))).mul(0.98).add(0.01) as any;
        //  Leaves go by the clump, or a thinned crown is a cloud of dots.
        const clump = floor(at.mul(vec2(30, 15))) as any;
        const goes = hashOf(clump.x.add(clump.y.mul(31)).add(floor((varying(seed) as any).mul(9)).mul(3))).mul(0.62).add(luck.mul(0.38)) as any;
        //  Far off the sheet's smallest sizes have round, clean rims: broken up
        //  patch by patch, they stay the rims of leaves.
        const rim = spray.a.greaterThan(luck.sub(0.5).mul(smoothstep(14, 70, away)).mul(0.56).add(0.5)) as any;
        const dots = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)) as any;
        //  The low sun comes through the leaves when it stands behind them.
        const through = pow(max(dot(eye, stormUniforms.sun), 0), 4) as any;
        material.emissiveNode = calm.mul(vec3(1.9, 1.25, 0.42).mul(through).mul(isLeaf)).add(color.mul(0.07));
        material.maskNode = (isLeaf.lessThan(0.5).and(dots.greaterThan(thin.mul(max(smoothstep(1.5, 3, local.y), before)))) as any).or(isLeaf.greaterThan(0.5).and(rim).and(spray.g.greaterThanEqual(thin)).and(goes.greaterThanEqual(stripped)));
        material.maskShadowNode = isLeaf.lessThan(0.5).or(spray.a.greaterThan(0.5));
        return withAir(material, varying(smoothstep(0.3, 1.5, age).mul(flight.rest.oneMinus())));
    }
    if (isBare) {
        //  One look at its scan, its own paint and the dirt it stands in.
        const skin = seenTint.w.add(0.01) as any;
        const layer = scanBySkin.slice(1).reduce((held: any, value, index) => skin.greaterThan(index + 0.5).select(float(value), held), float(scanBySkin[0] ?? 0)) as any;
        const weather = varying(own.z) as any;
        const isBoards = isSkin(skin, Skin.Boards);
        const bareWood = vec3(0.135, 0.112, 0.09);
        const paint = weather.greaterThan(0.7).select(bareWood, weather.greaterThan(0.3).select(vec3(0.4, 0.38, 0.33), seenTint.xyz)) as any;
        const isScanned = step(0.5, skin).mul(step(skin, Skin.Bark + 0.5)).add(isSkin(skin, Skin.Timber)).add(isSkin(skin, Skin.Sail)) as any;
        const dirt = mix(vec3(0.5, 0.44, 0.38), vec3(1), varying(smoothstep(0, 1.4, positionGeometry.y))) as any;
        const color = mix(seenTint.xyz, paint, isBoards).mul(mix(vec3(1), readBuildScan(at.div(2), layer) as any, isScanned)).mul(mix(float(1), float(0.9), isScanned)).mul(dirt) as any;
        const isLit = isSkin(skin, Skin.Lit);
        material.colorNode = color.mul(isLit.oneMinus());
        material.normalNode = normalView;
        material.emissiveNode = color.mul(0.06).add(seenTint.xyz.mul(isLit).mul(1.7));
        return withAir(material);
    }
    //  A board's last hand is painted like the rest until it snaps.
    const isEnd = step(Skin.TornBoards - 0.5, seenTint.w) as any;
    const under = mix(seenTint.w, mix(float(Skin.Boards), float(Skin.Siding), step(Skin.TornSiding - 0.5, seenTint.w)), isEnd) as any;
    const painted = paintSkin(vec4(seenTint.xyz, under), at, local, number, varying(own.z));
    const snapped = varying(smoothstep(0, 0.12, particleClock.sub(broke.x).sub(min(pivot.w, 0.5).mul(own.w)))) as any;
    const atDx = dFdx(at).toVar() as any;
    const atDy = dFdy(at).toVar() as any;
    const rawWoodColor = Fn(() => {
        const res = vec3(0).toVar() as any;
        If(isEnd.mul(snapped).greaterThan(0.005), () => {
            res.assign(vec3(0.38, 0.262, 0.15).mul(readBuildScanGrad(at.mul(vec2(2.2, 0.35)), float(Build.Planks), atDx.mul(2.2), atDy.mul(0.35))));
        });
        return res;
    })();
    painted.color = mix(painted.color, rawWoodColor, isEnd.mul(snapped));
    //  Dirt splashed up from the ground.
    const grime = mix(vec3(0.5, 0.44, 0.38), vec3(1), smoothstep(0, 1.4, local.y.add(painted.detail.z.sub(0.5).mul(0.5))));
    const bumped = bumpNormal(normalView, at, painted.detail.xy.mul(painted.isScanned).mul(0.8)) as any;
    const isGlass = isSkin(painted.skin, Skin.Glass);
    const isLit = isSkin(painted.skin, Skin.Lit);
    material.colorNode = painted.color.mul(grime).mul(isLit.oneMinus());
    material.normalNode = bumped;
    material.roughnessNode = mix(float(0.93), float(0.5), painted.isTin.mul(painted.rust.oneMinus())).sub(isGlass.mul(0.6));
    //  Tin and glass hold the sky.
    const reflectWeight = isGlass.add(painted.isTin.mul(painted.rust.oneMinus()).mul(0.55)).toVar() as any;
    const sheen = pow(clamp(float(1).add(dot(eye, normalize(normalWorld))), 0, 1), 3).mul(0.5).add(0.05) as any;
    const mirrored = Fn(() => {
        const res = vec3(0).toVar() as any;
        If(reflectWeight.greaterThan(0.005), () => {
            res.assign((readReflectedSky(reflect(eye, normalize(normalWorld)), float(0.4)) as any).mul(sheen).mul(reflectWeight));
        });
        return res;
    })();
    const flicker = sin(seconds.mul(11).add(number.mul(50))).mul(0.08).add(1);
    material.emissiveNode = mirrored
        .add(seenTint.xyz.mul(isLit).mul(1.7).mul(flicker))
        .add(painted.color.mul(isSkin(painted.skin, Skin.Cloth).mul(0.25).add(varying(smoothstep(0, 0.4, age)).mul(0.1))));
    return withAir(material, varying(smoothstep(0.3, 1.5, age).mul(flight.rest.oneMinus())));
}
