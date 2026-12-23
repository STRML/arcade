import { QualityLevel } from "@spawnite/engine";
import { expect, it } from "vitest";
import { pickStart, readFirst } from "../src/views/level";

it("starts a card on a common screen in the middle, every other computer a rung lower, and none on a phone's", () => {
    expect([2.1, 3.7, 5.9, 8.3].map((dots) => pickStart(dots, true))).toEqual([2, 1, 1, 1]);
    expect([2.1, 3.7, 5.9, 8.3].map((dots) => pickStart(dots, false))).toEqual([1, 1, 1, 1]);
});

it("the game's own drawing begins at the level the engine began at", () => {
    const first = (active: QualityLevel, isTouch = false) => readFirst({ held: undefined, active, isTouch });
    expect([QualityLevel.Minimum, QualityLevel.Low, QualityLevel.Medium, QualityLevel.High].map((level) => first(level))).toEqual([0, 1, 2, 2]);
    expect(first(QualityLevel.Medium, true)).toBe(0);
});
