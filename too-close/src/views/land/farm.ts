import type { BufferGeometry } from "three";
import { PropKind } from "../../world/props";
import { Builder, Skin, stays, type Tint } from "./pieces";
import { growTree, Shape } from "./trees";
import { door, rubble, slope, type Spot, wall } from "./walls";

//  The things people have put on the land, each built from the boards,
//  sheets and posts it comes apart into. A roof leaves first, from one end,
//  then the walls, then the frame. What stays is footings and stubs.

const red: Tint = [0.215, 0.034, 0.024];
const white: Tint = [0.42, 0.4, 0.355];
const tin: Tint = [0.2, 0.208, 0.212];
const wood: Tint = [0.12, 0.094, 0.07];
const dark: Tint = [0.012, 0.011, 0.01];
const stone: Tint = [0.16, 0.15, 0.135];
const straw: Tint = [0.33, 0.236, 0.078];
const slate: Tint = [0.075, 0.066, 0.06];
const glow: Tint = [1, 0.55, 0.2];

/** A window: a frame, its glass and its bars, `face` its way out along x or z. */
function window(made: Builder, x: number, y: number, z: number, w: number, h: number, isAlongX: boolean, out: number, isLit: boolean, order: number, trim: Tint = white) {
    made.piece(x, y, z, order);
    const put = (across: number, up: number, bw: number, bh: number, deep: number, tint: Tint, skin: Skin) =>
        isAlongX ? made.box(bw, bh, deep, x + across, y + up, z + out * deep * 0.5, tint, skin) : made.box(deep, bh, bw, x + out * deep * 0.5, y + up, z + across, tint, skin);
    put(0, 0, w, h, 0.05, isLit ? glow : dark, isLit ? Skin.Lit : Skin.Glass);
    for (const side of [-1, 1]) put((side * (w + 0.12)) / 2, 0, 0.14, h + 0.28, 0.12, trim, Skin.Plain);
    for (const side of [-1, 1]) put(0, (side * (h + 0.12)) / 2, w + 0.3, 0.14, 0.14, trim, Skin.Plain);
    put(0, 0, 0.05, h, 0.09, trim, Skin.Plain);
    put(0, 0, w, 0.05, 0.09, trim, Skin.Plain);
}

