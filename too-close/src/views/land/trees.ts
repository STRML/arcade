import { Vector3 } from "three";
import { Tree } from "../../world/props";
import { Builder, Skin, stays, type Tint } from "./pieces";
import { Spray, sprayAt, spraySize } from "./sprays";

//  Trees grown from a trunk that forks, with rounds of leaves on the last
//  twigs, and conifers built up of boughs. A limb is a piece: the storm
//  strips the outer ones first, then snaps the trunk, and the stump stays.

/** The shapes trees are grown to: a species may have more than one. */
export enum Shape {
    Cottonwood = 0,
    Oak = 1,
    Elm = 2,
    Cedar = 3,
    Spruce = 4,
    Willow = 5,
    Dead = 6,
}

/** What a tree of the layout is grown as. A windbreak was planted at once, so
 *  neighbors are mostly of one kind. */
export function shapeOf(look: Tree, x: number, z: number, seed: number): Shape {
    const row = Math.sin(Math.floor(x / 130) * 12.9 + Math.floor(z / 130) * 78.2) * 43758.5;
    const isOther = row - Math.floor(row) < 0.45 ? seed < 0.86 : seed < 0.12;
    if (look === Tree.Cedar) return isOther ? Shape.Spruce : Shape.Cedar;
    if (look === Tree.Oak) return isOther ? Shape.Elm : Shape.Oak;
    return look === Tree.Cottonwood ? Shape.Cottonwood : look === Tree.Willow ? Shape.Willow : Shape.Dead;
}
interface Habit {
    spray: Spray;
    leaf: Tint;
    bark: Tint;
    /** Metres to the first fork, the trunk's radius, and how far limbs reach. */
    bole: number;
    girth: number;
    limbs: number;
    reach: number;
    /** How much limbs climb, 0 level to 1 straight up. */
    climb: number;
    top: number;
    /** Where up the crown limbs are longest, 0 its foot to 1 its top. */
    broad: number;
    /** Metres across half a round of leaves, and its cards. */
    round: number;
    cards: number;
    droop: number;
}

const habits: Record<Shape, Habit> = {
    [Shape.Cottonwood]: { spray: Spray.Broad, leaf: [0.082, 0.088, 0.031], bark: [0.11, 0.095, 0.075], bole: 3.3, girth: 0.34, limbs: 13, reach: 3.8, climb: 0.74, top: 14.4, broad: 0.38, round: 1.25, cards: 10, droop: 0 },
    [Shape.Oak]: { spray: Spray.Dense, leaf: [0.052, 0.062, 0.025], bark: [0.075, 0.06, 0.047], bole: 2, girth: 0.42, limbs: 13, reach: 4.7, climb: 0.34, top: 9.2, broad: 0.3, round: 1.35, cards: 10, droop: 0 },
    [Shape.Elm]: { spray: Spray.Broad, leaf: [0.066, 0.075, 0.026], bark: [0.085, 0.072, 0.06], bole: 2.7, girth: 0.3, limbs: 11, reach: 4.7, climb: 1.05, top: 10.4, broad: 0.72, round: 1.25, cards: 10, droop: 0.12 },
    [Shape.Cedar]: { spray: Spray.Plume, leaf: [0.028, 0.043, 0.028], bark: [0.084, 0.05, 0.028], bole: 0.3, girth: 0.17, limbs: 0, reach: 1.75, climb: 0, top: 7.4, broad: 0, round: 0, cards: 0, droop: 0 },
    [Shape.Spruce]: { spray: Spray.Bough, leaf: [0.024, 0.044, 0.035], bark: [0.078, 0.048, 0.026], bole: 0.5, girth: 0.19, limbs: 0, reach: 2.2, climb: 0, top: 8.7, broad: 0, round: 0, cards: 0, droop: 0 },
    [Shape.Willow]: { spray: Spray.Willow, leaf: [0.086, 0.096, 0.038], bark: [0.085, 0.07, 0.05], bole: 0.8, girth: 0.19, limbs: 9, reach: 2.7, climb: 0.72, top: 5.4, broad: 0.4, round: 1.0, cards: 8, droop: 0.42 },
    [Shape.Dead]: { spray: Spray.Dense, leaf: [0.075, 0.08, 0.085], bark: [0.13, 0.118, 0.102], bole: 2.6, girth: 0.33, limbs: 8, reach: 3.4, climb: 0.62, top: 9.4, broad: 0.35, round: 0, cards: 0, droop: 0 },
};

