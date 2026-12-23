import { roadSpacing } from "./land";

//  Who farms what: each square between the roads split into fields, strips,
//  watered circles and farmyards, with two creeks across them. Plain
//  arithmetic, the same on every page. The pattern repeats past the land a
//  car can reach.

export enum Crop {
    Pasture = 0,
    Wheat = 1,
    /** Green rows with soil between. */
    Rows = 2,
    Plowed = 3,
    /** Cut hay in windrows. */
    Hay = 4,
    Stubble = 5,
}

/** Squares before the pattern repeats, and its metres. */
export const patternSquares = 7;
export const patternSpan = patternSquares * roadSpacing;
/** Metres from a road's middle to the fields: the verge and the fence. */
export const vergeEnd = 12.6;

export interface Field {
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    crop: Crop;
    /** Whether its rows run along z. */
    isAlongZ: boolean;
    /** Metres the rows swing sideways, as on a contoured slope. */
    bend: number;
    /** A watered circle's radius, or 0. */
    round: number;
    seed: number;
}
export interface Yard {
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    /** Whether its drive leaves for the road along x. */
    isAlongX: boolean;
    seed: number;
}
export interface Lane {
    x0: number;
    z0: number;
    x1: number;
    z1: number;
}
export interface Square {
    fields: Field[];
    yard?: Yard;
    lanes: Lane[];
}

const mod = (value: number, by: number) => ((value % by) + by) % by;

function makeRandom(seed: number) {
    let state = (seed * 48271 + 11) % 2147483647;
    const next = () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
    };
    next();
    next();
    return next;
}

const turn = (Math.PI * 2) / patternSpan;
/** The two creeks: one runs along x, one along z. */
export const creekZ = (x: number) => 118 + 46 * Math.sin(x * turn * 2 + 0.6) + 21 * Math.sin(x * turn * 5 + 2.1) + 8 * Math.sin(x * turn * 13);
export const creekX = (z: number) => -372 + 52 * Math.sin(z * turn * 2 + 3.9) + 19 * Math.sin(z * turn * 7 + 1) + 7 * Math.sin(z * turn * 15 + 2);

const wrapped = (value: number) => mod(value + patternSpan / 2, patternSpan) - patternSpan / 2;
/** A creek's middle at `at`, and how much its slant there stretches a
 *  straight measure across it. Whoever draws the land asks for the same few
 *  thousand over and over. */
function keepBank(creek: (at: number) => number) {
    const known = new Map<number, readonly [number, number]>();
    return (at: number) => {
        let bank = known.get(at);
        if (!bank) {
            const slope = (creek(at + 1) - creek(at - 1)) / 2;
            bank = [creek(at), Math.sqrt(1 + slope * slope)];
            if (known.size > 4096) known.clear();
            known.set(at, bank);
        }
        return bank;
    };
}
const bankZ = keepBank(creekZ);
const bankX = keepBank(creekX);
/** Metres to the nearest creek's middle. */
export function measureCreek(x: number, z: number) {
    const [alongX, stretchX] = bankZ(x);
    const [alongZ, stretchZ] = bankX(z);
    return Math.min(Math.abs(wrapped(z - alongX)) / stretchX, Math.abs(wrapped(x - alongZ)) / stretchZ);
}

const from = vergeEnd;
const to = roadSpacing - vergeEnd;