function buildBarn(isFar = false) {
    const made = new Builder(11, isFar);
    const hw = 5;
    const hl = 7.6;
    const eave = 4.5;
    const knee = 6.9;
    const ridge = 8.7;
    const kneeX = 3.15;
    //  Footing, floor and the hay kept in it.
    made.piece(0, 0, 0, stays);
    for (const side of [-1, 1]) {
        made.box(0.3, 0.5, hl * 2 + 0.2, side * hw, 0.12, 0, stone, Skin.Plain);
        made.box(hw * 2, 0.5, 0.3, 0, 0.12, side * hl, stone, Skin.Plain);
    }
    made.box(hw * 2 - 0.4, 0.06, hl * 2 - 0.4, 0, 0.1, 0, [0.17, 0.128, 0.078], Skin.Straw);
    for (let bay = 0; bay < 9; bay++) {
        const x = -3.4 + (bay % 3) * 1.25;
        const z = -5.4 + Math.floor(bay / 3) * 1.1;
        const y = 0.56 + (bay % 2) * 0.86;
        made.piece(x, 0.9, z, bay < 4 ? stays : 0.75 + made.random() * 0.25).box(1.2, 0.85, 1.05, x, y, z, [0.66, 0.385, 0.095], Skin.Straw);
        //  Twine, sunk in where it is tight.
        for (const off of [-0.33, 0.31]) made.box(0.035, 0.862, 1.062, x + off, y, z, [0.1, 0.072, 0.04]);
    }
    //  The frame: posts, ties and rafters.
    for (let bent = 0; bent <= 4; bent++) {
        const z = -hl + 0.2 + (bent / 4) * (hl * 2 - 0.4);
        for (const side of [-1, 1]) {
            const isStub = made.random() < 0.3;
            made.piece(side * (hw - 0.2), 2, z, isStub ? stays : 0.72 + made.random() * 0.28).box(0.24, isStub ? 1.5 : eave, 0.24, side * (hw - 0.2), isStub ? 0.75 : eave / 2, z, wood, Skin.Timber);
            made.piece(side * 4, 5.8, z, 0.62 + made.random() * 0.2);
            made.rod([side * (hw - 0.2), eave, z], [side * kneeX, knee - 0.12, z], 0.12, 0.12, 4, wood, Skin.Timber);
            made.rod([side * kneeX, knee - 0.12, z], [0, ridge - 0.12, z], 0.12, 0.12, 4, wood, Skin.Timber);
        }
        made.piece(0, eave, z, 0.7 + made.random() * 0.2).box(hw * 2 - 0.4, 0.24, 0.22, 0, eave - 0.1, z, wood, Skin.Timber);
    }
    for (const side of [-1, 1]) made.piece(side * kneeX, knee, 0, 0.66).box(0.18, 0.2, hl * 2, side * kneeX, knee - 0.14, 0, wood, Skin.Timber);
    //  Walls, with a run of small windows down each side.
    for (const side of [-1, 1]) {
        wall(made, [side * hw, 0.2, side * hl], [side * hw, 0.2, -side * hl], 1.27, () => eave - 0.2, red, Skin.Boards, 0.42, 0.88);
        for (const z of [-5, -1.7, 1.7, 5]) window(made, side * (hw + 0.02), 2.5, z, 0.8, 0.9, false, side, z === 1.7 && side > 0, 0.42 + made.random() * 0.3);
    }
    const profile = (share: number) => {
        const x = Math.abs(share * 2 - 1) * hw;
        return (x > kneeX ? eave + ((hw - x) / (hw - kneeX)) * (knee - eave) : knee + ((kneeX - x) / kneeX) * (ridge - knee)) - 0.2;
    };
    for (const end of [-1, 1]) {
        wall(made, [-end * hw, 0.2, end * hl], [end * hw, 0.2, end * hl], 1.0, profile, red, Skin.Boards, 0.36, 0.82);
        //  Trim up the corners and along the gable.
        for (const side of [-1, 1]) {
            made.piece(side * hw, 2.3, end * hl, 0.8).box(0.2, eave, 0.2, side * hw, eave / 2 + 0.1, end * (hl + 0.03), white, Skin.Plain);
            made.piece(side * 4, 5.7, end * hl, 0.4).rod([side * hw, eave, end * (hl + 0.08)], [side * kneeX, knee, end * (hl + 0.08)], 0.12, 0.12, 4, white, Skin.Plain);
            made.piece(side * 1.6, 7.8, end * hl, 0.36).rod([side * kneeX, knee, end * (hl + 0.08)], [0, ridge, end * (hl + 0.08)], 0.12, 0.12, 4, white, Skin.Plain);
        }
        //  A loft door, and a lamp over the big ones.
        const z = end * (hl + 0.07);
        made.piece(0, 6.3, z, 0.4).box(1.5, 1.6, 0.08, 0, 6.3, z, end > 0 ? dark : red, end > 0 ? Skin.Plain : Skin.Boards);
        for (const side of [-1, 1]) made.box(0.14, 1.85, 0.12, side * 0.8, 6.3, z + end * 0.03, white, Skin.Plain);
        for (const side of [-1, 1]) made.box(1.75, 0.14, 0.12, 0, 6.3 + side * 0.86, z + end * 0.03, white, Skin.Plain);
        made.piece(0, 8.2, z, 0.38).box(0.16, 0.16, 1.3, 0, 8.05, end * (hl + 0.6), wood, Skin.Timber);
        for (const side of [-1, 1]) {
            const x = side * (end > 0 && side > 0 ? 2.35 : 1.18);
            door(made, x, 1.85, z + end * 0.05, 2.3, 3.3, end, red, white, 0.46 + (side > 0 ? 0.12 : 0));
        }
        made.piece(0, 3.7, z, 0.6).box(5.6, 0.16, 0.18, 0, 3.62, z + end * 0.08, [0.05, 0.045, 0.04], Skin.Plain);
        //  Behind the open leaf it is dark.
        if (end > 0) made.piece(0, 1.8, z, 0.5).box(4.5, 3.2, 0.02, 0, 1.8, z - 0.02, dark, Skin.Plain);
    }
    const over = 0.5;
    for (const side of [-1, 1]) {
        slope(made, [side * (hw + 0.42), eave - 0.32, side * (hl + over)], [side * (hw + 0.42), eave - 0.32, -side * (hl + over)], [side * kneeX, knee + 0.05, side * (hl + over)], [side * kneeX, knee + 0.05, -side * (hl + over)], 1, 1.1, tin, Skin.Tin, 0, 0.42);
        slope(made, [side * (kneeX + 0.1), knee, side * (hl + over)], [side * (kneeX + 0.1), knee, -side * (hl + over)], [0, ridge + 0.05, side * (hl + over)], [0, ridge + 0.05, -side * (hl + over)], 1, 1.1, tin, Skin.Tin, 0, 0.36);
    }
    //  A vent on the ridge with a vane on it.
    made.piece(0, ridge + 0.6, 0, 0.02).box(1.1, 1, 1.1, 0, ridge + 0.4, 0, white, Skin.Plain);
    made.box(0.8, 0.6, 1.14, 0, ridge + 0.42, 0, [0.05, 0.045, 0.04], Skin.Siding);
    made.lathe([[0.95, ridge + 0.9], [0.05, ridge + 1.65]], 0, 0, 0, 6.283, 4, tin, Skin.Rust);
    made.rod([0, ridge + 1.6, 0], [0, ridge + 2.4, 0], 0.03, 0.03, 4, dark).box(0.04, 0.05, 1, 0, ridge + 2.2, 0, dark).box(0.03, 0.26, 0.3, 0, ridge + 2.25, 0.45, dark);
    rubble(made, hw, hl, 96, 11, red, tin);
    return made.finish();
}

function buildSilo() {
    const made = new Builder(21);
    const radius = 2.35;
    const tall = 12.4;
    made.piece(0, 0, 0, stays).lathe([[radius + 0.25, -0.4], [radius + 0.25, 0.45], [radius - 0.2, 0.46]], 0, 0, 0, 6.283, 16, stone, Skin.Plain);
    const around = 8;
    for (let row = 0; row < 5; row++)
        for (let slice = 0; slice < around; slice++) {
            const a = (slice / around) * 6.2832;
            const b = ((slice + 1) / around) * 6.2832;
            const y0 = 0.4 + (row / 5) * (tall - 0.4);
            const y1 = 0.4 + ((row + 1) / 5) * (tall - 0.4);
            made.piece(Math.cos((a + b) / 2) * radius, (y0 + y1) / 2, Math.sin((a + b) / 2) * radius, 0.24 + (1 - row / 5) * 0.6 + made.random() * 0.14);
            made.lathe([[radius, y0], [radius, y1 + 0.02]], 0, 0, a, b, 3, tin, Skin.Tin);
            //  Hoops round it.
            made.lathe([[radius + 0.05, y1 - 0.09], [radius + 0.05, y1 + 0.03]], 0, 0, a, b, 3, [0.13, 0.13, 0.13], Skin.Rust);
        }
    const dome: [number, number][] = [];
    for (let step = 0; step <= 4; step++) dome.push([Math.cos((step / 4) * 1.5) * (radius + 0.08), tall + Math.sin((step / 4) * 1.5) * 1.7]);
    for (let slice = 0; slice < 6; slice++) {
        const a = (slice / 6) * 6.2832;
        made.piece(Math.cos(a + 0.5) * 1.4, tall + 1, Math.sin(a + 0.5) * 1.4, 0.02 + slice * 0.03).lathe(dome, 0, 0, a, a + 1.0472, 3, tin, Skin.Tin);
    }
    made.piece(0, tall + 1.7, 0, 0).rod([0, tall + 1.5, 0], [0, tall + 2.2, 0], 0.28, 0.2, 7, tin, Skin.Tin, true);
    //  The chute and its ladder down one side.
    for (let part = 0; part < 3; part++) {
        const y = 0.5 + part * 4;
        made.piece(0, y + 2, radius + 0.4, 0.3 + (2 - part) * 0.12).box(0.9, 4, 0.7, 0, y + 2, radius + 0.3, tin, Skin.Rust);
    }
    rubble(made, 2.6, 2.6, 5, 12, wood, tin);
    return made.finish();
}

