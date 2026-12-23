import { forFilm } from "../film";
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";
import { texture, vec4 } from "three/tsl";
import { bendAt, Crop, creekX, creekZ, type Field, patternSpan, readSquare, vergeEnd } from "../../world/fields";
import { measureRoad, roadSpacing } from "../../world/land";

//  The farmland drawn into three sheets the ground and the grass read: how
//  far each spot lies from a border, a lane, a yard and a creek, what color
//  and height grows there, and how its rows run.

const size = 1024;

function sheet(data: Uint8Array | Uint16Array, isHalf: boolean, isNearest: boolean) {
    const made = new DataTexture(data as never, size, size, RGBAFormat, isHalf ? HalfFloatType : UnsignedByteType);
    made.colorSpace = NoColorSpace;
    made.wrapS = made.wrapT = RepeatWrapping;
    made.magFilter = isNearest ? NearestFilter : LinearFilter;
    made.minFilter = isNearest ? NearestFilter : isHalf ? LinearFilter : LinearMipmapLinearFilter;
    made.generateMipmaps = !isNearest && !isHalf;
    made.anisotropy = isHalf || isNearest ? 1 : forFilm(16, 8);
    made.needsUpdate = true;
    return made;
}

type Tint = readonly [number, number, number];
/** A crop's color, its other color, and how high it stands. */
const looks: Record<Crop, readonly [Tint, Tint, number]> = {
    [Crop.Pasture]: [[0.068, 0.076, 0.03], [0.125, 0.108, 0.046], 0.34],
    [Crop.Wheat]: [[0.27, 0.185, 0.075], [0.34, 0.245, 0.108], 0.96],
    [Crop.Rows]: [[0.033, 0.055, 0.019], [0.049, 0.075, 0.025], 0.74],
    [Crop.Plowed]: [[0.078, 0.047, 0.03], [0.108, 0.069, 0.044], 0],
    [Crop.Hay]: [[0.088, 0.102, 0.034], [0.122, 0.126, 0.045], 0.1],
    [Crop.Stubble]: [[0.215, 0.162, 0.09], [0.275, 0.212, 0.122], 0.15],
};
const wildTint: Tint = [0.15, 0.12, 0.055];

/** What a field writes all over itself: four bytes of each sheet, as one number. */
interface Look {
    tint: number;
    way: number;
}
const pack = (...bytes: [number, number, number, number]) => new Uint32Array(new Uint8Array(bytes).buffer)[0] ?? 0;
const packTint = (tint: Tint, high: number) => pack(Math.sqrt(tint[0]) * 255, Math.sqrt(tint[1]) * 255, Math.sqrt(tint[2]) * 255, high);
const wild = packTint(wildTint, 130);
function lookOf(field: Field): Look {
    const [one, other, high] = looks[field.crop];
    const mixed = (part: 0 | 1 | 2) => one[part] * (1 - field.seed) + other[part] * field.seed;
    return {
        tint: packTint([mixed(0), mixed(1), mixed(2)], high * (0.86 + field.seed * 0.28) * 200),
        way: pack(field.crop * 40, field.isAlongZ ? 255 : 0, field.seed * 255, field.round ? 255 : field.bend * 8),
    };
}

/** One way across the pattern: what a whole row or column of it shares. */
function readAcross(creek: (at: number) => number) {
    const at = new Float64Array(size);
    const inside = new Float64Array(size);
    const square = new Uint8Array(size);
    const isRoad = new Uint8Array(size);
    const bank = new Float64Array(size);
    const stretch = new Float64Array(size);
    for (let index = 0; index < size; index++) {
        const here = ((index + 0.5) / size) * patternSpan;
        const slope = (creek(here + 1) - creek(here - 1)) / 2;
        at[index] = here;
        square[index] = Math.floor(here / roadSpacing);
        inside[index] = here - (square[index] ?? 0) * roadSpacing;
        isRoad[index] = measureRoad(here) > 10 ? 0 : 1;
        bank[index] = creek(here);
        stretch[index] = Math.sqrt(1 + slope * slope);
    }
    return { at, inside, square, isRoad, bank, stretch };
}
/** The short way round the pattern, for what lies within one of it. No `%`: a
 *  million of them on fractions is what cost the most. */
const wrapped = (value: number) => {
    const at = value + patternSpan / 2;
    const up = (at >= patternSpan ? at - patternSpan : at) + patternSpan;
    return (up >= patternSpan ? up - patternSpan : up) - patternSpan / 2;
};

