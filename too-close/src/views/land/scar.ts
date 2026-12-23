import { DataTexture, LinearFilter, RedFormat, UnsignedByteType } from "three";
import { Fn, texture } from "three/tsl";
import { makeStormMoment, readStorm } from "../../storm/path";

//  The strip the funnel tears through the fields: painted from its path as
//  the round goes, so a page that joins late sees all of it.

const size = 512;
const reach = 700;
const data = new Uint8Array(size * size);
export const scarTexture = new DataTexture(data, size, size, RedFormat, UnsignedByteType);
scarTexture.magFilter = LinearFilter;
scarTexture.minFilter = LinearFilter;
scarTexture.needsUpdate = true;

export const readScar = /*@__PURE__*/ Fn(([p]: [any]) =>
    (texture(scarTexture, p.div(reach * 2).add(0.5)) as any).level(0).r,
);

let paintedTo = 0;
let paintedSeed = -1;
const moment = makeStormMoment();
const stepSeconds = 0.25;
/** Metres from whole land to torn, trampled and spattered in between. */
const hem = 8.5;

export function paintScar(seed: number, clock: number) {
    if (seed !== paintedSeed || clock < paintedTo - 1) {
        data.fill(0);
        paintedSeed = seed;
        paintedTo = 0;
        scarTexture.needsUpdate = true;
    }
    if (clock < paintedTo + stepSeconds) return;
    for (; paintedTo + stepSeconds <= clock; paintedTo += stepSeconds) {
        readStorm(seed, paintedTo, moment);
        stamp(moment.x, moment.z, 21.2 + 2.5 * Math.sin(paintedTo * 1.7));
    }
    scarTexture.needsUpdate = true;
}

function stamp(x: number, z: number, radius: number) {
    const texel = (reach * 2) / size;
    const cx = (x / (reach * 2) + 0.5) * size;
    const cz = (z / (reach * 2) + 0.5) * size;
    const span = Math.ceil(radius / texel) + 1;
    for (let row = Math.max(0, Math.floor(cz - span)); row <= Math.min(size - 1, cz + span); row++)
        for (let column = Math.max(0, Math.floor(cx - span)); column <= Math.min(size - 1, cx + span); column++) {
            const away = Math.hypot(column + 0.5 - cx, row + 0.5 - cz) * texel;
            const share = Math.min(1, Math.max(0, (radius - away) / hem));
            const at = row * size + column;
            data[at] = Math.max(data[at] ?? 0, share * 255);
        }
}

/** Whether the funnel has torn anything within `radius` metres of x, z. */
export function isTornNear(x: number, z: number, radius: number) {
    const steps = 8;
    for (let row = 0; row <= steps; row++)
        for (let column = 0; column <= steps; column++) {
            const u = Math.floor(((x + (column / steps - 0.5) * radius * 2) / (reach * 2) + 0.5) * size);
            const v = Math.floor(((z + (row / steps - 0.5) * radius * 2) / (reach * 2) + 0.5) * size);
            if (u >= 0 && v >= 0 && u < size && v < size && (data[v * size + u] ?? 0) > 20) return true;
        }
    return false;
}