function buildBin() {
    const made = new Builder(22);
    const radius = 2.9;
    const tall = 4.9;
    made.piece(0, 0, 0, stays).lathe([[radius + 0.3, -0.4], [radius + 0.3, 0.3], [0, 0.31]], 0, 0, 0, 6.283, 16, stone, Skin.Plain);
    for (let row = 0; row < 2; row++)
        for (let slice = 0; slice < 8; slice++) {
            const a = (slice / 8) * 6.2832;
            const y0 = 0.3 + row * 2.3;
            made.piece(Math.cos(a + 0.39) * radius, y0 + 1.15, Math.sin(a + 0.39) * radius, 0.3 + (1 - row) * 0.4 + made.random() * 0.25);
            made.lathe([[radius, y0], [radius, y0 + 2.32]], 0, 0, a, a + 0.7854, 3, tin, Skin.Tin);
        }
    for (let slice = 0; slice < 8; slice++) {
        const a = (slice / 8) * 6.2832;
        made.piece(Math.cos(a + 0.39) * 1.6, tall + 0.7, Math.sin(a + 0.39) * 1.6, 0.03 * slice).lathe([[radius + 0.18, tall - 0.12], [0.35, tall + 1.55]], 0, 0, a, a + 0.7854, 2, tin, Skin.Tin);
    }
    made.piece(0, tall + 1.7, 0, 0).rod([0, tall + 1.4, 0], [0, tall + 1.85, 0], 0.4, 0.3, 8, tin, Skin.Tin, true);
    made.piece(radius, 1.3, 0, 0.42).box(0.1, 1.9, 0.95, radius + 0.02, 1.35, 0, [0.12, 0.12, 0.12], Skin.Rust);
    rubble(made, 2.4, 2.4, 3, 9, wood, tin);
    return made.finish();
}

function buildHouse(isFar = false) {
    const made = new Builder(31, isFar);
    const hw = 3.6;
    const hl = 4.7;
    const eave = 5.5;
    const ridge = 8.3;
    made.piece(0, 0, 0, stays);
    made.box(hw * 2 + 0.2, 0.9, hl * 2 + 0.2, 0, 0, 0, stone, Skin.Brick);
    for (let post = 0; post < 5; post++) made.box(0.14, 0.9 + made.random() * 1.6, 0.14, made.any(hw - 0.4), 0.9, made.any(hl - 0.4), wood, Skin.Timber);
    //  Floors and rooms that show when the walls go.
    made.piece(0, 3.1, 0, 0.8).box(hw * 2 - 0.2, 0.2, hl * 2 - 0.2, 0, 3.1, 0, wood, Skin.Timber);
    made.piece(0, 1.8, 0.5, 0.86).box(hw * 2 - 0.2, 2.5, 0.12, 0, 1.75, 0.5, [0.3, 0.27, 0.2], Skin.Plain);
    made.piece(0.4, 4.4, -0.6, 0.7).box(0.12, 2.2, hl * 2 - 0.3, 0.4, 4.35, 0, [0.24, 0.28, 0.27], Skin.Plain);
    const paint: Tint = [0.4, 0.385, 0.345];
    for (const side of [-1, 1]) {
        wall(made, [side * hw, 0.4, side * hl], [side * hw, 0.4, -side * hl], 1.57, () => eave - 0.4, paint, Skin.Siding, 0.42, 0.88);
        wall(made, [-side * hw, 0.4, side * hl], [side * hw, 0.4, side * hl], 1.2, (share) => eave - 0.4 + (1 - Math.abs(share * 2 - 1)) * (ridge - eave), paint, Skin.Siding, 0.36, 0.84);
        for (const z of [-3, 0, 3])
            for (const y of [1.9, 4.4]) {
                if (side > 0 && y < 3 && z === 0) continue;
                window(made, side * (hw + 0.02), y, z, 0.85, 1.3, false, side, side > 0 ? z === 3 || (y > 3 && z === -3) : z === 0 && y < 3, 0.28 + made.random() * 0.24);
            }
        for (const x of [-1.7, 1.7]) window(made, x, 1.9, side * (hl + 0.02), 0.85, 1.3, true, side, side > 0 && x < 0, 0.28 + made.random() * 0.2);
        window(made, 0, 4.7, side * (hl + 0.02), 0.9, 1.3, true, side, side < 0, 0.24);
        for (const end of [-1, 1]) made.piece(side * hw, 2.9, end * hl, 0.44).box(0.16, eave - 0.3, 0.16, side * hw, eave / 2 + 0.2, end * hl, white, Skin.Plain);
        slope(made, [side * (hw + 0.45), eave - 0.3, side * (hl + 0.45)], [side * (hw + 0.45), eave - 0.3, -side * (hl + 0.45)], [0, ridge + 0.06, side * (hl + 0.45)], [0, ridge + 0.06, -side * (hl + 0.45)], 3, 1.25, slate, Skin.Shingles, 0, 0.4);
        made.piece(side * hw, eave, 0, 0.4).box(0.1, 0.22, hl * 2 + 0.9, side * (hw + 0.42), eave - 0.36, 0, white, Skin.Plain);
        for (let rafter = 0; rafter < 5; rafter++) made.piece(side * 1.8, 6.8, -4 + rafter * 2, 0.5 + made.random() * 0.2).rod([side * hw, eave - 0.1, -4 + rafter * 2], [0, ridge - 0.12, -4 + rafter * 2], 0.07, 0.07, 4, wood, Skin.Timber);
    }
    //  The porch, a door and its steps on the +x side.
    const px = hw + 1.1;
    made.piece(px, 0.4, 0, stays).box(2.2, 0.35, 7.4, px, 0.42, 0, wood, Skin.Timber).box(0.7, 0.25, 1.6, px + 1.4, 0.2, 0, wood, Skin.Timber);
    for (const z of [-3.5, -1.2, 1.2, 3.5]) made.piece(px + 0.95, 1.7, z, 0.24 + made.random() * 0.2).box(0.15, 2.4, 0.15, px + 0.95, 1.75, z, white, Skin.Plain);
    for (const side of [-1, 1]) {
        made.piece(px + 0.95, 1.1, side * 2.35, 0.3).box(0.07, 0.08, 2.2, px + 0.95, 1.4, side * 2.35, white, Skin.Plain);
        for (let rail = 0; rail < 7; rail++) made.box(0.05, 0.75, 0.05, px + 0.95, 1, side * (1.4 + rail * 0.3), white, Skin.Plain);
    }
    slope(made, [px + 1.35, 2.85, 3.9], [px + 1.35, 2.85, -3.9], [hw, 3.55, 3.9], [hw, 3.55, -3.9], 1, 1.3, tin, Skin.Rust, 0.02, 0.3);
    made.piece(hw, 1.65, 0, 0.36).box(0.1, 2.15, 1, hw + 0.05, 1.68, 0, [0.05, 0.1, 0.1], Skin.Plain).box(0.06, 0.7, 0.55, hw + 0.1, 2.2, 0, glow, Skin.Lit);
    for (const side of [-1, 1]) made.box(0.14, 2.3, 0.14, hw + 0.06, 1.7, side * 0.58, white, Skin.Plain);
    //  A chimney that outlasts the house.
    made.piece(-1.1, 3, -1.9, stays).box(0.85, 5.4, 0.7, -1.1, 2.9, -1.9, [0.16, 0.075, 0.052], Skin.Brick);
    made.piece(-1.1, 7.4, -1.9, 0.6).box(0.85, 3.7, 0.7, -1.1, 7.45, -1.9, [0.16, 0.075, 0.052], Skin.Brick).box(1.05, 0.2, 0.9, -1.1, 9.3, -1.9, stone, Skin.Plain);
    rubble(made, hw, hl, 60, 2, paint, tin);
    return made.finish();
}

