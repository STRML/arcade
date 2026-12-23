import { forFilm } from "../film";
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, NearestFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";
import { texture, vec4 } from "three/tsl";
import { Crop, makePlot, patternSpan, readPlot } from "../../world/fields";
import { measureRoad } from "../../world/land";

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

const near = new Uint16Array(size * size * 4);
const tints = new Uint8Array(size * size * 4);
const ways = new Uint8Array(size * size * 4);
{
    const plot = makePlot();
    const half = DataUtils.toHalfFloat;
    for (let row = 0; row < size; row++)
        for (let column = 0; column < size; column++) {
            const x = ((column + 0.5) / size) * patternSpan;
            const z = ((row + 0.5) / size) * patternSpan;
            readPlot(x, z, plot);
            const at = (row * size + column) * 4;
            near[at] = half(Math.max(-60, Math.min(120, plot.edge)));
            near[at + 1] = half(Math.min(60, plot.lane));
            near[at + 2] = half(Math.min(200, plot.creek));
            near[at + 3] = half(Math.max(-60, plot.yard));
            const { field } = plot;
            const look = field && looks[field.crop];
            const lean = field?.seed ?? 0;
            const isKept = look && Math.min(measureRoad(x), measureRoad(z)) > 10;
            for (let part = 0; part < 3; part++) {
                const grown = isKept ? (look[0][part] ?? 0) * (1 - lean) + (look[1][part] ?? 0) * lean : (wildTint[part] ?? 0);
                tints[at + part] = Math.sqrt(grown) * 255;
            }
            tints[at + 3] = isKept ? look[2] * (0.86 + lean * 0.28) * 200 : 130;
            ways[at] = (field?.crop ?? 0) * 40;
            ways[at + 1] = field?.isAlongZ ? 255 : 0;
            ways[at + 2] = lean * 255;
            ways[at + 3] = field?.round ? 255 : (field?.bend ?? 0) * 8;
        }
}
const nearSheet = sheet(near, true, false);
const tintSheet = sheet(tints, false, false);
const waySheet = sheet(ways, false, true);

/** x metres inside a field's border, y to a lane, z to a creek, w inside a yard. */
export const readNear = (p: any): any => texture(nearSheet, p.div(patternSpan));
/** rgb what grows, w how high it stands in metres. */
export const readTint = (p: any): any => {
    const held = texture(tintSheet, p.div(patternSpan)) as any;
    return vec4(held.rgb.mul(held.rgb), held.a.mul(255 / 200));
};
/** x the crop, y 1 where rows run along z, z the field's own number, w its
 *  bend in metres, over 30 for a circle. */
export const readWay = (p: any): any => {
    const held = texture(waySheet, p.div(patternSpan)) as any;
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
