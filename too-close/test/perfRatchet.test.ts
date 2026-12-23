import { describe, expect, it } from "vitest";
import { InstancedMesh, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3, WebGPURenderer } from "three/webgpu";
import { CarMode } from "../src/car/drive";
import { RoundPhase } from "../src/round/roundRecord";
import { round } from "../src/views/car/mirror";
import { skids, stepSkids } from "../src/views/effects/skid";
import { soil } from "../src/views/effects/soil";
import { createClods } from "../src/views/land/dirt";
import { createLand } from "../src/views/land/landView";
import { shown } from "../src/views/scene";
import { scanUniforms, stepScan } from "../src/views/storm/scan";
import { createStorm } from "../src/views/storm/stormView";
import { stepWarm } from "../src/views/warm";

describe("rendering performance invariants", () => {
    it("keeps the world-space storm scan mesh at identity away from the origin and computes a valid span", () => {
        const storm = createStorm(false);
        const camera = new PerspectiveCamera(62, 16 / 9, 0.2, 6000);
        camera.position.set(100, 5, 209);
        camera.lookAt(100, 2, 150);
        camera.updateMatrixWorld();

        storm.update(camera);
        storm.object.updateMatrixWorld(true);

        const scan = storm.object.getObjectByName("storm scan") as Mesh | undefined;
        expect(scan).toBeInstanceOf(Mesh);
        expect(scan!.position.toArray()).toEqual([0, 0, 0]);
        const worldPos = scan!.localToWorld(new Vector3(100, 2, 200));
        expect(worldPos.toArray()).toEqual([100, 2, 200]);
        expect(scan!.geometry.getAttribute("position").count).toBe(4);
        expect((scan!.material as { depthNode?: unknown }).depthNode ?? null).toBeNull();

        const prevPhase = shown.phase;
        const prevDelta = shown.delta;
        const prevStormX = shown.storm.x;
        const prevStormZ = shown.storm.z;
        const prevClosest = shown.closest;
        const prevSpan = scanUniforms.span.value;
        const prevStrength = scanUniforms.strength.value;
        try {
            shown.phase = RoundPhase.Storm;
            shown.delta = 0.05;
            shown.storm.x = 140;
            shown.storm.z = 200;
            shown.closest = {
                entity: 1,
                seat: 1,
                paint: 0,
                mode: CarMode.Ground,
                distance: 40,
                position: new Vector3(100, 0, 200),
                rotation: new Quaternion(),
            } as typeof shown.closest;
            stepScan();
            stepScan();
            expect(scanUniforms.span.value).toBeGreaterThan(20);
            expect(scanUniforms.strength.value).toBeGreaterThan(0);
        } finally {
            shown.phase = prevPhase;
            shown.delta = prevDelta;
            shown.storm.x = prevStormX;
            shown.storm.z = prevStormZ;
            shown.closest = prevClosest;
            scanUniforms.span.value = prevSpan;
            scanUniforms.strength.value = prevStrength;
        }
    });

    it.each([true, false])("builds storm front WGSL shader cleanly (isBare=%s)", (isBare) => {
        const mesh = createStorm(isBare).object.getObjectByName("storm front") as Mesh | undefined;
        expect(mesh).toBeInstanceOf(Mesh);
        const canvas = typeof document !== "undefined"
            ? document.createElement("canvas")
            : ({ width: 1, height: 1, style: {} } as unknown as HTMLCanvasElement);
        const r = new WebGPURenderer({ canvas }) as any;
        r.hasFeature = () => false;
        r.backend.renderer = r;
        const b = r.backend.createNodeBuilder(mesh, r);
        b.camera = new PerspectiveCamera(62, 16 / 9, 0.2, 6000);
        b.scene = new Scene();
        b.build();
        expect(typeof b.fragmentShader).toBe("string");
        expect(b.fragmentShader.length).toBeGreaterThan(0);
    });

    it("keeps the mirror environment RTT at or below 512x128", () => {
        const rt = round as unknown as { renderTarget?: { width: number; height: number }; texture?: { image?: { width?: number; height?: number } } };
        const width = rt.renderTarget?.width ?? rt.texture?.image?.width ?? 0;
        const height = rt.renderTarget?.height ?? rt.texture?.image?.height ?? 0;
        expect(width).toBeGreaterThan(0);
        expect(height).toBeGreaterThan(0);
        expect(width).toBeLessThanOrEqual(512);
        expect(height).toBeLessThanOrEqual(128);
    });

    it("updates skids drawRange from zero when drifting and clears on seed reset", () => {
        for (let i = 0; i < 12; i++) stepWarm(true);
        const prevSeed = shown.seed;
        const prevCars = shown.cars;
        try {
            shown.seed = prevSeed + 1;
            shown.cars = [];
            stepSkids();
            expect(skids.geometry.drawRange.count).toBe(0);
            expect(skids.visible).toBe(false);

            const car = {
                entity: 99,
                mode: CarMode.Ground,
                above: 0,
                isDrifting: true,
                slide: 0,
                yaw: 0,
                velocity: new Vector3(0, 0, -10),
                position: new Vector3(0, 0, 40),
            } as typeof shown.cars[number];
            shown.cars = [car];
            stepSkids();
            car.position.z = 39;
            stepSkids();
            expect(skids.visible).toBe(true);
            expect(skids.geometry.drawRange.count).toBeGreaterThanOrEqual(12);

            shown.seed = prevSeed + 2;
            shown.cars = [];
            stepSkids();
            expect(skids.geometry.drawRange.count).toBe(0);
        } finally {
            shown.seed = prevSeed;
            shown.cars = prevCars;
        }
    });

    it("uses circular cloud quads and low-poly non-casting lumps/tufts in soil effects", () => {
        const meshes = soil.children.filter((child): child is Mesh => child instanceof Mesh);
        // cloud and trail are non-InstancedMesh meshes using CircleGeometry(0.5, 8) (10 verts)
        const nonInstanced = meshes.filter((m) => !(m instanceof InstancedMesh));
        expect(nonInstanced.length).toBeGreaterThanOrEqual(2);
        for (const cloudMesh of nonInstanced) {
            expect(cloudMesh.geometry.getAttribute("position").count).toBeGreaterThan(4);
        }
        // lumps (420) and tufts (200) must not cast shadows; lumps use IcosahedronGeometry(1, 1) (80 tris)
        const instanced = meshes.filter((m): m is InstancedMesh => m instanceof InstancedMesh);
        const lumps = instanced.find((m) => m.instanceMatrix.count === 420);
        const tufts = instanced.find((m) => m.instanceMatrix.count === 200);
        expect(lumps).toBeDefined();
        expect(tufts).toBeDefined();
        expect(lumps!.castShadow).toBe(false);
        expect(tufts!.castShadow).toBe(false);
        const lumpsTris = lumps!.geometry.index ? lumps!.geometry.index.count / 3 : lumps!.geometry.getAttribute("position").count / 3;
        expect(lumpsTris).toBeLessThanOrEqual(80);
    });

    it("keeps instanced dirt clods non-casting and low-poly", () => {
        const clods = createClods();
        const meshes = clods.object.children.filter((c): c is Mesh => c instanceof Mesh);
        expect(meshes.length).toBe(2);
        for (const m of meshes) {
            expect(m.castShadow).toBe(false);
        }
        const triCounts = meshes.map((m) => (m.geometry.index ? m.geometry.index.count / 3 : m.geometry.getAttribute("position").count / 3)).sort((a, b) => a - b);
        expect(triCounts[0]).toBeLessThanOrEqual(20);
    });

    it("splits desktop land into 12 Early-Z ordered quadrants and culls behind the camera on update", () => {
        const land = createLand(false);
        const meshes = land.object.children.filter((c): c is Mesh => c instanceof Mesh);
        expect(meshes.length).toBe(12);
        for (const m of meshes) {
            expect(m.renderOrder).toBeGreaterThanOrEqual(10);
        }
        const camera = new PerspectiveCamera(62, 16 / 9, 0.2, 6000);
        camera.position.set(134, 5, 166);
        camera.lookAt(184, 5, 116);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        land.update(camera);
        expect(meshes.some((m) => m.visible)).toBe(true);
        expect(meshes.some((m) => !m.visible)).toBe(true);
        land.dispose();
    });
});
