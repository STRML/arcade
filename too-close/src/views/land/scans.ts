import { runAfterLoadingScreen } from "@spawnite/engine";
import { forFilm } from "../film";
import { isPhone } from "../phone";
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from "three";
import { float, int, texture, vec3 } from "three/tsl";

//  Scanned surfaces, packed by tools/pack_scans.py: a color layer holds each
//  spot over the scan's own mean, so what reads it keeps its own palette, and
//  a detail layer holds the slope and the height.

export enum Ground {
    Straw = 0,
    Turf = 1,
    Soil = 2,
    Mud = 3,
    Asphalt = 4,
    Gravel = 5,
}
export enum Build {
    Planks = 0,
    Siding = 1,
    Tin = 2,
    Rust = 3,
    Shingles = 4,
    Brick = 5,
    Bark = 6,
}

function load(file: string, size: number, layers: number, canWait = false) {
    const data = new Uint8Array(size * size * layers * 4).fill(128);
    const made = new DataArrayTexture(data, size, size, layers);
    made.format = RGBAFormat;
    made.type = UnsignedByteType;
    made.colorSpace = NoColorSpace;
    made.wrapS = made.wrapT = RepeatWrapping;
    made.magFilter = LinearFilter;
    made.minFilter = LinearMipmapLinearFilter;
    made.generateMipmaps = true;
    made.anisotropy = forFilm(16, 8);
    made.needsUpdate = true;
    const read = () =>
        void fetch(`${import.meta.env.BASE_URL}assets/${file}`)
            .then((answer) => answer.blob())
            .then((blob) => createImageBitmap(blob, { colorSpaceConversion: "none" }))
            .then((image) => {
                const canvas = document.createElement("canvas");
                canvas.width = size;
                canvas.height = size * layers;
                const pen = canvas.getContext("2d", { willReadFrequently: true });
                if (!pen) return;
                pen.drawImage(image, 0, 0);
                data.set(pen.getImageData(0, 0, size, size * layers).data);
                made.needsUpdate = true;
            })
            .catch((reason: unknown) => console.error(`${file} did not load`, reason));
    if (typeof createImageBitmap === "function" && typeof document !== "undefined") {
        if (canWait) runAfterLoadingScreen(read);
        else read();
    }
    return made;
}

const ground = isPhone ? load("land-ground-small.webp", 512, 6) : load("land-ground.webp", 1024, 6);
//  The plainest level reads the slopes in the ruts alone, once there are any.
const groundDetail = isPhone ? load("land-ground-detail-small.webp", 512, 6, true) : load("land-ground-detail.webp", 1024, 6);
const build = load("land-build.webp", 512, 7);
const buildDetail = load("land-build-detail.webp", 512, 7, isPhone);

const sampleLayer = (from: DataArrayTexture, uv: any, layer: any, dx?: any, dy?: any): any => {
    const node = (texture(from, uv) as any).depth(int(layer));
    return (dx !== undefined && dy !== undefined ? node.grad(dx, dy) : node).rgb;
};
const readColor = (from: DataArrayTexture, uv: any, layer: any, dx?: any, dy?: any): any => {
    const held = sampleLayer(from, uv, layer, dx, dy);
    return held.mul(held).mul(4);
};
/** xy the slope, z the height 0 to 1. */
const readDetail = (from: DataArrayTexture, uv: any, layer: any, dx?: any, dy?: any): any => {
    const held = sampleLayer(from, uv, layer, dx, dy);
    return vec3(held.xy.sub(0.5).mul(2), held.z);
};
export const readGroundScan = (uv: any, layer: any, dx?: any, dy?: any) => readColor(ground, uv, layer, dx, dy);
export const readGroundDetail = (uv: any, layer: any, dx?: any, dy?: any) => readDetail(groundDetail, uv, layer, dx, dy);
export const readBuildScan = (uv: any, layer: any, dx?: any, dy?: any) => readColor(build, uv, layer, dx, dy);
export const readBuildDetail = (uv: any, layer: any, dx?: any, dy?: any) => readDetail(buildDetail, uv, layer, dx, dy);
void float;
