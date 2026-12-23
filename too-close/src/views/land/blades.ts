import { forFilm } from "../film";
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from "three";
import { float, max, texture, vec2, vec4 } from "three/tsl";

//  Standing grass and crops, drawn once at load side by side on one sheet,
//  roots on its lower edge. Red is a blade's shade, green its own hue, blue
//  marks seed, alpha its cut.

export enum Blade {
    /** Fine soft leaves. */
    Grass = 0,
    /** Wild grass gone to seed. */
    Seeded = 1,
    Wheat = 2,
    /** A row of broad-leaved plants, for far off. */
    Broad = 3,
}
export const bladeKinds = 4;

const cell = 512;

function draw() {
    if (typeof document === "undefined") return undefined;
    const canvas = document.createElement("canvas");
    canvas.width = cell * bladeKinds;
    canvas.height = cell;
    const pen = canvas.getContext("2d");
    if (!pen) return undefined;
    let state = 977;
    const random = () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
    };
    const any = (spread: number) => (random() - 0.5) * 2 * spread;
    const paint = (shade: number, hue: number, seed = 0) => `rgb(${Math.max(1, Math.min(255, shade * 255))},${hue * 255},${seed * 255})`;
    pen.lineCap = "round";
    type Spot = readonly [number, number];
    /** A tapering leaf along a bow from `from` over `over` to `to`, its two
     *  halves lit apart. */
    const leaf = (from: Spot, over: Spot, to: Spot, wide: number, shade: number, hue: number, belly = 0.2) => {
        const at = (t: number): Spot => [(1 - t) ** 2 * from[0] + 2 * t * (1 - t) * over[0] + t * t * to[0], (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * over[1] + t * t * to[1]];
        const steps = 14;
        for (const half of [0, 1]) {
            pen.fillStyle = paint(shade * (half ? 1.16 : 0.9), hue);
            pen.beginPath();
            for (let step = 0; step <= steps * 2 + 1; step++) {
                const t = (step <= steps ? step : steps * 2 + 1 - step) / steps;
                const [x, y] = at(t);
                const [ax, ay] = at(Math.max(0, t - 0.02));
                const [bx, by] = at(Math.min(1, t + 0.02));
                const long = Math.hypot(bx - ax, by - ay) || 1;
                const w = wide * (t < belly ? 0.6 + (0.4 * t) / belly : Math.sqrt(1 - ((t - belly) / (1 - belly)) ** 1.6));
                //  The halves overlap by a hair, so no gap runs down the middle.
                const push = step <= steps ? (half ? -0.3 : -w) : half ? w : 0.3;
                const px = x - ((by - ay) / long) * push;
                const py = y + ((bx - ax) / long) * push;
                if (step === 0) pen.moveTo(px, py);
                else pen.lineTo(px, py);
            }
            pen.fill();
        }
    };
    const line = (points: readonly Spot[], wide: number, style: string) => {
        pen.strokeStyle = style;
        pen.lineWidth = wide;
        pen.beginPath();
        points.forEach(([x, y], index) => (index ? pen.lineTo(x, y) : pen.moveTo(x, y)));
        pen.stroke();
    };
    const grass = (count: number, low: number, high: number) => {
        for (let each = 0; each < count; each++) {
            const share = each / count;
            const x = cell * (0.1 + random() * 0.8);
            const tall = cell * (low + (high - low) * random()) * (1.08 - share * 0.3);
            const swing = any(cell * 0.2);
            const tip = Math.max(8, Math.min(cell - 8, x + swing));
            leaf([x, cell + 4], [x + swing * 0.15, cell - tall * 0.72], [tip, cell - tall * (1 - Math.abs(swing / cell) * 0.55)], 1.9 + random() * 1.5, 0.26 + share * 0.34 + any(0.09), random());
        }
    };
    for (let kind = 0; kind < bladeKinds; kind++) {
        pen.save();
        pen.beginPath();
        pen.rect(kind * cell, 0, cell, cell);
        pen.clip();
        pen.translate(kind * cell, 0);
        if (kind === Blade.Grass) grass(150, 0.4, 0.97);
        if (kind === Blade.Seeded) {
            grass(80, 0.3, 0.74);
            for (let each = 0; each < 17; each++) {
                const x = cell * (0.12 + random() * 0.76);
                const tall = cell * (0.76 + random() * 0.2);
                const swing = any(cell * 0.09);
                const hue = random();
                const at = (t: number): Spot => [x + swing * t * t, cell - tall * t];
                line([0, 0.25, 0.5, 0.75, 1].map(at), 1.7, paint(0.42, hue));
                //  A loose plume that hangs over the way it leans: even twigs to
                //  both sides would make a fern of it.
                const lean = swing < 0 ? -1 : 1;
                for (let twig = 0; twig < 26; twig++) {
                    const t = 0.7 + random() * 0.3;
                    const [px, py] = at(t);
                    const long = (7 + random() * 17) * (1.15 - Math.abs(t - 0.8) * 2.8);
                    const side = random() < 0.74 ? lean : -lean;
                    const ex = px + side * long * (0.3 + random() * 0.35);
                    const ey = py - long * (0.75 - random() * 0.95);
                    line([[px, py], [ex, ey]], 0.9, paint(0.45, hue, 0.8));
                    pen.fillStyle = paint(0.42 + random() * 0.3, hue, 1);
                    for (let grain = 0; grain < 4; grain++) {
                        const u = 0.4 + grain * 0.2;
                        pen.beginPath();
                        pen.ellipse(px + (ex - px) * u + any(1.5), py + (ey - py) * u + any(1.5), 1.15, 2.7, side * 0.35, 0, 6.3);
                        pen.fill();
                    }
                }
            }
        }
        if (kind === Blade.Wheat) {
            for (let each = 0; each < 46; each++) {
                const share = each / 46;
                const x = cell * (0.1 + random() * 0.8);
                const tall = cell * (0.52 + random() * 0.36) * (1.06 - share * 0.14);
                const swing = any(cell * 0.07);
                const hue = random();
                const shade = 0.2 + share * 0.34 + any(0.08);
                const at = (t: number): Spot => [x + swing * t * t, cell - tall * t];
                line([0, 0.3, 0.6, 1].map(at), 2.3, paint(shade * 0.92, hue));
                if (each % 2 === 0) {
                    const t = 0.25 + random() * 0.45;
                    const [px, py] = at(t);
                    const way = random() < 0.5 ? -1 : 1;
                    leaf([px, py], [px + way * 22, py - 62], [Math.max(6, Math.min(cell - 6, px + way * (46 + random() * 30))), py - 22 + any(24)], 2.4, shade, hue);
                }
                //  The ear nods the way the stalk leans, its beard beyond it.
                const nod = Math.sign(swing || 1) * (0.12 + random() * 0.5);
                let [ex, ey] = at(1);
                for (let grain = 0; grain < 9; grain++) {
                    const turn = nod * (grain / 9);
                    ex += Math.sin(turn) * 6.4;
                    ey -= Math.cos(turn) * 6.4;
                    for (const side of [-1, 1]) {
                        const out = turn + side * 0.34;
                        line([[ex + side * 2, ey], [ex + side * 2 + Math.sin(out) * (32 - grain), ey - Math.cos(out) * (32 - grain)]], 0.8, paint(shade * 1.18, hue, 0.75));
                        pen.fillStyle = paint(shade * (side > 0 ? 1.32 : 1.02), hue, 1);
                        pen.beginPath();
                        pen.ellipse(ex + side * 2.3 * Math.cos(turn), ey + side * 2.3 * Math.sin(turn), 2.5, 4.9, turn + side * 0.3, 0, 6.3);
                        pen.fill();
                    }
                }
            }
        }
        if (kind === Blade.Broad)
            for (let each = 0; each < 34; each++) {
                const share = each / 34;
                const x = cell * (0.16 + random() * 0.68);
                const y = cell * (1 - (0.12 + 0.55 * share + random() * 0.12));
                const way = random() < 0.5 ? -1 : 1;
                const long = cell * (0.16 + random() * 0.12);
                const to = Math.max(8, Math.min(cell - 8, x + way * long));
                line([[x, cell], [x, y]], 5, paint(0.2 + share * 0.15, 0.4));
                leaf([x, y], [x + way * long * 0.45, y - cell * (0.2 + random() * 0.1)], [to, y - any(cell * 0.06)], 7 + random() * 6, 0.22 + share * 0.36 + any(0.07), random(), 0.34);
            }
        pen.restore();
    }
    return canvas;
}

const canvas = draw();
const sheet = new CanvasTexture((canvas ?? { width: 1, height: 1 }) as HTMLCanvasElement);
sheet.colorSpace = NoColorSpace;
sheet.magFilter = LinearFilter;
sheet.minFilter = LinearMipmapLinearFilter;
sheet.generateMipmaps = true;
sheet.anisotropy = forFilm(16, 4);
sheet.premultiplyAlpha = false;
sheet.flipY = false;
sheet.needsUpdate = canvas !== undefined;

/** The sheet at `across` 0 to 1 over one kind and `up` from its root. What is
 *  cut away is black, so the rest is given back its own strength. */
export const readBlades = (kind: any, across: any, up: any): any => {
    const held = (texture(sheet, (vec2 as any)(kind.add(across.mul(0.98).add(0.01)).div(bladeKinds), float(1).sub(up))) as any).toVar();
    return vec4(held.rgb.div(max(held.a, 0.04)), held.a);
};