function wheel(made: Builder, x: number, y: number, z: number, radius: number, wide: number) {
    for (const side of [-1, 1]) {
        made.rod([x, y, z], [x + (side * wide) / 2, y, z], radius, radius * 0.94, 12, [0.02, 0.019, 0.018], Skin.Plain, true);
        made.rod([x, y, z], [x + side * (wide / 2 + 0.02), y, z], radius * 0.5, radius * 0.46, 8, [0.3, 0.21, 0.04], Skin.Plain, true);
    }
}

function buildShed(isFar = false) {
    const made = new Builder(41, isFar);
    const hw = 6;
    const hl = 3;
    //  Posts, three walls of tin and a roof that falls to the back.
    for (let post = 0; post <= 4; post++) {
        const x = -hw + 0.15 + (post / 4) * (hw * 2 - 0.3);
        made.piece(x, 1.8, hl, made.random() < 0.4 ? stays : 0.7).box(0.2, 3.9, 0.2, x, 1.9, hl - 0.1, wood, Skin.Timber);
        made.piece(x, 1.5, -hl, made.random() < 0.6 ? stays : 0.8).box(0.2, 3, 0.2, x, 1.4, -hl + 0.12, wood, Skin.Timber);
        made.piece(x, 3.5, 0, 0.5 + made.random() * 0.2).rod([x, 3.75, hl], [x, 2.95, -hl], 0.09, 0.09, 4, wood, Skin.Timber);
    }
    wall(made, [hw, 0, -hl], [-hw, 0, -hl], 1.2, () => 2.95, tin, Skin.Rust, 0.3, 0.7);
    for (const side of [-1, 1]) wall(made, [side * hw, 0, side * hl], [side * hw, 0, -side * hl], 1, (share) => (side > 0 ? 3.75 - share * 0.8 : 2.95 + share * 0.8), tin, Skin.Rust, 0.25, 0.65);
    made.piece(0, 3.75, hl, 0.45).box(hw * 2, 0.24, 0.12, 0, 3.7, hl, wood, Skin.Timber);
    slope(made, [hw + 0.3, 2.85, -hl - 0.4], [-hw - 0.3, 2.85, -hl - 0.4], [hw + 0.3, 3.98, hl + 0.6], [-hw - 0.3, 3.98, hl + 0.6], 1, 1.05, tin, Skin.Tin, 0, 0.4);
    //  A tractor under it, which only rolls over.
    const paint: Tint = [0.045, 0.11, 0.13];
    made.piece(-2.6, 1, 0.4, 0.95);
    made.box(0.75, 0.75, 1.9, -2.6, 1.25, 1.15, paint).box(0.95, 0.35, 1.5, -2.6, 0.95, -0.3, [0.05, 0.05, 0.05]);
    made.box(0.78, 0.5, 0.06, -2.6, 1.22, 2.12, dark).box(1.3, 0.1, 1.3, -2.6, 2.7, -0.4, paint);
    for (const side of [-1, 1]) {
        wheel(made, -2.6 + side * 0.85, 0.82, -0.45, 0.82, 0.42);
        wheel(made, -2.6 + side * 0.62, 0.45, 1.7, 0.45, 0.26);
        for (const z of [-0.95, 0.2]) made.rod([-2.6 + side * 0.55, 1.3, z], [-2.6 + side * 0.58, 2.7, z], 0.035, 0.035, 4, dark);
    }
    made.rod([-2.35, 1.6, 1.4], [-2.35, 2.5, 1.4], 0.05, 0.05, 6, [0.06, 0.05, 0.045], Skin.Rust);
    //  Drums and a stack of posts.
    for (const [x, z] of [[1.2, -1.8], [1.95, -2], [1.7, -1.2]] as const) made.piece(x, 0.5, z, 0.85).rod([x, 0, z], [x, 0.95, z], 0.32, 0.32, 10, x > 1.8 ? [0.05, 0.075, 0.14] : [0.17, 0.06, 0.03], Skin.Rust, true);
    for (let log = 0; log < 6; log++) made.piece(4, 0.3, -1.4 + log * 0.24, 0.9).rod([2.9, 0.14 + (log % 2) * 0.2, -1.9 + log * 0.18], [5.2, 0.14 + (log % 2) * 0.2, -1.9 + log * 0.18], 0.1, 0.09, 5, wood, Skin.Timber, true);
    rubble(made, hw, hl, 16, 9, wood, tin);
    return made.finish();
}

