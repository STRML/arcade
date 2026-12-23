import { Color, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, NoBlending, NodeMaterial, OrthographicCamera, PlaneGeometry, RenderTarget, RepeatWrapping, RGBAFormat, Scene, type Renderer } from "three/webgpu";
import { attribute, Discard, Fn, positionGeometry, select, smoothstep, texture, uniform, varying, vec4 } from "three/tsl";
import { shown } from "../scene";

//  Where cars have been: a sheet that wraps over the land, drawn on by each
//  car as it goes and never wiped in a round. xy is the way it went, as long
//  as the crop is flat, z the wheels' own cuts, w the second it was pressed.

const size = 1536;
/** Metres the sheet covers before it repeats. */
const span = 360;
const target = new RenderTarget(size, size, { type: HalfFloatType, format: RGBAFormat, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: false, generateMipmaps: false });
target.texture.wrapS = target.texture.wrapT = RepeatWrapping;

const now = uniform(0);

/** xy the way the crop lies, 0 long where it stands, z how fresh the wheel
 *  cuts are. */
export const readPress = /*@__PURE__*/ Fn(([p]: [any]) => {
    const held = (texture as any)(target.texture, p.div(span)).level(0).toVar() as any;
    const age = now.sub(held.w);
    return vec4(held.xy.mul(smoothstep(150, 95, age)), held.z.mul(smoothstep(100, 30, age)), 0);
});
/** How fresh the wheel cuts at p are, 0 to 1. */
export const readTracks = (p: any): any => (readPress(p) as any).z;

/** Half the width a car lays flat, and where its wheels run. */
const half = 1.3;
const most = 40;
const from = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
/** Metres to each side that lie flat all over, 0 for a car's two wheels. */
const flat = new InstancedBufferAttribute(new Float32Array(most), 1);
const { geometry, scene, camera } = makeStamp();

function makeStamp() {
    const plane = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(plane.index);
    geometry.setAttribute("position", plane.getAttribute("position"));
    geometry.setAttribute("run", from);
    geometry.setAttribute("laid", flat);
    const material = new NodeMaterial();
    //  The sheet runs down as the land runs up, so a stroke faces away.
    material.side = DoubleSide;
    material.name = "tracks";
    //  x, z it left, and the metres it went.
    const run = attribute("run", "vec4") as any;
    const long = run.zw.length().max(0.001) as any;
    const way = run.zw.div(long) as any;
    const along = positionGeometry.x.add(0.5).mul(long.add(0.5)).sub(0.25) as any;
    const wide = attribute("laid", "float") as any;
    const aside = positionGeometry.y.mul(wide.max(half).mul(2)) as any;
    const x = run.x.add(way.x.mul(along)).sub(way.y.mul(aside));
    const z = run.y.add(way.y.mul(along)).add(way.x.mul(aside));
    material.vertexNode = vec4(x.div(span).mul(2).sub(1), z.div(span).mul(-2).add(1), 0, 1);
    const off = (varying(aside) as any).abs();
    const seenWay = varying(way) as any;
    const seenWide = varying(wide) as any;
    material.fragmentNode = Fn(() => {
        Discard(off.greaterThan(seenWide.max(half - 0.12)));
        return vec4(seenWay.xy, select(seenWide.greaterThan(0), smoothstep(seenWide, seenWide.mul(0.7), off), smoothstep(0.36, 0.16, off.sub(0.85).abs())), now);
    })();
    material.depthTest = material.depthWrite = false;
    material.blending = NoBlending;
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    const scene = new Scene();
    scene.add(mesh);
    return { geometry, scene, camera: new OrthographicCamera() };
}

const last = new Map<unknown, { x: number; z: number }>();
let count = 0;
let isStale = true;

/** Lays the crop along a stroke (dx, dz): under the wheels, or `wide` metres to
 *  each side where something broad came down. */
export function press(x: number, z: number, dx: number, dz: number, wide = 0) {
    const wrapped = (value: number) => ((value % span) + span) % span;
    const lowX = wrapped(x);
    const lowZ = wrapped(z);
    //  A stroke over the sheet's edge is drawn at both ends of it.
    const near = Math.hypot(dx, dz) + Math.max(half, wide) + 1;
    const copies = (low: number) => (low < near ? [0, span] : low > span - near ? [0, -span] : [0]);
    for (const stepX of copies(lowX)) for (const stepZ of copies(lowZ)) if (count < most) {
        flat.setX(count, wide);
        from.setXYZW(count++, lowX + stepX, lowZ + stepZ, dx, dz);
    }
}

/** Takes down where each car went since the last frame. */
export function paintTracks() {
    const clock = Math.max(0, shown.stormClock) + 1;
    if (clock < now.value - 1) isStale = true;
    now.value = clock;
    for (const car of shown.cars) {
        const { x, z } = car.position;
        const was = last.get(car.entity);
        if (!was) {
            last.set(car.entity, { x, z });
            continue;
        }
        const dx = x - was.x;
        const dz = z - was.z;
        const far = Math.hypot(dx, dz);
        if (far < 0.25) continue;
        if (car.mode === 0 && far < 12) press(was.x, was.z, dx, dz);
        was.x = x;
        was.z = z;
    }
}

/** Draws what was taken down onto the sheet. */
export function drawTracks(renderer: Renderer) {
    if (!isStale && count === 0) return;
    const before = renderer.getRenderTarget();
    const wasClearing = renderer.autoClear;
    renderer.setRenderTarget(target);
    renderer.autoClear = false;
    if (isStale) {
        const alpha = renderer.getClearAlpha();
        const color = renderer.getClearColor(new Color() as never);
        renderer.setClearColor(0, 0);
        void renderer.clearColor();
        renderer.setClearColor(color, alpha);
        isStale = false;
    }
    if (count > 0) {
        geometry.instanceCount = count;
        from.needsUpdate = flat.needsUpdate = true;
        renderer.render(scene, camera);
        count = 0;
    }
    renderer.autoClear = wasClearing;
    renderer.setRenderTarget(before);
}