type Spot = readonly [number, number, number];
const golden = 2.39996;

/** Grows one tree. A far one has few, large sprays and hardly any limbs. */
export function growTree(kind: Shape, isFar: boolean) {
    const habit = habits[kind];
    const made = new Builder(101 + kind * 37);
    //  Leaves have their own luck, so a tree's limbs stand the same near and far.
    const luck = new Builder(509 + kind * 53);
    const { leaf, bark, girth, bole, top } = habit;
    const crown = new Vector3(0, (habit.bole + habit.top) * 0.5, 0);
    const p = new Vector3();
    const q = new Vector3();
    const n = new Vector3();
    const face = new Vector3();
    const shade = (tint: Tint, by: number): Tint => [tint[0] * by, tint[1] * by, tint[2] * by];

    /** A card of leaves in the round at `about`, facing mostly out of it, its
     *  corners lit as that round is and as the whole crown is. */
    const card = (about: Spot, spread: number, half: number, spray: Spray, deep: number, tint = leaf) => {
        face.set(luck.any(1), luck.any(1) + 0.15, luck.any(1)).normalize();
        const x = about[0] + face.x * spread;
        const y = about[1] + face.y * spread * 0.85;
        const z = about[2] + face.z * spread;
        //  Not flat to the round, or it reads as a ball of tiles.
        face.set(face.x + luck.any(0.8), face.y + luck.any(0.8), face.z + luck.any(0.8)).normalize();
        const isHung = spray === Spray.Willow;
        if (isHung) face.setY(face.y * 0.25).normalize();
        p.set(0, 1, 0).cross(face);
        if (p.lengthSq() < 0.01) p.set(1, 0, 0);
        p.normalize();
        q.crossVectors(face, p);
        const roll = isHung ? luck.any(0.2) : luck.random() * 6.28;
        const c = Math.cos(roll);
        const s = Math.sin(roll);
        //  Dark inside the crown, inside its round, and under it.
        const out = Math.min(1, Math.hypot(x, (y - crown.y) * 0.8, z) / habit.reach);
        const under = 0.62 + 0.38 * Math.min(1, Math.max(0, (y - about[1]) / Math.max(0.1, spread) + 0.7));
        const by = deep * (0.36 + 0.64 * out * out) * under * (0.68 + 0.4 * Math.min(1, Math.max(0, (y - bole) / (top - bole)))) * (0.86 + luck.random() * 0.28);
        const own = shade(tint, by);
        const [u0, v0] = sprayAt(spray);
        const corner = (i: number, j: number) => {
            const a = i * c - j * s;
            const b = i * s + j * c;
            const cx = x + (p.x * a + q.x * b) * half;
            const cy = y + (p.y * a + q.y * b) * half;
            const cz = z + (p.z * a + q.z * b) * half;
            n.set(cx - crown.x, (cy - crown.y) * 0.9 + 0.9, cz - crown.z).normalize();
            face.set(cx - about[0], cy - about[1] + 0.25, cz - about[2]).normalize();
            n.multiplyScalar(0.85).addScaledVector(face, 0.4).normalize();
            made.corner(cx, cy, cz, n.x, n.y, n.z, u0 + (i * 0.5 + 0.5) * spraySize[0], v0 + (0.5 - j * 0.5) * spraySize[1], own, Skin.Leaf);
        };
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) corner(i, j);
    };

    /** A bough rooted at `from`, running `long` along `way` and bending by
     *  `bend` up as it goes, `half` wide each side and rolled about itself. */
    const bough = (from: Spot, way: Spot, long: number, half: number, bend: number, roll: number, spray: Spray, tint: Tint, root: number, tip: number, lift = 0.45) => {
        const steps = isFar || spray === Spray.Weeds ? 1 : 2;
        const [u0, v0] = sprayAt(spray);
        const along = new Vector3(...way).normalize();
        p.set(-along.z, 0, along.x);
        if (p.lengthSq() < 0.01) p.set(1, 0, 0);
        p.normalize();
        q.crossVectors(p, along);
        p.multiplyScalar(Math.cos(roll)).addScaledVector(q, Math.sin(roll));
        const at = (i: number, step: number) => {
            const t = step / steps;
            const cx = from[0] + along.x * long * t + p.x * i * half;
            const cy = from[1] + along.y * long * t + bend * t * t * long + p.y * i * half;
            const cz = from[2] + along.z * long * t + p.z * i * half;
            n.set(cx, 0, cz);
            if (n.lengthSq() < 1e-4) n.set(along.x, 0, along.z);
            n.normalize().multiplyScalar(0.9).addScaledVector(along, 0.25).addScaledVector(p, i * 0.35);
            n.y += lift;
            n.normalize();
            const by = root + (tip - root) * t;
            made.corner(cx, cy, cz, n.x, n.y, n.z, u0 + (i * 0.49 + 0.5) * spraySize[0], v0 + (1 - t * 0.995) * spraySize[1], shade(tint, by), Skin.Leaf);
        };
        for (let step = 0; step < steps; step++) for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]] as const) at(i, step + j);
    };

    //  The stump it leaves, torn at the top.
    made.piece(0, 0, 0, stays);
    const sides = isFar ? 4 : 7;
    made.rod([0, -0.4, 0], [0, 0.75, 0], girth * 1.5, girth * 1.06, sides, bark, Skin.Bark);
    //  Splinters inside the trunk, seen once it has snapped.
    if (!isFar)
        for (let each = 0; each < 7; each++) {
            const a = each * 0.9;
            const r = girth * (0.25 + (each % 3) * 0.24);
            made.rod([Math.cos(a) * r, 0.5, Math.sin(a) * r], [Math.cos(a) * r * 0.8, 0.95 + luck.random() * 0.85, Math.sin(a) * r * 0.8], girth * 0.26, 0.01, 4, [0.24, 0.17, 0.1], Skin.Timber);
        }
    //  Nobody mows at the foot of a tree: long grass, dock and thistle.
    const isConifer = kind === Shape.Cedar || kind === Shape.Spruce;
    const skirt = isConifer ? habit.reach * 0.86 : 0.5;
    for (let each = 0; each < (isFar ? 3 : isConifer ? 16 : 14); each++) {
        const angle = each * golden + luck.any(0.4);
        const out = skirt + luck.random() * (isConifer ? 0.7 : 1.15);
        const tall = (isFar ? 1.05 : 0.55) + luck.random() * 0.75 * (1.35 - (out - skirt) * 0.6);
        const tint: Tint = each % 4 === 1 ? [0.075, 0.086, 0.034] : each % 4 === 3 ? [0.112, 0.106, 0.048] : [0.155, 0.128, 0.066];
        bough([Math.cos(angle) * out, -0.12, Math.sin(angle) * out], [Math.cos(angle) * 0.3 + luck.any(0.28), 1, Math.sin(angle) * 0.3 + luck.any(0.28)], tall, tall * (isFar ? 0.9 : 0.8), 0, luck.random() * 3.14, Spray.Weeds, tint, 0.5, 1.15, 1.6);
    }

    if (isConifer) {
        const isCedar = kind === Shape.Cedar;
        const { reach } = habit;
        made.piece(0, 2.6, 0, 0.8);
        made.rod([0, 0.7, 0], [0, top * 0.93, 0], girth, 0.02, isFar ? 3 : 5, bark, Skin.Bark);
        /** Metres the crown reaches at a share of its height, one side fuller
         *  than another. */
        const reachAt = (share: number, angle: number) => {
            const lump = 1 + Math.sin(angle * 2 + share * 5) * 0.13 + Math.sin(angle * 5 - share * 14) * 0.1;
            return isCedar ? reach * Math.min(1, 0.72 + share * 2.4) * (1 - share) ** 0.62 * lump : reach * (1 - share) ** 0.88 * (0.92 + lump * 0.08);
        };
        //  Its dark inside, so the sky does not show through the middle.
        for (let each = 0; each < (isFar ? 3 : 9); each++) {
            const share = (each + 0.6) / (isFar ? 3.6 : 9.6);
            const half = reachAt(share, 0) * (isFar ? 0.8 : 0.62) + 0.12;
            const y = 0.35 + share * (top - 0.9);
            bough([0, y - half, 0], [0.001, 1, 0], half * 2.1, half, 0, each * 1.1, Spray.Clump, leaf, 0.24, 0.3, 0.6);
        }
        if (isCedar) {
            const count = isFar ? 44 : 270;
            for (let each = 0; each < count; each++) {
                //  More of them low down, where it is wide.
                const share = 1 - Math.sqrt(1 - (each + 0.5) / count) * 0.99;
                const angle = each * golden + luck.any(0.35);
                //  Each side of it comes away as one bough, all before the trunk.
                const side = Math.floor((((angle % 6.283) + 6.283) % 6.283) / 1.571);
                const level = Math.floor(share * 3);
                made.piece(Math.cos(side * 1.571 + 0.78) * reach * 0.4, 1 + level * 2, Math.sin(side * 1.571 + 0.78) * reach * 0.4, 0.02 + ((side * 3 + level) % 6) * 0.045);
                const r = reachAt(share, angle);
                const rise = 0.5 + share * 1.5 + luck.any(0.4);
                const y = 0.12 + share * (top - 1.1);
                const from: Spot = [Math.cos(angle) * r * 0.42, y - 0.1, Math.sin(angle) * r * 0.42];
                const long = (r * 0.62 + 0.42) * (0.78 + luck.random() * 0.46) * (isFar ? 1.25 : 1);
                const lit = 0.72 + luck.random() * 0.5;
                bough(from, [Math.cos(angle), rise, Math.sin(angle)], long, long * (isFar ? 0.6 : 0.42), 0.16, luck.random() * 3.14, isFar && each % 3 ? Spray.Clump : Spray.Plume, leaf, 0.2 * lit, lit * (0.95 + share * 0.3));
            }
            //  Its tips.
            for (let each = 0; each < (isFar ? 1 : 4); each++) bough([luck.any(0.12), top - 1.5 + luck.any(0.25), luck.any(0.12)], [luck.any(0.16), 1, luck.any(0.16)], 1.35, isFar ? 0.5 : 0.36, 0, each * 0.8, Spray.Plume, leaf, 0.6, 1.1);
        } else {
            //  Whorls a year's growth apart: shelves of boughs, dark between.
            const tiers = isFar ? 8 : 15;
            for (let tier = 0; tier < tiers; tier++) {
                const share = tier / (tiers - 0.4);
                const count = Math.max(3, Math.round((isFar ? 5 : 13) * (1 - share * 0.6)));
                for (let each = 0; each < count; each++) {
                    const angle = (each / count) * 6.283 + tier * golden + luck.any(0.22);
                    const side = Math.floor((((angle % 6.283) + 6.283) % 6.283) / 1.571);
                    const level = Math.floor(share * 3);
                    made.piece(Math.cos(side * 1.571 + 0.78) * reach * 0.4, 1 + level * 2.6, Math.sin(side * 1.571 + 0.78) * reach * 0.4, 0.02 + ((side * 3 + level) % 6) * 0.045);
                    const long = (reachAt(share, angle) + 0.3) * (0.66 + luck.random() * 0.5);
                    const y = 0.5 + share * (top - 1.35) + luck.any(0.1);
                    //  Low boughs hang and turn up at their ends, high ones climb.
                    const rise = -0.36 + share * 0.92 + luck.any(0.09);
                    const lit = 0.74 + luck.random() * 0.46;
                    for (const roll of isFar ? [0.5] : [0.35, -0.75]) bough([0, y, 0], [Math.cos(angle), rise, Math.sin(angle)], long * (roll > 0 ? 1 : 0.86), long * (isFar ? 0.56 : 0.4) + 0.08, 0.2, roll + luck.any(0.5), Spray.Bough, leaf, 0.07 * lit, 1.3 * lit);
                }
            }
            for (let each = 0; each < (isFar ? 1 : 3); each++) bough([0, top - 1.45, 0], [luck.any(0.06), 1, luck.any(0.06)], 1.5, 0.34, 0, each * 1.05, Spray.Bough, leaf, 0.6, 1.1);
        }
        return made.finish();
    }

    //  The trunk goes on up through the crown, leaning as it goes.
    const spine = (y: number): Spot => [Math.sin(y * 0.33) * 0.32 * (y / top) * 2, y, Math.sin(y * 0.27 + 1.4) * 0.3 * (y / top) * 2];
    made.piece(0, bole + 1, 0, 0.9);
    const stages = isFar ? 2 : 5;
    const last = top * 0.86;
    for (let stage = 0; stage < stages; stage++) {
        const a = 0.7 + ((last - 0.7) * stage) / stages;
        const b = 0.7 + ((last - 0.7) * (stage + 1)) / stages;
        const thick = (y: number) => girth * (1.05 - (y / top) * 0.98);
        made.rod(spine(a), spine(b), thick(a), thick(b), sides, bark, Skin.Bark);
    }
    const round = (about: Spot, size: number) => {
        const deep = 0.9 + luck.random() * 0.22;
        if (isFar) for (let each = 0; each < 2; each++) card(about, size * 0.5, size * 1.42, Spray.Crown, deep);
        else for (let each = 0; each < habit.cards; each++) card(about, size * (0.25 + luck.random() * 0.95), size * (0.58 + luck.random() * 0.34), habit.spray, deep);
    };
    /** Bare twigs, forking as they thin. */
    const bare = (from: Spot, way: Spot, long: number, thick: number, depth: number) => {
        for (let each = 0; each < 3; each++) {
            p.set(way[0], way[1], way[2]).normalize();
            const to: Spot = [from[0] + (p.x + luck.any(0.62)) * long, from[1] + (p.y + luck.any(0.5) + 0.12) * long, from[2] + (p.z + luck.any(0.62)) * long];
            const share = 0.55 + luck.random() * 0.45;
            const end: Spot = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share];
            made.rod(from, end, Math.max(0.011, thick), 0.006, 3, bark, Skin.Bark);
            if (depth > 1) bare(end, [end[0] - from[0], end[1] - from[1], end[2] - from[2]], long * 0.62, thick * 0.5, depth - 1);
        }
    };
    /** Each limb's middle, and its turn to leave. */
    const held: (readonly [number, number, number, number])[] = [];
    const { limbs } = habit;
    for (let limb = 0; limb < limbs; limb++) {
        const share = limb / limbs;
        const y = bole + (last - bole) * share * (kind === Shape.Elm ? 0.62 : 1);
        const angle = limb * golden + made.any(0.4);
        const [sx, , sz] = spine(y);
        const long = habit.reach * (kind === Shape.Oak ? 0.84 : 1) * (0.5 + 0.62 * Math.max(0, Math.cos((share - habit.broad) * 1.75))) * (0.88 + made.any(0.18));
        const rise = habit.climb * (0.7 + share * 0.7);
        const point = (t: number): Spot => [sx + Math.cos(angle + t * 0.25) * long * t, y + long * t * rise + t * t * long * (0.16 - habit.droop), sz + Math.sin(angle + t * 0.25) * long * t];
        const middle = point(0.6);
        const order = 0.28 + 0.5 * made.random();
        held.push([...middle, order]);
        made.piece(middle[0], middle[1], middle[2], order);
        const thick = girth * 0.46 * (1 - share * 0.5);
        if (!isFar || limb % 2 === 0) {
            made.rod([sx, y, sz], point(0.5), thick, thick * 0.6, isFar ? 3 : 5, bark, Skin.Bark);
            made.rod(point(0.5), point(1), thick * 0.6, 0.02, isFar ? 3 : 4, bark, Skin.Bark);
        }
        if (kind !== Shape.Dead) round(point(0.97), habit.round * (0.86 + made.random() * 0.3));
        for (let fork = 0; fork < 4; fork++) {
            const t = 0.36 + fork * 0.19;
            const from = point(t);
            const way = angle + (fork % 2 ? 1 : -1) * (0.75 + made.random() * 0.5);
            const out = long * 0.4 * (1.15 - t * 0.4);
            const to: Spot = [from[0] + Math.cos(way) * out, from[1] + out * (0.35 + made.random() * 0.45 - habit.droop), from[2] + Math.sin(way) * out];
            if (!isFar) made.rod(from, to, thick * 0.32, 0.012, 3, bark, Skin.Bark);
            if (kind === Shape.Dead) {
                bare(to, [to[0] - from[0], to[1] - from[1], to[2] - from[2]], 1.15, thick * 0.17, isFar ? 1 : 2);
                continue;
            }
            const size = habit.round * (0.78 + made.random() * 0.42);
            if (!isFar && fork % 2) round(to, size);
        }
    }
    if (kind !== Shape.Dead) {
        //  The rest of the crown, filled out to its own outline.
        const fill = kind === Shape.Willow ? 9 : kind === Shape.Oak ? 23 : 19;
        const middle = kind === Shape.Elm ? 0.62 : 0.54;
        for (let each = 0; each < fill; each++) {
            const up = 1 - ((each + 0.5) / fill) * 1.72;
            const flat = Math.sqrt(Math.max(0, 1 - up * up));
            const angle = each * golden + 0.6;
            //  An elm opens upward, the others are fullest below their middle.
            const wide = habit.reach * (kind === Shape.Oak ? 0.86 : 0.76) * (kind === Shape.Elm ? 0.86 + up * 0.32 : 1 - up * 0.14) * (0.84 + made.random() * 0.3);
            const y = bole + (top - bole) * (middle + up * 0.42);
            const [sx, , sz] = spine(y);
            const at: Spot = [sx + Math.cos(angle) * flat * wide, y + made.any(0.3), sz + Math.sin(angle) * flat * wide];
            //  It leaves on the limb nearest it, so no leaves fly by themselves.
            const [near] = [...held].sort((a, b) => Math.hypot(a[0] - at[0], a[1] - at[1], a[2] - at[2]) - Math.hypot(b[0] - at[0], b[1] - at[1], b[2] - at[2]));
            if (near) made.piece(...near);
            round(at, habit.round * (0.86 + made.random() * 0.36));
        }
        made.piece(0, last, 0, 0.24);
        for (let each = 0; each < 3; each++) round([spine(last)[0] + made.any(0.9), last + made.any(0.7) + 0.2, spine(last)[2] + made.any(0.9)], habit.round);
    } else bare(spine(last), [0.1, 1, 0.1], 1.4, girth * 0.12, isFar ? 1 : 2);
    return made.finish();
}