function buildTank() {
    const made = new Builder(51);
    const pale: Tint = [0.46, 0.45, 0.42];
    made.piece(0, 0, 0, stays);
    for (const x of [-0.9, 0.9]) made.box(0.3, 0.7, 0.9, x, 0.2, 0, stone, Skin.Plain);
    made.piece(0, 1, 0, 0.5);
    for (const side of [-1, 1]) {
        made.rod([0, 1.05, 0], [side * 1.45, 1.05, 0], 0.56, 0.56, 12, pale);
        made.rod([side * 1.45, 1.05, 0], [side * 1.72, 1.05, 0], 0.56, 0.4, 12, pale);
        made.rod([side * 1.72, 1.05, 0], [side * 1.86, 1.05, 0], 0.4, 0.05, 12, pale);
    }
    made.rod([0, 1.55, 0], [0, 1.82, 0], 0.17, 0.17, 8, [0.12, 0.12, 0.12], Skin.Plain, true);
    return made.finish();
}

function buildWash() {
    const made = new Builder(52);
    for (const side of [-1, 1]) {
        made.piece(side * 3.2, 1, 0, 0.9).rod([side * 3.2, -0.2, 0], [side * 3.2, 2.15, 0], 0.06, 0.05, 6, wood, Skin.Timber);
        made.box(0.08, 0.08, 1, side * 3.2, 2.1, 0, wood, Skin.Timber);
        made.piece(0, 2.05, side * 0.4, 0.6).rod([-3.2, 2.08, side * 0.4], [3.2, 2.08, side * 0.4], 0.009, 0.009, 3, [0.3, 0.3, 0.3]);
    }
    const sheets = [[-2.3, 1.3, 1.25, 0.4, [0.62, 0.6, 0.55]], [-0.8, 1.2, 1.3, 0.4, [0.5, 0.56, 0.6]], [0.55, 0.62, 0.72, 0.4, [0.42, 0.09, 0.06]], [1.4, 0.55, 0.95, 0.4, [0.05, 0.075, 0.15]], [2.3, 0.7, 0.7, 0.4, [0.6, 0.57, 0.5]], [-1.9, 1.5, 1.1, -0.4, [0.55, 0.45, 0.24]], [0.1, 0.6, 0.75, -0.4, [0.16, 0.26, 0.2]], [1.6, 1.4, 1.2, -0.4, [0.62, 0.6, 0.56]]] as const;
    for (const [x, w, h, z, tint] of sheets) {
        const y = 2.07;
        made.piece(x, y, z, made.random() * 0.3);
        const rows = 4;
        for (let row = 0; row < rows; row++)
            for (let column = 0; column < 3; column++) {
                const at = (i: number, j: number): readonly [number, number, number, number, number] => [x + (i / 3 - 0.5) * w, y - (j / rows) * h, z, (i / 3) * w, (j / rows) * h];
                made.face([at(column, row + 1), at(column + 1, row + 1), at(column + 1, row), at(column, row)], tint, Skin.Cloth, true);
            }
    }
    return made.finish();
}

function buildPump() {
    const made = new Builder(61);
    const top = 10.2;
    const at = (side: number, end: number, y: number): Spot => {
        const wide = 1.25 - (y / top) * 1.02;
        return [side * wide, y, end * wide];
    };
    const steel: Tint = [0.13, 0.13, 0.13];
    const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
    const levels = [0, 2.8, 5.4, 7.8, top] as const;
    for (let level = 0; level < 4; level++) {
        const y0 = levels[level] ?? 0;
        const y1 = levels[level + 1] ?? top;
        made.piece(0, (y0 + y1) / 2, 0, level === 0 ? stays : 0.75 - level * 0.12);
        corners.forEach(([side, end], index) => {
            const next = corners[(index + 1) % 4] ?? corners[0];
            made.rod(at(side, end, y0), at(side, end, y1), 0.05, 0.045, 4, steel, Skin.Rust);
            made.rod(at(side, end, y0), at(next[0], next[1], y1), 0.022, 0.022, 3, steel, Skin.Rust);
            made.rod(at(side, end, y1), at(next[0], next[1], y1), 0.03, 0.03, 3, steel, Skin.Rust);
        });
    }
    made.piece(0, 0, 0, stays).rod([1.9, -0.2, 0.6], [1.9, 0.7, 0.6], 1.05, 1.05, 14, tin, Skin.Rust).rod([1.9, 0.5, 0.6], [1.9, 0.52, 0.6], 1.02, 1.02, 14, [0.02, 0.025, 0.028], Skin.Glass, true);
    made.piece(0, 10.6, 0.5, 0.06);
    const sails = 16;
    for (let sail = 0; sail < sails; sail++) {
        const a = (sail / sails) * 6.2832;
        const p = (r: number, turn: number, z: number): readonly [number, number, number, number, number] => [Math.cos(a + turn) * r, 10.6 + Math.sin(a + turn) * r, 0.55 + z, r, turn];
        made.face([p(0.42, -0.08, 0), p(1.5, -0.13, -0.1), p(1.5, 0.13, 0.12), p(0.42, 0.12, 0.06)], tin, Skin.Sail, true);
    }
    made.piece(0, 10.6, -0.6, 0.16).rod([0, 10.6, 0.5], [0, 10.6, -1.3], 0.05, 0.03, 4, steel, Skin.Rust);
    made.face([[0, 10.3, -1.1, 0, 0], [0, 10.1, -2.3, 1, 0], [0, 11.1, -2.3, 1, 1], [0, 10.85, -1.1, 0, 1]], [0.3, 0.06, 0.04], Skin.Tin, true);
    return made.finish();
}

