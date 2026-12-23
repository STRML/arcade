import { BufferGeometry, Float32BufferAttribute } from "three/webgpu";
import { weld } from "./pieces";

//  The shapes of what grows: metres sideways, and up as a share of the
//  plant's own height, so one shape serves every height.

type Spot = readonly [number, number, number];
interface Point {
    at: Spot;
    /** Which way it faces. */
    facing: Spot;
    /** Across a card or a leaf 0 to 1, and which part it is. */
    across: number;
    part: number;
}

function build(points: Point[]) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points.flatMap(({ at }) => at), 3));
    geometry.setAttribute("facing", new Float32BufferAttribute(points.flatMap(({ facing }) => facing), 3));
    geometry.setAttribute("side", new Float32BufferAttribute(points.flatMap(({ across, part }) => [across, part]), 2));
    return weld(geometry);
}

/** Cards of drawn blades through one another, each bowed outward at its top. */
export function makeCards(cards: number, wide: number, steps: readonly number[]) {
    const points: Point[] = [];
    for (let card = 0; card < cards; card++) {
        const angle = (card / cards) * Math.PI + 0.2 * card;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const aside = cards > 2 ? (card - 1) * 0.16 : 0;
        const point = (across: number, up: number) => {
            const out = aside + up * up * 0.1 * (card % 2 ? 1 : -1);
            const along = (across - 0.5) * wide;
            points.push({ at: [c * along - s * out, up, s * along + c * out], facing: [-s, 0, c], across, part: card });
        };
        for (let step = 0; step < steps.length - 1; step++) {
            const a = steps[step] ?? 0;
            const b = steps[step + 1] ?? 1;
            point(0, a);
            point(1, a);
            point(1, b);
            point(0, a);
            point(1, b);
            point(0, b);
        }
    }
    return build(points);
}

/** A young corn plant: a stalk, and leaves that leave it by turns, rise, bow
 *  over and hang, each tapering to a point. */
export function makeCorn(leaves: number) {
    const points: Point[] = [];
    //  A plain metre tall as built, so a slope here is a slope in the field.
    const ts = [0, 0.16, 0.36, 0.58, 0.8, 1];
    for (let leaf = 0; leaf < leaves; leaf++) {
        const share = leaf / (leaves - 1);
        const angle = (leaf % 2) * Math.PI + Math.sin(leaf * 5.3) * 0.7;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const from = 0.08 + share * 0.46;
        const long = 0.32 + 0.26 * Math.sin(Math.PI * (0.22 + share * 0.62));
        const rise = 0.62 + share * 0.62;
        const fall = 0.98 - share * 0.24 + Math.sin(leaf * 3.1) * 0.1;
        const broad = 0.027 + 0.012 * Math.sin(Math.PI * share);
        const twist = Math.sin(leaf * 2.7) * 0.5;
        const spine = (t: number): Spot => {
            const out = 0.012 + long * t * (1 - 0.12 * t);
            const turn = angle + twist * t * t * 0.7;
            return [Math.cos(turn) * out, from + long * (rise * t * 1.5 - fall * t * t * 1.25), Math.sin(turn) * out];
        };
        const rim = (t: number, side: number): Point => {
            const [x, y, z] = spine(t);
            const [ax, ay, az] = spine(Math.max(0, t - 0.04));
            const [bx, by, bz] = spine(Math.min(1, t + 0.04));
            const run = Math.hypot(bx - ax, bz - az);
            const climb = by - ay;
            const span = Math.hypot(run, climb) || 1;
            //  Up from the leaf's own face, never along it.
            const facing: Spot = [(-c * climb) / span, run / span, (-s * climb) / span];
            const w = broad * Math.min(1, 0.55 + t * 2) * (1 - Math.max(0, (t - 0.3) / 0.7) ** 1.7);
            const roll = twist * t * 0.6;
            return { at: [x - s * w * side, y + w * side * roll, z + c * w * side], facing, across: side * 0.5 + 0.5, part: leaf / leaves };
        };
        for (let step = 0; step < ts.length - 1; step++) {
            const a = ts[step] ?? 0;
            const b = ts[step + 1] ?? 1;
            points.push(rim(a, -1), rim(a, 1), rim(b, 1));
            if (b < 1) points.push(rim(a, -1), rim(b, 1), rim(b, -1));
        }
    }
    for (const angle of [0.5, 2.1]) {
        const c = Math.cos(angle) * 0.013;
        const s = Math.sin(angle) * 0.013;
        const facing: Spot = [-s * 70, 0.3, c * 70];
        const at = (side: number, up: number): Point => ({ at: [c * side * (1 - up * 0.7), up * 0.62, s * side * (1 - up * 0.7)], facing, across: side * 0.5 + 0.5, part: 0.1 });
        points.push(at(-1, 0), at(1, 0), at(1, 1), at(-1, 0), at(1, 1), at(-1, 1));
    }
    return build(points);
}

/** A wild flower: stems with a flat head of petals. `part` 1 marks petals, 2
 *  the heart. */
export function makeFlower(stems: number) {
    const points: Point[] = [];
    for (let stem = 0; stem < stems; stem++) {
        const angle = stem * 2.2;
        const bx = Math.cos(angle) * 0.07 * stem;
        const bz = Math.sin(angle) * 0.07 * stem;
        const tall = 0.95 - stem * 0.13;
        const add = (up: number, sx: number, sz: number, part: number, high = up * tall) =>
            points.push({ at: [bx + sx + Math.cos(angle) * 0.18 * up * up, high, bz + sz + Math.sin(angle) * 0.18 * up * up], facing: [0, 1, 0], across: 0, part });
        add(0, -0.004, 0, 0);
        add(0, 0.004, 0, 0);
        add(1, 0, 0, 0);
        for (const [side, up] of [[1, 0.35], [-1, 0.52]] as const) {
            add(up, 0, 0, 0);
            add(up + 0.12, side * 0.07, 0.02, 0);
            add(up + 0.05, side * 0.04, -0.015, 0);
        }
        const petals = 7;
        for (let petal = 0; petal < petals; petal++) {
            const a = (petal / petals) * Math.PI * 2;
            const b = a + ((Math.PI * 2) / petals) * 0.82;
            const r = 0.024;
            add(1, 0, 0, 1);
            add(1, Math.cos(a) * r, Math.sin(a) * r, 1, tall + 0.018);
            add(1, Math.cos(b) * r, Math.sin(b) * r, 1, tall + 0.018);
        }
        for (let turn = 0; turn < 3; turn++) {
            const a = (turn / 3) * Math.PI * 2;
            const b = a + (Math.PI * 2) / 3;
            add(1, 0, 0, 2, tall + 0.022);
            add(1, Math.cos(a) * 0.009, Math.sin(a) * 0.009, 2, tall + 0.012);
            add(1, Math.cos(b) * 0.009, Math.sin(b) * 0.009, 2, tall + 0.012);
        }
    }
    return build(points);
}