function makeSquare(column: number, row: number): Square {
    const random = makeRandom(column * 131 + row * 17 + 5);
    const fields: Field[] = [];
    const lanes: Lane[] = [];
    //  No crop beside its own kind, so a border always shows.
    let last = Math.floor(random() * 6) as Crop;
    const pick = (): Crop => {
        const roll = random();
        let crop: Crop;
        if (roll < 0.26) crop = Crop.Wheat;
        else if (roll < 0.47) crop = Crop.Rows;
        else if (roll < 0.63) crop = Crop.Plowed;
        else if (roll < 0.79) crop = Crop.Hay;
        else if (roll < 0.9) crop = Crop.Pasture;
        else crop = Crop.Stubble;
        if (crop === last) crop = ((crop + 1 + Math.floor(random() * 4)) % 6) as Crop;
        last = crop;
        return crop;
    };
    const add = (x0: number, z0: number, x1: number, z1: number, crop: Crop, isAlongZ: boolean, bend = 0, round = 0) =>
        fields.push({ x0, z0, x1, z1, crop, isAlongZ, bend, round, seed: random() });
    const gap = 1.7;
    const isAlongZ = random() < 0.5;
    const shape = random();
    if (shape < 0.27) {
        //  Strips side by side, some of them bent round the slope.
        const count = 5 + Math.floor(random() * 4);
        const wide = (to - from) / count;
        const bend = random() < 0.65 ? 5 + random() * 9 : 0;
        const pair = [pick(), pick(), pick()] as const;
        for (let strip = 0; strip < count; strip++) {
            const a = from + strip * wide + 0.7;
            const b = a + wide - 1.4;
            const crop = pair[(strip + (random() < 0.2 ? 1 : 0)) % 3] ?? Crop.Wheat;
            if (isAlongZ) add(a, from, b, to, crop, true, bend);
            else add(from, a, to, b, crop, false, bend);
        }
    } else if (shape < 0.4) {
        //  A watered circle in a pasture's square.
        add(from, from, to, to, random() < 0.5 ? Crop.Pasture : Crop.Stubble, isAlongZ);
        const radius = (to - from) / 2 - 2;
        const middle = roadSpacing / 2;
        add(middle - radius, middle - radius, middle + radius, middle + radius, random() < 0.7 ? Crop.Rows : Crop.Wheat, isAlongZ, 0, radius);
    } else if (shape < 0.66) {
        //  Two halves with a lane between them.
        const cut = 78 + random() * 64;
        const a = pick();
        const b = pick();
        if (isAlongZ) {
            add(from, from, cut - 3, to, a, true);
            add(cut + 3, from, to, to, b, random() < 0.7);
            lanes.push({ x0: cut, z0: 0, x1: cut, z1: roadSpacing });
        } else {
            add(from, from, to, cut - 3, a, false);
            add(from, cut + 3, to, to, b, random() < 0.3);
            lanes.push({ x0: 0, z0: cut, x1: roadSpacing, z1: cut });
        }
    } else {
        //  One long field and two short ones.
        const cut = 84 + random() * 52;
        const across = 80 + random() * 60;
        if (isAlongZ) {
            add(from, from, cut - gap, to, pick(), true);
            add(cut + gap, from, to, across - gap, pick(), random() < 0.5);
            add(cut + gap, across + gap, to, to, pick(), random() < 0.5);
        } else {
            add(from, from, to, cut - gap, pick(), false);
            add(from, cut + gap, across - gap, to, pick(), random() < 0.5);
            add(across + gap, cut + gap, to, to, pick(), random() < 0.5);
        }
    }
    let yard: Yard | undefined;
    const isFarmed = random() < 0.66;
    //  The first place that stands clear of the creeks.
    for (let look = 0; isFarmed && !yard && look < 8; look++) {
        const isAlongX = random() < 0.5;
        const wide = isAlongX ? 74 : 62;
        const long = isAlongX ? 62 : 74;
        const isLeft = random() < 0.5;
        const isNear = random() < 0.5;
        const inset = vergeEnd + 5;
        const away = 16 + random() * 40;
        const x0 = isAlongX ? (isLeft ? inset : roadSpacing - inset - wide) : isLeft ? away : roadSpacing - away - wide;
        const z0 = isAlongX ? (isNear ? away : roadSpacing - away - long) : isNear ? inset : roadSpacing - inset - long;
        let clear = Infinity;
        for (let u = 0; u <= 1; u += 0.25) for (let v = 0; v <= 1; v += 0.25) clear = Math.min(clear, measureCreek(column * roadSpacing + x0 + wide * u, row * roadSpacing + z0 + long * v));
        if (clear < 15) continue;
        yard = { x0, z0, x1: x0 + wide, z1: z0 + long, isAlongX, seed: random() };
        const mx = x0 + wide / 2;
        const mz = z0 + long / 2;
        lanes.push(isAlongX ? { x0: isLeft ? 0 : roadSpacing, z0: mz, x1: mx, z1: mz } : { x0: mx, z0: isNear ? 0 : roadSpacing, x1: mx, z1: mz });
    }
    return { fields, yard, lanes };
}

