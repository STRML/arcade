import { BufferGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardNodeMaterial, Vector2, type PerspectiveCamera } from "three/webgpu";
import { attribute, cos, float, floor, Fn, fract, If, length, max, min, mix, normalize, positionGeometry, sin, smoothstep, step, transformNormalToView, uniform, varying, vec2, vec3 } from "three/tsl";
import { roadHalf } from "../../world/land";
import { withAir } from "../air";
import { forFilm } from "../film";
import { stormUniforms } from "../storm/atmosphere";
import { readHeightNode, readRoadOff } from "./heightNodes";
import { weld } from "./pieces";
import { isTornNear, readScar } from "./scar";
import { Ground, readGroundScan } from "./scans";
import { readHeave } from "./soil";
import { isWarming } from "../warm";

//  What lies loose on the ground the funnel has torn: crumbs, clods and a few
//  lumps as big as a wheel, and between them straw and torn roots.

const count = forFilm(27000, 9600);
const reach = forFilm(74, 44);

/** Coarse 20-tri lump shape for 3–14cm pebbles (down from 80 tris). */
function buildLump() {
    const at: number[] = [];
    const facing: number[] = [];
    const lump = new IcosahedronGeometry(1, 0);
    const ball = lump.getAttribute("position");
    for (let index = 0; index < ball.count; index++) {
        const x = ball.getX(index);
        const y = ball.getY(index);
        const z = ball.getZ(index);
        //  The same push for the same corner, so no face tears off.
        const push = 0.84 + 0.3 * Math.abs(Math.sin(x * 12.7 + y * 7.9 + z * 17.3) * Math.cos(x * 5.1 - z * 9.7));
        at.push(x * push * 1.15, y * push * 0.74, z * push);
        facing.push(x, y, z);
    }
    const made = new BufferGeometry();
    made.setAttribute("position", new Float32BufferAttribute(at, 3));
    made.setAttribute("facing", new Float32BufferAttribute(facing, 3));
    return weld(made);
}

/** Separate stalk cluster shape so neither mesh renders collapsed geometry. */
function buildStalks() {
    const at: number[] = [];
    const facing: number[] = [];
    for (let stalk = 0; stalk < 6; stalk++) {
        const angle = stalk * 1.9 + 0.4;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const long = 0.34 + (stalk % 3) * 0.2;
        const ox = Math.sin(stalk * 4.1) * 1.3;
        const oz = Math.cos(stalk * 2.7) * 1.3;
        const point = (t: number, side: number) => {
            const along = (t - 0.5) * long * 2;
            const bow = Math.sin(t * Math.PI) * (0.04 + (stalk % 2) * 0.1) + 0.04;
            const aside = side * 0.026 * (1.2 - t) + Math.sin(t * 3 + stalk) * 0.14;
            at.push(ox + c * along - s * aside, bow, oz + s * along + c * aside);
            facing.push(-s * 0.3, 1, c * 0.3);
        };
        for (const [a, b] of [[0, 0.34], [0.34, 0.68], [0.68, 1]] as const) {
            point(a, -1);
            point(a, 1);
            point(b, 1);
            point(a, -1);
            point(b, 1);
            point(b, -1);
        }
    }
    const made = new BufferGeometry();
    made.setAttribute("position", new Float32BufferAttribute(at, 3));
    made.setAttribute("facing", new Float32BufferAttribute(facing, 3));
    return weld(made);
}

