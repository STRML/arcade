import {
    Data3DTexture,
    LinearFilter,
    LinearMipmapLinearFilter,
    RepeatWrapping,
    RGBAFormat,
    UnsignedByteType,
} from "three";

//  One tiling 3D noise every cloud, funnel and dust reads: red a soft
//  billow with worley cut out of it, green and blue finer worley, alpha
//  smooth value noise.

function hash(x: number, y: number, z: number, seed: number) {
    let mixed =
        Math.imul(x, 374761393) ^
        Math.imul(y, 668265263) ^
        Math.imul(z, 2147483647 - 1274126177) ^
        Math.imul(seed, 1597334677);
    mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
    mixed ^= mixed >>> 16;
    return (mixed >>> 0) / 4294967296;
}
const wrap = (value: number, period: number) =>
    ((value % period) + period) % period;
const ease = (value: number) => value * value * (3 - 2 * value);

function valueNoise(x: number, y: number, z: number, period: number, seed: number) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = ease(x - ix);
    const fy = ease(y - iy);
    const fz = ease(z - iz);
    let sum = 0;
    for (let corner = 0; corner < 8; corner++) {
        const ox = corner & 1;
        const oy = (corner >> 1) & 1;
        const oz = corner >> 2;
        sum +=
            hash(wrap(ix + ox, period), wrap(iy + oy, period), wrap(iz + oz, period), seed) *
            (ox ? fx : 1 - fx) *
            (oy ? fy : 1 - fy) *
            (oz ? fz : 1 - fz);
    }
    return sum;
}

function makeWorley(period: number, seed: number) {
    const count = period ** 3;
    const points = new Float32Array(count * 3);
    for (let index = 0; index < count; index++)
        for (let axis = 0; axis < 3; axis++)
            points[index * 3 + axis] = hash(index, axis, 7, seed);
    return (x: number, y: number, z: number) => {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const iz = Math.floor(z);
        let best = 9;
        for (let dz = -1; dz <= 1; dz++)
            for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                    const cell =
                        (wrap(ix + dx, period) +
                            period *
                                (wrap(iy + dy, period) +
                                    period * wrap(iz + dz, period))) *
                        3;
                    const px = ix + dx + (points[cell] ?? 0) - x;
                    const py = iy + dy + (points[cell + 1] ?? 0) - y;
                    const pz = iz + dz + (points[cell + 2] ?? 0) - z;
                    best = Math.min(best, px * px + py * py + pz * pz);
                }
        return 1 - Math.min(1, Math.sqrt(best));
    };
}

let shared: Data3DTexture | undefined;

/** The noise, built once a page. */
export function readStormNoise() {
    if (shared) return shared;
    const size = 64;
    const data = new Uint8Array(size ** 3 * 4);
    const w4 = makeWorley(4, 11);
    const w8 = makeWorley(8, 23);
    const w16 = makeWorley(16, 37);
    let at = 0;
    for (let z = 0; z < size; z++)
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
                const u = x / size;
                const v = y / size;
                const w = z / size;
                const smooth =
                    valueNoise(u * 4, v * 4, w * 4, 4, 1) * 0.5 +
                    valueNoise(u * 8, v * 8, w * 8, 8, 2) * 0.3 +
                    valueNoise(u * 16, v * 16, w * 16, 16, 3) * 0.2;
                const a = w4(u * 4, v * 4, w * 4);
                const b = w8(u * 8, v * 8, w * 8);
                const c = w16(u * 16, v * 16, w * 16);
                const worley = a * 0.6 + b * 0.28 + c * 0.12;
                const billow = smooth * 0.45 + worley * 0.55;
                data[at++] = Math.min(255, Math.max(0, (billow - 0.22) * 1.75 * 255));
                data[at++] = b * 255;
                data[at++] = c * 255;
                data[at++] = Math.min(255, Math.max(0, (smooth - 0.2) * 1.66 * 255));
            }
    const texture = new Data3DTexture(data, size, size, size);
    texture.format = RGBAFormat;
    texture.type = UnsignedByteType;
    texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.generateMipmaps = false;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    void LinearMipmapLinearFilter;
    shared = texture;
    return texture;
}