const squares: Square[] = [];
for (let row = 0; row < patternSquares; row++)
    for (let column = 0; column < patternSquares; column++) squares.push(makeSquare(column, row));

/** The square whose low corner is `column`, `row` roads from the middle. */
export function readSquare(column: number, row: number): Square {
    const square = squares[mod(row, patternSquares) * patternSquares + mod(column, patternSquares)];
    if (!square) throw new Error(`no square ${column}, ${row}`);
    return square;
}

const boxOff = (x: number, z: number, box: { x0: number; z0: number; x1: number; z1: number }) => {
    const dx = Math.max(box.x0 - x, x - box.x1);
    const dz = Math.max(box.z0 - z, z - box.z1);
    return dx > 0 || dz > 0 ? -Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) : -Math.max(dx, dz);
};
const laneOff = (x: number, z: number, lane: Lane) => {
    const dx = lane.x1 - lane.x0;
    const dz = lane.z1 - lane.z0;
    const share = Math.min(1, Math.max(0, ((x - lane.x0) * dx + (z - lane.z0) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - lane.x0 - dx * share, z - lane.z0 - dz * share);
};
/** How far a bent field's rows stand aside at `along`, `seed` its own. */
export const bendAt = (bend: number, along: number) => bend * Math.sin((along / roadSpacing) * Math.PI * 2);

export interface Plot {
    field?: Field;
    /** Metres inside the field's border, less than 0 outside every field. */
    edge: number;
    /** Metres to the nearest farm lane's middle. */
    lane: number;
    /** Metres inside a farmyard, less than 0 outside. */
    yard: number;
    creek: number;
}

/** What the land is at `x`, `z`. */
export function readPlot(x: number, z: number, into: Plot): Plot {
    const column = Math.floor(x / roadSpacing);
    const row = Math.floor(z / roadSpacing);
    const square = readSquare(column, row);
    const u = x - column * roadSpacing;
    const v = z - row * roadSpacing;
    into.field = undefined;
    into.edge = -99;
    for (const field of square.fields) {
        const swing = field.bend ? bendAt(field.bend, field.isAlongZ ? v : u) : 0;
        let edge = boxOff(field.isAlongZ ? u - swing : u, field.isAlongZ ? v : v - swing, field);
        //  A bent strip still ends at the verge.
        if (field.bend) edge = Math.min(edge, u - from, to - u, v - from, to - v);
        if (field.round) edge = field.round - Math.hypot(u - (field.x0 + field.x1) / 2, v - (field.z0 + field.z1) / 2);
        if (field.round && edge < 0) into.edge = Math.min(into.edge, -edge);
        else if (field.round || edge > into.edge) {
            into.edge = edge;
            into.field = field;
        }
    }
    into.creek = measureCreek(x, z);
    into.edge = Math.min(into.edge, into.creek - 9);
    into.lane = 99;
    for (const lane of square.lanes) into.lane = Math.min(into.lane, laneOff(u, v, lane));
    into.edge = Math.min(into.edge, into.lane - 2.6);
    into.yard = square.yard ? boxOff(u, v, square.yard) : -99;
    into.edge = Math.min(into.edge, -into.yard - 1.5);
    return into;
}
export const makePlot = (): Plot => ({ edge: 0, lane: 0, yard: 0, creek: 0 });