function buildTower() {
    const made = new Builder(71);
    const legs = 6;
    const deck = 17.2;
    const pale: Tint = [0.44, 0.44, 0.42];
    const at = (leg: number, y: number): Spot => {
        const a = (leg / legs) * 6.2832;
        const r = 4.7 - (y / deck) * 1.2;
        return [Math.cos(a) * r, y, Math.sin(a) * r];
    };
    for (let leg = 0; leg < legs; leg++) {
        const foot = at(leg, 0);
        made.piece(foot[0], 0, foot[2], stays).box(1, 0.8, 1, foot[0], 0.1, foot[2], stone);
        for (let level = 0; level < 3; level++) {
            const y0 = (level / 3) * deck;
            const y1 = ((level + 1) / 3) * deck;
            const middle = at(leg, (y0 + y1) / 2);
            made.piece(middle[0], middle[1], middle[2], 0.35 + level * 0.12 + made.random() * 0.2);
            made.rod(at(leg, y0), at(leg, y1), 0.19, 0.18, 6, pale, Skin.Plain);
            made.rod(at(leg, y0), at(leg + 1, y1), 0.04, 0.04, 3, pale);
            made.rod(at(leg + 1, y0), at(leg, y1), 0.04, 0.04, 3, pale);
            made.rod(at(leg, y1), at(leg + 1, y1), 0.09, 0.09, 4, pale);
        }
    }
    made.piece(0, 8, 0, 0.7).rod([0, 0, 0], [0, deck, 0], 0.42, 0.42, 10, pale);
    //  The tank in slices, a red band, and a walk with a rail round it.
    const tank: (readonly [number, number])[] = [[0.4, deck - 1.6], [2.2, deck - 0.9], [3.6, deck + 0.4], [4.05, deck + 2.2], [4.05, deck + 5]];
    for (let slice = 0; slice < 8; slice++) {
        const a = (slice / 8) * 6.2832;
        const b = a + 0.7854;
        made.piece(Math.cos(a + 0.39) * 3.4, deck + 2, Math.sin(a + 0.39) * 3.4, 0.14 + made.random() * 0.4);
        made.lathe(tank, 0, 0, a, b, 4, pale, Skin.Tin);
        made.lathe([[4.08, deck + 2.7], [4.08, deck + 3.9]], 0, 0, a, b, 4, red, Skin.Plain);
        made.lathe([[3.6, deck + 0.7], [4.85, deck + 0.72], [4.85, deck + 0.62], [3.6, deck + 0.6]], 0, 0, a, b, 3, [0.15, 0.15, 0.15], Skin.Rust);
        for (const y of [1.2, 1.7]) made.lathe([[4.8, deck + y], [4.8, deck + y + 0.05]], 0, 0, a, b, 3, pale, Skin.Plain);
        made.piece(Math.cos(a + 0.39) * 2, deck + 6, Math.sin(a + 0.39) * 2, 0.02 * slice).lathe([[4.3, deck + 4.95], [0.3, deck + 6.9]], 0, 0, a, b, 4, pale, Skin.Rust);
    }
    made.piece(0, deck + 7, 0, 0).rod([0, deck + 6.7, 0], [0, deck + 7.8, 0], 0.18, 0.12, 6, pale).box(0.34, 0.34, 0.34, 0, deck + 7.9, 0, [1, 0.12, 0.05], Skin.Lit);
    return made.finish();
}

function buildPole() {
    const made = new Builder(81);
    const pitch: Tint = [0.072, 0.054, 0.04];
    made.piece(0, 0.6, 0, stays).rod([0, -0.4, 0], [0, 1.5, 0], 0.18, 0.17, 7, pitch, Skin.Bark);
    made.piece(0, 5, 0, 0.1).rod([0, 1.4, 0], [0, 9.6, 0], 0.17, 0.12, 7, pitch, Skin.Bark, true);
    made.box(2.6, 0.14, 0.12, 0, 8.75, 0.1, pitch, Skin.Timber);
    for (const side of [-1, 1]) made.rod([side * 0.8, 8.72, 0.16], [0, 7.95, 0.13], 0.03, 0.03, 3, [0.1, 0.1, 0.1]);
    for (const x of [-1.15, 0.6, 1.15]) made.rod([x, 8.8, 0.1], [x, 9, 0.1], 0.055, 0.04, 6, [0.2, 0.26, 0.26], Skin.Plain, true);
    made.piece(0.35, 7.3, 0.2, 0).rod([0.36, 6.9, 0.14], [0.36, 7.8, 0.14], 0.24, 0.24, 10, [0.16, 0.165, 0.17], Skin.Rust, true);
    return made.finish();
}

function buildFence() {
    const made = new Builder(91);
    const grey: Tint = [0.13, 0.11, 0.088];
    made.piece(0, 0.7, -1.8, 0.5).rod([0, -0.3, -1.8], [0.04, 1.28, -1.77], 0.082, 0.07, 5, grey, Skin.Bark, true);
    for (const y of [0.45, 0.8, 1.13]) {
        made.piece(0, y, 0, 0.1 + made.random() * 0.4);
        const half = 0.011;
        const wire: Tint = [0.13, 0.105, 0.085];
        const sag = (z: number): number => y - 0.045 * (1 - (z / 1.8) ** 2);
        for (const [a, b] of [[-1.8, 0], [0, 1.8]] as const) {
            made.face([[0.08, sag(a) - half, a, 0, a], [0.08, sag(b) - half, b, 0, b], [0.08, sag(b) + half, b, 0.1, b], [0.08, sag(a) + half, a, 0.1, a]], wire, Skin.Plain, true);
            made.face([[0.08 - half, sag(a), a, 0, a], [0.08 + half, sag(a), a, 0.1, a], [0.08 + half, sag(b), b, 0.1, b], [0.08 - half, sag(b), b, 0, b]], wire, Skin.Plain, true);
        }
    }
    return made.finish();
}