export function createClods() {
    const middle = uniform(new Vector2());
    const lumpCount = Math.round(count * 0.7);
    const stalkCount = count - lumpCount;
    const makeSeeds = (n: number, startState: number) => {
        const seeds = new Float32Array(n * 4);
        let state = startState;
        for (let index = 0; index < seeds.length; index++) {
            state = (state * 16807) % 2147483647;
            seeds[index] = state / 2147483647;
        }
        return seeds;
    };
    const makeLitterMesh = (shape: BufferGeometry, n: number, startState: number, isStalkMesh: boolean) => {
        const geometry = new InstancedBufferGeometry();
        geometry.setIndex(shape.index);
        for (const name of ["position", "facing"]) geometry.setAttribute(name, shape.getAttribute(name));
        geometry.setAttribute("seed", new InstancedBufferAttribute(makeSeeds(n, startState), 4));
        geometry.instanceCount = n;
        const material = new MeshStandardNodeMaterial({ roughness: 1, side: isStalkMesh ? 2 : 0 });
        const seed = attribute("seed", "vec4") as any;
        const size = reach * 2;
        const spot = vec2(seed.x, seed.y).mul(size);
        const place = spot.add(floor(middle.sub(spot).div(size).add(0.5)).mul(size)).toVar() as any;
        const away = length(place.sub(middle));
        const off = readRoadOff(place) as any;
        const isField = step(roadHalf - 0.6, min(off.x, off.y));
        const fromFoot = length(place.sub(vec2(stormUniforms.foot.x, stormUniforms.foot.y)));
        const stands = max(smoothstep(0.12, 0.45, readScar(place) as any), smoothstep(35, 24, fromFoot).mul(0.7)).mul(smoothstep(reach, reach * 0.8, away)).toVar() as any;
        const own = fract(seed.z.mul(37)) as any;
        const lumpSize = seed.z.lessThan(0.66).select(mix(float(0.025), float(0.055), own), seed.z.lessThan(0.965).select(mix(float(0.07), float(0.14), own), mix(float(0.13), float(0.2), own))) as any;
        const big = (isStalkMesh ? mix(float(0.16), float(0.44), own) : lumpSize).mul(stands).mul(isField.mul(0.75).add(0.25)) as any;
        const turn = fract(seed.w.mul(91)).mul(6.283);
        const c = cos(turn);
        const s = sin(turn);
        const turned = (v: any): any => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c)));
        const sunk = isStalkMesh ? float(0.01) : big.mul(-0.24);
        const heave = Fn(() => {
            const h = float(0).toVar() as any;
            If(stands.greaterThan(0.05), () => {
                h.assign(readHeave(place));
            });
            return h;
        })();
        material.positionNode = vec3(place.x, (readHeightNode(place) as any).add(heave).add(sunk).sub(stands.lessThan(0.05).select(4, 0)), place.y).add(turned(positionGeometry).mul(big));
        const facing = attribute("facing", "vec3") as any;
        material.normalNode = transformNormalToView(normalize(varying(turned(facing)) as any));
        const tone = varying(own) as any;
        if (isStalkMesh) {
            material.colorNode = tone.lessThan(0.4).select(vec3(0.055, 0.036, 0.022), mix(vec3(0.2, 0.145, 0.07), vec3(0.32, 0.245, 0.125), tone));
        } else {
            const top = varying(facing.y) as any;
            material.colorNode = mix(vec3(0.064, 0.043, 0.028), vec3(0.106, 0.072, 0.046), top.mul(0.42).add(0.34).add(tone.mul(0.24))).mul(mix(vec3(1), readGroundScan((varying(positionGeometry) as any).xz.add(positionGeometry.y).mul(0.4), float(Ground.Mud)), 0.55));
        }
        withAir(material);
        const mesh = new Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        //  Sub-texel pebbles add shadow-pass cost with no visible shadow.
        mesh.castShadow = false;
        return { mesh, geometry, baseCount: n };
    };
    const lumps = makeLitterMesh(buildLump(), lumpCount, 19, false);
    const stalks = makeLitterMesh(buildStalks(), stalkCount, 91, true);
    const group = new Group();
    group.add(lumps.mesh, stalks.mesh);
    return {
        object: group,
        setShare(share: number) {
            lumps.geometry.instanceCount = Math.round(lumps.baseCount * share);
            stalks.geometry.instanceCount = Math.round(stalks.baseCount * share);
        },
        update(camera: PerspectiveCamera) {
            const e = camera.matrixWorld.elements;
            const fx = -(e[8] ?? 0);
            const fz = -(e[10] ?? 1);
            const flat = Math.hypot(fx, fz) || 1;
            const { x, z } = camera.position;
            middle.value.set(x + (fx / flat) * 28, z + (fz / flat) * 28);
            const { x: footX, y: footZ } = stormUniforms.foot.value;
            const hasAny = lumps.geometry.instanceCount > 0 || stalks.geometry.instanceCount > 0;
            group.visible = isWarming() || (hasAny && (Math.hypot(footX - middle.value.x, footZ - middle.value.y) < reach + 36 || isTornNear(middle.value.x, middle.value.y, reach)));
        },
    };
}
