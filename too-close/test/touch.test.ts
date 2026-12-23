// @vitest-environment node
import { QualityLevel } from "@spawnite/engine";
import { Vector3 } from "three";
import { expect, it } from "vitest";
import { CarMode } from "../src/car/drive";
import { readPedal } from "../src/hud/byFinger";
import { readSlamSide } from "../src/views/duel";
import { leastShare, readFirst, readRatio } from "../src/views/level";
import type { ShownCar } from "../src/views/scene";

const car = (x: number, z: number, more: Partial<ShownCar> = {}) => ({ position: new Vector3(x, 0, z), yaw: 0, mode: CarMode.Ground, ...more }) as ShownCar;

it("drives by itself, and brakes only on a stick pulled well back", () => {
    expect(readPedal({ x: 0, y: 0 })).toBe(1);
    expect(readPedal({ x: -1, y: 0 })).toBe(1);
    expect(readPedal({ x: 0.2, y: 0.9 })).toBe(1);
    expect(readPedal({ x: 0, y: -0.3 })).toBe(1);
    expect(readPedal({ x: 0, y: -1 })).toBe(-1);
    //  A thumb hard over that sags a little still only steers.
    expect(readPedal({ x: -0.8, y: -0.6 })).toBe(1);
});

it("slams to the side of the rival beside it", () => {
    //  A car at yaw 0 drives toward -z, with +x on its right.
    const mine = car(0, 0);
    expect(readSlamSide(mine, [mine, car(4, 0)])).toBe(1);
    expect(readSlamSide(mine, [mine, car(-4, 1)])).toBe(-1);
    //  One alongside comes before one closer by but dead ahead.
    expect(readSlamSide(mine, [mine, car(1.2, -4.8), car(-4.6, 0)])).toBe(-1);
    //  Turned round, its right is the other way.
    const back = car(0, 0, { yaw: Math.PI });
    expect(readSlamSide(back, [back, car(4, 0)])).toBe(-1);
    //  Who is up in the wind is nobody to hit.
    expect(readSlamSide(mine, [mine, car(-3, 0, { mode: CarMode.Lifted }), car(9, 0)])).toBe(1);
    //  Alone there is still a side.
    expect(readSlamSide(mine, [mine])).toBe(1);
});

it("begins a phone on the plainest, and a computer at the level the engine began at", () => {
    expect(readFirst({ held: undefined, active: QualityLevel.Low, isTouch: true })).toBe(0);
    expect(readFirst({ held: undefined, active: QualityLevel.Minimum, isTouch: true })).toBe(0);
    expect(readFirst({ held: undefined, active: QualityLevel.Low, isTouch: false })).toBe(1);
    expect(readFirst({ held: 3, active: QualityLevel.Low, isTouch: true })).toBe(3);
});

it("never draws a phone's picture under 540 lines", () => {
    for (const short of [320, 360, 393, 430, 590, 800]) {
        const least = readRatio(QualityLevel.Minimum, short) * short * leastShare;
        expect(least).toBeGreaterThan(530);
        expect(least).toBeLessThan(550);
    }
});