/** Rolled hay. From afar only the roll of it, in fewer sides, and `isPlain` with flat ends. */
export function buildBale(isFar = false, isPlain = false) {
    const made = new Builder(95);
    const mid = 0.68;
    const sides = isPlain ? 9 : isFar ? 12 : 28;
    //  Slack hay: it sits on a flat it has pressed itself and bulges over it.
    const lumps = Array.from({ length: 5 }, () => [2 + made.random() * 6, made.random() * 6.283, made.random() * 5] as const);
    const wide = (angle: number, x: number): number => {
        let out = 0.8;
        for (const [turns, from, along] of lumps) out += Math.sin(angle * Math.round(turns) + from + x * along) * 0.017;
        const down = Math.max(0, -Math.sin(angle));
        return out * (1 - 0.13 * down ** 6) * (1 - 0.055 * Math.min(1, Math.abs(x) / 0.72) ** 8);
    };
    const spot = (angle: number, x: number, share = 1, lift = 0): readonly [number, number, number] => {
        const r = wide(angle, x) * share + lift;
        return [x, mid + Math.sin(angle) * r, Math.cos(angle) * r];
    };
    const shade = (by: number): Tint => [straw[0] * by * 1.6, straw[1] * by * 1.4, straw[2] * by * 1.2];
    const stalk = (at: readonly [number, number, number], way: readonly [number, number, number], long: number, by: number) => {
        const [x, y, z] = at;
        const half = 0.004 + made.random() * 0.005;
        const a = made.random() * 6.283;
        const [sx, sy, sz] = [Math.cos(a) * half, Math.sin(a) * half, Math.cos(a * 1.7) * half];
        const [ex, ey, ez] = [x + way[0] * long, y + way[1] * long - long * long * 0.35, z + way[2] * long];
        made.face([[x - sx, y - sy, z - sz, 0, 0], [x + sx, y + sy, z + sz, 0.05, 0], [ex, ey, ez, 0.02, long]], shade(by), Skin.Straw, true);
    };
    //  The roll in three slabs, each off on its own.
    for (let slab = 0; slab < 3; slab++) {
        const x0 = -0.72 + slab * 0.48;
        made.piece(x0 + 0.24, 0.8, 0, 0.28 + slab * 0.22);
        for (let part = 0; part < (isFar ? 1 : 2); part++)
            for (let side = 0; side < sides; side++) {
                const [a, b] = [(side / sides) * Math.PI * 2, ((side + 1) / sides) * Math.PI * 2];
                const wideOf = isFar ? 0.48 : 0.24;
                const [l, r] = [x0 + part * wideOf, x0 + part * wideOf + wideOf];
                const put = (angle: number, x: number, u: number) => {
                    const [px, py, pz] = spot(angle, x);
                    made.corner(px, py, pz, 0, Math.sin(angle), Math.cos(angle), u, angle * 0.8, shade(0.86 + 0.2 * Math.abs(Math.sin(angle * 5 + x * 9))), Skin.Straw);
                };
                for (const [angle, x] of [[a, l], [a, r], [b, r], [a, l], [b, r], [b, l]] as const) put(angle, x, x);
            }
        //  Its ends show the windings: rings that stand in and out.
        for (const end of [-1, 1]) {
            //  Between the slabs there is nothing to see until they part.
            if (isPlain && slab !== end + 1) continue;
            const x = end < 0 ? x0 : x0 + 0.48;
            const rings = isPlain ? ([1, 1, 1, 1, 0] as const) : isFar ? ([1, 1, 1, 0.5, 0] as const) : ([1, 0.8, 0.56, 0.3, 0] as const);
            for (let ring = isPlain ? 3 : isFar ? 2 : 0; ring < 4; ring++)
                for (let side = 0; side < sides; side++) {
                    const [a, b] = [(side / sides) * Math.PI * 2, ((side + 1) / sides) * Math.PI * 2];
                    const at = (angle: number, each: number): readonly [number, number, number, number, number] => {
                        const [, py, pz] = spot(angle, x, rings[each]);
                        const deep = each === 0 || isPlain ? 0 : Math.sin(each * 2.6 + angle) * 0.014;
                        return [x + end * deep, py, pz, (rings[each] ?? 0) * 1.1, angle * 0.8];
                    };
                    const heart = [x, mid, 0, 0, a * 0.8] as const;
                    const turned = ring === 3 ? [at(a, 3), heart, at(b, 3)] : [at(a, ring), at(a, ring + 1), at(b, ring + 1), at(b, ring)];
                    made.face(end < 0 ? turned.reverse() : turned, shade(ring % 2 ? 0.62 : 0.88), Skin.Straw);
                }
        }
    }
    if (isFar) return made.finish();
    //  Tufts of it hanging off, the first to go.
    for (let tuft = 0; tuft < 16; tuft++) {
        const from = made.random() * 6.283;
        const x = made.any(0.62);
        const [, my, mz] = spot(from, x);
        made.piece(x, my, mz, tuft * 0.04);
        const [lean, over] = [made.any(0.5), made.random() < 0.5 ? -1 : 1];
        for (let each = 0; each < 30; each++) {
            const angle = from + made.any(0.24);
            const [s, c] = [Math.sin(angle), Math.cos(angle)];
            const out = 0.3 + made.random() * 0.6;
            stalk(spot(angle, x + made.any(0.15), 0.985), [lean + made.any(0.45), s * out + c * over * 0.8, c * out - s * over * 0.8], 0.16 + made.random() * 0.26, 0.8 + made.random() * 0.6);
        }
    }
    for (let slab = 0; slab < 3; slab++) {
        const x0 = -0.72 + slab * 0.48;
        made.piece(x0 + 0.24, 0.8, 0, 0.28 + slab * 0.22);
        for (let each = 0; each < 80; each++) {
            const angle = made.random() * 6.283;
            const end = slab === 1 ? 0 : slab - 1;
            const isEnd = end !== 0 && each % 3 === 0;
            const x = isEnd ? end * 0.72 : x0 + made.random() * 0.48;
            stalk(spot(angle, x, isEnd ? Math.sqrt(made.random()) : 0.98), [isEnd ? end * 0.8 : made.any(0.6), Math.sin(angle) * 0.6 + made.any(0.6), Math.cos(angle) * 0.6 + made.any(0.6)], 0.1 + made.random() * 0.2, 0.8 + made.random() * 0.6);
        }
    }
    return made.finish();
}

