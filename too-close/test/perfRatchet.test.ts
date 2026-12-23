import { describe, expect, it } from "vitest";
import { InstancedMesh, Mesh, PerspectiveCamera, Vector3 } from "three/webgpu";
import { round } from "../src/views/car/mirror";
import { skids } from "../src/views/effects/skid";
import { soil } from "../src/views/effects/soil";
import { createClods } from "../src/views/land/dirt";
import { createLand } from "../src/views/land/landView";
import { createStorm } from "../src/views/storm/stormView";

describe("rendering performance invariants", () => {
    it("keeps the world-space storm scan mesh at identity away from the origin", () => {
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

    it("starts skids with an empty drawRange", () => {
        expect(skids.geometry.drawRange.count).toBe(0);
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

    it("splits desktop land into 12 Early-Z ordered quadrants across 3 sheets", () => {
        const land = createLand(false);
        const meshes = land.object.children.filter((c): c is Mesh => c instanceof Mesh);
        expect(meshes.length).toBe(12);
        for (const m of meshes) {
            expect(m.renderOrder).toBeGreaterThanOrEqual(10);
        }
        land.dispose();
    });
});
