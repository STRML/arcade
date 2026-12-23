// @vitest-environment node
import { Vector3 } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { hornMost } from "../src/car/trucks";
import { shown, type ShownCar } from "../src/views/scene";
import { openHorns } from "./webAudio";

afterEach(() => void vi.unstubAllGlobals());

/** The driver's own truck and `others` near it, drawn sixty times a second. */
const open = (others = 0) => {
    const page = openHorns();
    const cars = Array.from({ length: others + 1 }, (_, seat) => ({ entity: seat + 1, seat, paint: seat, isMine: seat === 0, position: new Vector3(seat * 4, 0, 0), yaw: 0, honkedAt: -10, honkAge: 99, isHornHeld: false }) as unknown as ShownCar);
    Object.assign(shown, { cars, mine: cars[0] });
    let now = 0;
    return {
        ...page,
        cars,
        press(car: ShownCar) {
            Object.assign(car, { honkedAt: now, honkAge: 0, isHornHeld: true });
            page.horns.start(car, shown.mine!);
        },
        play(seconds: number, each: () => void = () => {}) {
            for (const end = now + seconds; now < end - 1e-9; ) {
                now += 1 / 60;
                page.sound.advance(1 / 60);
                for (const car of cars) car.honkAge = now - car.honkedAt;
                each();
                page.horns.step();
            }
        },
        readNow: () => now,
    };
};

it.each([
    ["a tap", 0.05],
    ["a hold", 2.5],
])("is silent again after %s", (_, held) => {
    const { cars, press, play, sound, readBegun } = open();
    press(cars[0]!);
    play(held);
    expect(sound.sources.size).toBeGreaterThan(0);
    cars[0]!.isHornHeld = false;
    play(1);
    expect(sound.sources.size).toBe(0);
    expect(readBegun()).toBe(1);
});

it("is silent after a truck that vanishes with its horn on", () => {
    const { cars, press, play, sound } = open(1);
    press(cars[1]!);
    play(1);
    expect(sound.sources.size).toBeGreaterThan(0);
    shown.cars = [cars[0]!];
    play(1);
    expect(sound.sources.size).toBe(0);
});

it("is silent by itself where no word ever comes that the key is up", () => {
    const { cars, press, play, sound } = open(1);
    for (const car of cars) press(car);
    play(hornMost + 2);
    expect(sound.sources.size).toBe(0);
});

it("sounds on through another seat, which the cars get as they line up again", () => {
    const { cars, press, play, sound, readBegun } = open(1);
    press(cars[0]!);
    play(1);
    [cars[0]!.seat, cars[1]!.seat] = [1, 0];
    play(1);
    expect(sound.sources.size).toBeGreaterThan(0);
    cars[0]!.isHornHeld = false;
    play(1);
    expect(sound.sources.size).toBe(0);
    expect(readBegun()).toBe(1);
});

it("sounds the driver's own that was pressed before the page's sound woke, whoever sounds theirs meanwhile", () => {
    const { cars, press, play, sound, readBegun } = open(1);
    sound.state = "suspended";
    press(cars[0]!);
    play(0.1);
    press(cars[1]!);
    cars[1]!.isHornHeld = false;
    play(0.1);
    expect(sound.sources.size).toBe(0);
    sound.state = "running";
    play(0.5);
    expect(readBegun()).toBe(1);
    expect(sound.sources.size).toBeGreaterThan(0);
    cars[0]!.isHornHeld = false;
    play(1);
    expect(sound.sources.size).toBe(0);
});
