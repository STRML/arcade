// @vitest-environment node
import { expect, it } from "vitest";
import { pickDropped, readEase, readHornPitch, readRelease } from "../src/views/sound/horns";

const paints = Array.from({ length: 12 }, (_, paint) => readHornPitch(paint));

it("ends a tap where the short horn's own fade is, however short it was", () => {
    for (const rate of paints)
        for (const held of [0, 0.05, 0.12, 0.2]) expect(readRelease({ join: 10 + 0.26 / rate, at: 10 + held, rate })).toEqual({ isTap: true, endsAt: 10 + 0.26 / rate });
});

it("ends a held horn on the next turn of its two notes, two turns in at the least", () => {
    for (const rate of paints) {
        const join = 10 + 0.26 / rate;
        const turn = 1.92 / (131 * rate);
        expect(readRelease({ join, at: join + 0.0001, rate }).endsAt).toBeCloseTo(join + 2 * turn, 9);
        for (const held of [0.5, 1, 4.9]) {
            const { isTap, endsAt } = readRelease({ join, at: join + held, rate });
            expect(isTap).toBe(false);
            expect(endsAt - join - held).toBeGreaterThanOrEqual(-1e-9);
            expect(endsAt - join - held).toBeLessThan(0.018);
            const turns = (endsAt - join) / turn;
            expect(Math.abs(turns - Math.round(turns))).toBeLessThan(1e-6);
        }
    }
});

it("eases a long horn down by three decibels", () => {
    expect([0, 1.5].map(readEase)).toEqual([1, 1]);
    expect(20 * Math.log10(readEase(3))).toBeCloseTo(-1.5, 5);
    expect([4.5, 6].map((held) => 20 * Math.log10(readEase(held)))).toEqual([expect.closeTo(-3, 5), expect.closeTo(-3, 5)]);
});

it("lets three horns sound: the farthest gives way, and never the driver's own", () => {
    const [mine, near, mid, far] = [{ isMine: true, distance: 0 }, { isMine: false, distance: 5 }, { isMine: false, distance: 20 }, { isMine: false, distance: 60 }];
    expect(pickDropped([near, mid, far])).toBeUndefined();
    expect(pickDropped([near, far, mid, mine])).toBe(far);
    expect(pickDropped([mine, near, mid, far])).toBe(far);
    //  Its own, though it is the farthest from where the ear is.
    expect(pickDropped([near, mid, near, { isMine: true, distance: 99 }])).toBe(mid);
});