const near = new Uint16Array(size * size * 4);
const tints = new Uint8Array(size * size * 4);
const ways = new Uint8Array(size * size * 4);
const tintsOf = new Uint32Array(tints.buffer);
const waysOf = new Uint32Array(ways.buffer);
/** Metres from a box's border, more than 0 inside it. */
const boxOff = (dx: number, dz: number) => (dx > 0 && dz > 0 ? -Math.hypot(dx, dz) : -Math.max(dx, dz));

/** `readPlot` of fields.ts for every spot of the sheets, one row of one square
 *  at a time: spot by spot it held a phone's lobby back for seconds. A test
 *  holds the two together. */
function drawSquare(x0: number, x1: number, z0: number, z1: number, across: ReturnType<typeof readAcross>, down: ReturnType<typeof readAcross>) {
    const half = DataUtils.toHalfFloat;
    const farLane = half(60);
    const farCreek = half(200);
    const farYard = half(-60);
    const { fields, lanes, yard } = readSquare(across.square[x0] ?? 0, down.square[z0] ?? 0);
    const from = vergeEnd;
    const to = roadSpacing - vergeEnd;
    const wide = x1 - x0;
    const us = across.inside.slice(x0, x1);
    const xs = across.at.slice(x0, x1);
    const banks = across.bank.slice(x0, x1);
    const stretches = across.stretch.slice(x0, x1);
    const looks = fields.map(lookOf);
    const swings = fields.map((field) => us.map((u) => (field.bend && !field.isAlongZ ? bendAt(field.bend, u) : 0)));
    const edges = new Float64Array(wide);
    const owners = new Int8Array(wide);
    const laneOffs = new Float64Array(wide);
    for (let row = z0; row < z1; row++) {
        const z = down.at[row] ?? 0;
        const v = down.inside[row] ?? 0;
        edges.fill(-99);
        owners.fill(-1);
        laneOffs.fill(99);
        fields.forEach((field, index) => {
            const { x0: left, x1: right, z0: top, z1: foot, round, bend } = field;
            if (round) {
                const mz = v - (top + foot) / 2;
                for (let at = 0; at < wide; at++) {
                    const off = round - Math.hypot((us[at] ?? 0) - (left + right) / 2, mz);
                    if (off < 0) edges[at] = Math.min(edges[at] ?? 0, -off);
                    else {
                        edges[at] = off;
                        owners[at] = index;
                    }
                }
                return;
            }
            const lean = bend && field.isAlongZ ? bendAt(bend, v) : 0;
            const swing = swings[index] ?? us;
            for (let at = 0; at < wide; at++) {
                const u = us[at] ?? 0;
                const a = u - lean;
                const b = v - (swing[at] ?? 0);
                const dx = Math.max(left - a, a - right);
                const dz = Math.max(top - b, b - foot);
                const edge = edges[at] ?? 0;
                //  No nearer than its nearer side: seldom worth its corner's root.
                if (-Math.max(dx, dz) <= edge) continue;
                let off = boxOff(dx, dz);
                if (bend) off = Math.min(off, u - from, to - u, v - from, to - v);
                if (off > edge) {
                    edges[at] = off;
                    owners[at] = index;
                }
            }
        });
        for (const lane of lanes) {
            const dx = lane.x1 - lane.x0;
            const dz = lane.z1 - lane.z0;
            for (let at = 0; at < wide; at++) {
                const u = us[at] ?? 0;
                const share = Math.min(1, Math.max(0, ((u - lane.x0) * dx + (v - lane.z0) * dz) / (dx * dx + dz * dz)));
                const asideX = Math.abs(u - lane.x0 - dx * share);
                const asideZ = Math.abs(v - lane.z0 - dz * share);
                //  Beside the lane rather than past its end, one of them is nothing.
                laneOffs[at] = Math.min(laneOffs[at] ?? 0, asideX < 1e-9 || asideZ < 1e-9 ? Math.max(asideX, asideZ) : Math.hypot(asideX, asideZ));
            }
        }
        const alongZ = down.bank[row] ?? 0;
        const stretchZ = down.stretch[row] ?? 1;
        const isRoad = down.isRoad[row];
        for (let at = 0; at < wide; at++) {
            const u = us[at] ?? 0;
            const lane = laneOffs[at] ?? 0;
            const creek = Math.min(Math.abs(wrapped(z - (banks[at] ?? 0))) / (stretches[at] ?? 1), Math.abs(wrapped((xs[at] ?? 0) - alongZ)) / stretchZ);
            const inYard = yard ? boxOff(Math.max(yard.x0 - u, u - yard.x1), Math.max(yard.z0 - v, v - yard.z1)) : -99;
            const edge = Math.min(edges[at] ?? 0, creek - 9, lane - 2.6, -inYard - 1.5);
            const look = looks[owners[at] ?? -1];
            const spot = row * size + x0 + at;
            near[spot * 4] = half(Math.max(-60, Math.min(120, edge)));
            near[spot * 4 + 1] = lane < 60 ? half(lane) : farLane;
            near[spot * 4 + 2] = creek < 200 ? half(creek) : farCreek;
            near[spot * 4 + 3] = inYard > -60 ? half(inYard) : farYard;
            tintsOf[spot] = look && !across.isRoad[x0 + at] && !isRoad ? look.tint : wild;
            waysOf[spot] = look ? look.way : 0;
        }
    }
}
{
    const across = readAcross(creekZ);
    const down = readAcross(creekX);
    const endOf = (squares: Uint8Array, start: number) => {
        let end = start;
        while (end < size && squares[end] === squares[start]) end++;
        return end;
    };
    for (let z0 = 0; z0 < size; z0 = endOf(down.square, z0)) for (let x0 = 0; x0 < size; x0 = endOf(across.square, x0)) drawSquare(x0, endOf(across.square, x0), z0, endOf(down.square, z0), across, down);
}
const nearSheet = sheet(near, true, false);
const tintSheet = sheet(tints, false, false);
const waySheet = sheet(ways, false, true);

