import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makePlot, readPlot } from "../src/world/fields";
import { readHeight } from "../src/world/land";

const srcRoot = path.resolve(import.meta.dirname, "../src");
const readSrc = (rel: string) => readFileSync(path.join(srcRoot, rel), "utf8");

describe("performance regression ratchet", () => {
    it("disables unused engine shadow maps unconditionally on desktop and mobile", () => {
        const play = readSrc("scenes/Play.tsx");
        expect(play).toMatch(/farShadowMapSize:\s*0/);
        expect(play).toMatch(/cachedShadowMapSize:\s*0/);
        expect(play).not.toMatch(/pointer:\s*coarse[^;\n]*farShadowMapSize/);
    });

    it("keeps storm scan as a tight PlaneGeometry without custom depthNode", () => {
        const scan = readSrc("views/storm/scan.ts");
        expect(scan).toContain("PlaneGeometry");
        expect(scan).not.toContain("SphereGeometry");
        expect(scan).not.toMatch(/\.depthNode\s*=/);
    });

    it("gates soil furrow heave and keeps instanced dirt clods lightweight", () => {
        const soil = readSrc("views/land/soil.ts");
        expect(soil).toContain("readFurrowWhere");

        const dirt = readSrc("views/land/dirt.ts");
        expect(dirt).toMatch(/castShadow\s*=\s*false/);
        expect(dirt).toContain("IcosahedronGeometry(1, 0)");
    });

    it("keeps storm ray-march empty-space skips, lightweight shadows, and sky gating", () => {
        const atmo = readSrc("views/storm/atmosphere.ts");
        expect(atmo).toContain("makeFunnelShadow");
        expect(atmo).toContain("makeFunnelDepthOnly");
        expect(atmo).toContain("makeCeilingShadow");
        expect(atmo).toMatch(/If\(h\.lessThan\(46\)/);
        expect(atmo).toMatch(/If\(dir\.y\.greaterThan\(0\.005\)/);
        expect(atmo).toMatch(/If\(cover\.greaterThan\(0\.004\)/);
        expect(atmo).toMatch(/If\(clear\.greaterThan\(0\.06\)/);
        expect(atmo).toMatch(/If\(deckClear\.greaterThan\(0\.08\)/);
        expect(atmo).toContain("deckAxis");
    });

    it("keeps land explicit-gradient scan gating, Early-Z order, quadrants, road skip, and plain air", () => {
        const land = readSrc("views/land/landView.ts");
        expect(land).toContain("readGroundScanGrad");
        expect(land).toContain("readGroundDetailGrad");
        expect(land).toContain("notInteriorRoad");
        expect(land).toContain("quadsByLevel");
        expect(land).toContain("withPlainAir(material)");
        expect(land).toMatch(/level\s*\+\s*10/);
    });

    it("keeps grass table row gating and conditional row-crop finite differences", () => {
        const grass = readSrc("views/land/grassView.ts");
        expect(grass).toContain("sheetActive");
        expect(grass).toMatch(/If\(isActive\.greaterThan\(0\.5\)/);
        expect(grass).toContain("inward2");
        expect(grass).toMatch(/If\(isRows\.greaterThan\(0\.5\)/);
    });

    it("keeps car shader branch gating, shrunk mirror RTT, and per-vertex car air", () => {
        const mirror = readSrc("views/car/mirror.ts");
        const wideMatch = /const\s+wide\s*=\s*(\d+)/.exec(mirror);
        expect(wideMatch).not.toBeNull();
        expect(Number(wideMatch?.[1])).toBeLessThanOrEqual(512);
        expect(mirror).toContain("readMirrorSoft");

        const skin = readSrc("views/car/carSkin.ts");
        expect(skin).toMatch(/If\(bent\.dent\.greaterThan\(0\.005\)/);
        expect(skin).toContain("readFolds");
        expect(skin).toMatch(/If\(isPerson,/);
        expect(skin).toMatch(/If\(belly\.greaterThan\(0\.005\)/);
        expect(skin).toContain("readMirrorSoft");

        const cars = readSrc("views/car/carsView.ts");
        expect(cars).toContain("withPlainAir(material)");
        expect(cars).not.toContain("withAir(");
    });

    it("keeps soil cloud circular quads, plain air, low-poly non-casting lumps, and skid drawRange", () => {
        const fxSoil = readSrc("views/effects/soil.ts");
        expect(fxSoil).toContain("makeLump(1)");
        expect(fxSoil).not.toContain("makeLump(2)");
        expect(fxSoil).toContain("CircleGeometry(0.5, 8)");
        expect(fxSoil).toContain("readPlainAir(color, placed)");
        expect(fxSoil).toMatch(/const\s+lumps\s*=\s*makePieces\([^;]*,\s*false\)/);
        expect(fxSoil).toMatch(/const\s+tufts\s*=\s*makePieces\([^;]*,\s*false\)/);

        const skid = readSrc("views/effects/skid.ts");
        expect(skid).toContain("setDrawRange");
    });

    it("keeps prop straw, bark, and sky-reflection fetches gated", () => {
        const prop = readSrc("views/land/propMaterial.ts");
        expect(prop).toMatch(/If\(isHay\.greaterThan\(0\.5\)/);
        expect(prop).toMatch(/If\(isLeaf\.lessThan\(0\.5\)/);
        expect(prop).toMatch(/If\(reflectWeight\.greaterThan\(0\.005\)/);
    });

    it("keeps CPU terrain and field lookups fast", () => {
        const t0 = performance.now();
        let acc = 0;
        for (let i = 0; i < 50_000; i++) acc += readHeight(i * 0.37 - 400, i * 0.53 - 300);
        const plot = makePlot();
        for (let i = 0; i < 5_000; i++) {
            readPlot(i * 1.13 - 900, i * 0.79 - 600, plot);
            acc += plot.edge;
        }
        const elapsed = performance.now() - t0;
        expect(Number.isFinite(acc)).toBe(true);
        expect(elapsed).toBeLessThan(500);
    });
});