function buildElevator(isFar = false) {
    const made = new Builder(97, isFar);
    const pale: Tint = [0.36, 0.35, 0.32];
    const skin = Skin.Siding;
    made.piece(0, 0, 0, stays).box(11, 1.4, 11, 0, 0.3, 0, stone);
    for (const side of [-1, 1]) {
        wall(made, [side * 5, 1, side * 5], [side * 5, 1, -side * 5], 2.5, () => 21, pale, skin, 0.3, 0.8);
        wall(made, [-side * 5, 1, side * 5], [side * 5, 1, side * 5], 2.5, () => 21, pale, skin, 0.3, 0.8);
        slope(made, [side * 5.4, 21.6, side * 5.4], [side * 5.4, 21.6, -side * 5.4], [side * 2, 24.4, side * 5.4], [side * 2, 24.4, -side * 5.4], 1, 1.8, tin, Skin.Rust, 0, 0.3);
        wall(made, [side * 2.2, 23.5, side * 5], [side * 2.2, 23.5, -side * 5], 2.5, () => 5.4, pale, skin, 0.1, 0.4);
        wall(made, [-side * 2.2, 21, side * 5], [side * 2.2, 21, side * 5], 2.2, (share) => 7.9 + (1 - Math.abs(share * 2 - 1)) * 1.5, pale, skin, 0.1, 0.4);
        slope(made, [side * 2.6, 28.7, side * 5.3], [side * 2.6, 28.7, -side * 5.3], [0, 30.5, side * 5.3], [0, 30.5, -side * 5.3], 1, 1.8, tin, Skin.Rust, 0, 0.2);
        window(made, 0, 26.5, side * 5.02, 1.1, 1.4, true, side, side > 0, 0.2);
    }
    wall(made, [9, 0, 4], [9, 0, -4], 2, () => 5, tin, Skin.Rust, 0.2, 0.7);
    for (const side of [-1, 1]) wall(made, [5, 0, side * 4], [9, 0, side * 4], 2, () => 5, tin, Skin.Rust, 0.2, 0.7);
    slope(made, [9.4, 4.9, 4.3], [9.4, 4.9, -4.3], [5, 6.6, 4.3], [5, 6.6, -4.3], 1, 1.8, tin, Skin.Tin, 0, 0.2);
    rubble(made, 6, 6, 90, 12, pale, tin);
    return made.finish();
}

function buildChurch(isFar = false) {
    const made = new Builder(98, isFar);
    const paint: Tint = [0.44, 0.425, 0.385];
    made.piece(0, 0, 0, stays).box(7.4, 0.9, 13.4, 0, 0.1, 0, stone, Skin.Brick);
    for (const side of [-1, 1]) {
        wall(made, [side * 3.6, 0.4, side * 6.6], [side * 3.6, 0.4, -side * 6.6], 1.7, () => 4.4, paint, Skin.Siding, 0.3, 0.7);
        wall(made, [-side * 3.6, 0.4, side * 6.6], [side * 3.6, 0.4, side * 6.6], 1.2, (share) => 4.4 + (1 - Math.abs(share * 2 - 1)) * 3.6, paint, Skin.Siding, 0.25, 0.7);
        slope(made, [side * 4, 4.5, side * 6.9], [side * 4, 4.5, -side * 6.9], [0, 8.5, side * 6.9], [0, 8.5, -side * 6.9], 2, 1.7, slate, Skin.Shingles, 0, 0.35);
        for (const z of [-4.4, -1.5, 1.5, 4.4]) window(made, side * 3.62, 2.8, z, 0.8, 2.2, false, side, true, 0.35);
        wall(made, [side * 1.35, 0, 8.6 * (side > 0 ? 1 : 1) - (side > 0 ? 0 : 2.6)], [side * 1.35, 0, 8.6 - (side > 0 ? 2.6 : 0)], 1.3, () => 11.5, paint, Skin.Siding, 0.2, 0.6);
    }
    wall(made, [-1.35, 0, 8.6], [1.35, 0, 8.6], 1.35, () => 11.5, paint, Skin.Siding, 0.2, 0.6);
    wall(made, [1.35, 8, 6], [-1.35, 8, 6], 1.35, () => 3.5, paint, Skin.Siding, 0.2, 0.6);
    window(made, 0, 9.8, 8.62, 0.9, 1.5, true, 1, false, 0.15);
    made.piece(0, 1.4, 8.6, 0.4).box(1.5, 2.6, 0.1, 0, 1.5, 8.65, [0.16, 0.03, 0.022], Skin.Boards);
    made.piece(0, 14.5, 7.3, 0.08).lathe([[2.05, 11.4], [0.04, 18.6]], 0, 7.3, 0.785, 7.068, 4, slate, Skin.Shingles);
    rubble(made, 3.4, 6.4, 60, 0, paint, tin);
    return made.finish();
}

export const propShapes: Record<PropKind, (isFar?: boolean) => BufferGeometry> = {
    [PropKind.Barn]: buildBarn,
    [PropKind.Silo]: buildSilo,
    [PropKind.House]: buildHouse,
    [PropKind.Tree]: () => growTree(Shape.Oak, false),
    [PropKind.Pole]: buildPole,
    [PropKind.Fence]: buildFence,
    [PropKind.Bale]: buildBale,
    [PropKind.Tower]: buildTower,
    [PropKind.Pump]: buildPump,
    [PropKind.Shed]: buildShed,
    [PropKind.Bin]: buildBin,
    [PropKind.Tank]: buildTank,
    [PropKind.Wash]: buildWash,
    [PropKind.Elevator]: buildElevator,
    [PropKind.Church]: buildChurch,
};