/** x metres inside a field's border, y to a lane, z to a creek, w inside a yard. */
export const readNear = (p: any): any => texture(nearSheet, p.div(patternSpan));
/** Explicit LOD 0 variant for non-uniform control flow. */
export const readNear0 = (p: any): any => (texture(nearSheet, p.div(patternSpan)) as any).level(0);
/** rgb what grows, w how high it stands in metres. */
export const readTint = (p: any): any => {
    const held = texture(tintSheet, p.div(patternSpan)) as any;
    return vec4(held.rgb.mul(held.rgb), held.a.mul(255 / 200));
};
/** Explicit LOD 0 variant for non-uniform control flow. */
export const readTint0 = (p: any): any => {
    const held = (texture(tintSheet, p.div(patternSpan)) as any).level(0) as any;
    return vec4(held.rgb.mul(held.rgb), held.a.mul(255 / 200));
};
/** Explicit gradient variant preserving mip/aniso filtering inside non-uniform control flow. */
export const readTintGrad = (p: any, dx: any, dy: any): any => {
    const held = (texture(tintSheet, p.div(patternSpan)) as any).grad(dx, dy) as any;
    return vec4(held.rgb.mul(held.rgb), held.a.mul(255 / 200));
};
/** x the crop, y 1 where rows run along z, z the field's own number, w its
 *  bend in metres, over 30 for a circle. */
export const readWay = (p: any): any => {
    const held = texture(waySheet, p.div(patternSpan)) as any;
    return vec4(held.x.mul(255 / 40).add(0.1).floor(), held.y, held.z, held.w.mul(255 / 8));
};
/** Explicit LOD 0 variant for non-uniform control flow. */
export const readWay0 = (p: any): any => {
    const held = (texture(waySheet, p.div(patternSpan)) as any).level(0) as any;
    return vec4(held.x.mul(255 / 40).add(0.1).floor(), held.y, held.z, held.w.mul(255 / 8));
};
/** Whether any of `crop` grows in the square of `half` metres round x, z. */
export function holdsCrop(x: number, z: number, half: number, crop: Crop) {
    const steps = 6;
    for (let row = 0; row <= steps; row++)
        for (let column = 0; column <= steps; column++) {
            const u = Math.floor(((x - half + (column / steps) * half * 2) / patternSpan) * size);
            const v = Math.floor(((z - half + (row / steps) * half * 2) / patternSpan) * size);
            const at = ((((v % size) + size) % size) * size + (((u % size) + size) % size)) * 4;
            if (ways[at] === crop * 40 && !isBorder(at)) return true;
        }
    return false;
}
/** Outside every field, by the half float's sign. */
const isBorder = (at: number) => ((near[at] ?? 0) & 0x8000) !== 0;
/** The sheets as drawn, for a look at them. */
export const fieldSheets = { size, near, tints, ways };
