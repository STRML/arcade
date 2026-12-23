import { isPhone } from "../phone";
import { forFilm } from "../film";
import {
    BufferAttribute,
    InstancedBufferGeometry,
    LinearMipmapLinearFilter,
    NoColorSpace,
    RepeatWrapping,
    Texture,
    TextureLoader,
} from "three/webgpu";

//  The shapes model/build.py writes: one file a body, its corners packed.

interface Head {
    meshes: Record<string, { corners: number; index: number }>;
    neck?: [number, number, number];
    mast?: [number, number, number];
}

export interface CarModel extends Omit<Head, "meshes"> {
    meshes: Record<string, InstancedBufferGeometry>;
}

const reach = 4;

/** Reads a packed body: numbers in columns, each a step from the one before. */
export async function loadModel(address: string): Promise<CarModel> {
    const packed = (await fetch(address)).body;
    if (!packed) throw new Error(`${address} is empty.`);
    const file = new Uint8Array(await new Response(packed.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    const line = file.indexOf(10);
    const { meshes, ...rest } = JSON.parse(new TextDecoder().decode(file.subarray(0, line))) as Head;
    const made: CarModel = { ...rest, meshes: {} };
    let from = line + 1;
    for (const [name, { corners, index }] of Object.entries(meshes)) {
        /** `count` columns into every `count`th number of a list. */
        const read = <List extends Float32Array | Uint8Array>(into: List, count: number, wide: number, scale: number) => {
            for (let each = 0; each < count; each++) {
                let sum = 0;
                for (let corner = 0; corner < corners; corner++) {
                    const step = (file[from + corner] ?? 0) + (wide > 1 ? (file[from + corners + corner] ?? 0) * 256 : 0);
                    sum += step & 1 ? -(step + 1) / 2 : step / 2;
                    //  A one-byte step wraps round.
                    into[corner * count + each] = (wide > 1 ? sum : scale < 1 ? (sum << 24) >> 24 : sum & 255) * scale;
                }
                from += corners * wide;
            }
            return into;
        };
        const geometry = new InstancedBufferGeometry();
        geometry.setAttribute("position", new BufferAttribute(read(new Float32Array(corners * 3), 3, 2, reach / 16383), 3));
        geometry.setAttribute("normal", new BufferAttribute(read(new Float32Array(corners * 3), 3, 1, 1 / 127), 3));
        geometry.setAttribute("uv", new BufferAttribute(read(new Float32Array(corners * 2), 2, 2, 1 / 16383), 2));
        geometry.setAttribute("tone", new BufferAttribute(read(new Uint8Array(corners * 4), 4, 1, 1), 4, true));
        geometry.setAttribute("make", new BufferAttribute(read(new Uint8Array(corners * 4), 4, 1, 1), 4, true));
        const order = new Uint32Array(index);
        let top = 0;
        for (let k = 0; k < index; k++) {
            const at = top - ((file[from + k] ?? 0) + (file[from + index + k] ?? 0) * 256 + (file[from + index * 2 + k] ?? 0) * 65536);
            order[k] = at;
            if (at === top) top++;
        }
        from += index * 3;
        geometry.setIndex(new BufferAttribute(order, 1));
        geometry.instanceCount = 0;
        made.meshes[name] = geometry;
    }
    return made;
}

/** A sheet of plain numbers, its first row at the top. */
export function loadSheet(address: string, isTiled = false): Texture {
    const sheet = new TextureLoader().load(address);
    sheet.colorSpace = NoColorSpace;
    sheet.flipY = false;
    sheet.anisotropy = forFilm(16, isTiled ? 2 : 12);
    sheet.minFilter = LinearMipmapLinearFilter;
    if (isTiled) sheet.wrapS = sheet.wrapT = RepeatWrapping;
    return sheet;
}

/** The dirt that cars, ruts and spray are drawn with. */
export const loadGrime = () => loadSheet(isPhone ? `${import.meta.env.BASE_URL}assets/grime-small.webp` : new URL("./model/grime.webp", import.meta.url).href, true);

/** The plainest level's shapes of the bodies `loadModel` read: fewer triangles over the same
 *  corners, by body and then by mesh and nearness, such as "skin.small" (tools/plainCars.mjs). */
export async function loadPlain(address: string) {
    const packed = (await fetch(address)).body;
    if (!packed) throw new Error(`${address} is empty.`);
    const file = new Uint8Array(await new Response(packed.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
    const line = file.indexOf(10);
    const head = JSON.parse(new TextDecoder().decode(file.subarray(0, line))) as Record<string, Record<string, number>>;
    const orders: Record<string, Uint16Array> = {};
    let from = line + 1;
    for (const [body, lists] of Object.entries(head))
        for (const [name, length] of Object.entries(lists)) {
            const order = new Uint16Array(length);
            let at = 0;
            for (let k = 0; k < length; k++) {
                at = (at + (file[from + k] ?? 0) + (file[from + length + k] ?? 0) * 256) & 65535;
                order[k] = at;
            }
            from += length * 2;
            orders[`${body}.${name}`] = order;
        }
    return (body: string, name: string, whole: InstancedBufferGeometry) => {
        const order = orders[`${body}.${name}`];
        if (!order) throw new Error(`${address} lacks ${body}.${name}. Run tools/plainCars.mjs again.`);
        const geometry = new InstancedBufferGeometry();
        for (const [key, list] of Object.entries(whole.attributes)) geometry.setAttribute(key, list);
        geometry.setIndex(new BufferAttribute(order, 1));
        geometry.instanceCount = 0;
        return geometry;
    };
}
