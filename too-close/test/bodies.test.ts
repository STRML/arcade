import { expect, it } from "vitest";
import { halfLong, halfWide, makeBody, partBodies, readDepth, type Body } from "../src/car/bodies";
import { CarMode } from "../src/car/drive";

const seconds = 1 / 60;
const body = (put: Partial<Body>): Body => ({ ...makeBody(), ...put });

/** Whether any point of one car lies in another, `shy` metres in from its
 *  sides: found by points, not by the solver's own measure. */
function isInside(bodies: Body[], shy: number) {
    for (const a of bodies)
        for (const b of bodies) {
            if (a === b) continue;
            for (let i = -10; i <= 10; i++)
                for (let j = -10; j <= 10; j++) {
                    const along = (i / 10) * halfLong;
                    const across = (j / 10) * halfWide;
                    const x = a.x - Math.sin(a.yaw) * along + Math.cos(a.yaw) * across - b.x;
                    const z = a.z - Math.cos(a.yaw) * along - Math.sin(a.yaw) * across - b.z;
                    const deepAlong = halfLong - Math.abs(-x * Math.sin(b.yaw) - z * Math.cos(b.yaw));
                    const deepAcross = halfWide - Math.abs(x * Math.cos(b.yaw) - z * Math.sin(b.yaw));
                    if (Math.min(deepAlong, deepAcross) > shy) return true;
                }
        }
    return false;
}

it("measures how deep two cars stand in each other", () => {
    const at = (x: number, z: number, yaw = 0) => ({ x, z, yaw });
    expect(readDepth(at(1.7, 0), at(0, 0))).toBeCloseTo(0.2);
    expect(readDepth(at(0, 4), at(0, 0))).toBeCloseTo(0.4);
    expect(readDepth(at(0, 3, Math.PI / 2), at(0, 0))).toBeCloseTo(0.15);
    expect(readDepth(at(3, 0), at(0, 0))).toBeCloseTo(-1.1);
});

it("parts a pack of four from any muddle a hand's breadth a step, and leaves it still", () => {
    for (let seed = 1; seed < 40; seed++) {
        const roll = (n: number) => ((Math.sin(seed * 91.7 + n * 47.3) * 43758.5) % 1) * 2;
        const pack = [0, 1, 2, 3].map((n) => body({ x: roll(n), z: roll(n + 9) * 2, yaw: roll(n + 20) }));
        for (let step = 0; step < 60; step++) {
            const was = pack.map(({ x, z }) => [x, z]);
            partBodies(pack, 4, seconds);
            for (const [n, { x, z }] of pack.entries()) expect(Math.hypot(x - was[n]![0]!, z - was[n]![1]!)).toBeLessThan(0.08);
        }
        expect(isInside(pack, 0.05), `muddle ${seed}`).toBe(false);
        const was = pack.map(({ x, z }) => [x, z]);
        partBodies(pack, 4, seconds);
        for (const [n, { x, z, vx, vz }] of pack.entries()) {
            expect(Math.hypot(x - was[n]![0]!, z - was[n]![1]!)).toBeLessThan(0.05);
            expect(Math.hypot(vx, vz)).toBe(0);
        }
    }
});

it("trades the speed of a blow and throws nobody", () => {
    const fast = body({ x: -1.85, vx: 10, vz: -20 });
    const slow = body({ vz: -20 });
    partBodies([fast, slow], 2, seconds);
    expect(fast.vx).toBeCloseTo(4.5);
    expect(slow.vx).toBeCloseTo(5.5);
    expect(fast.vz).toBeCloseTo(-20);
    expect(isInside([fast, slow], 0.01)).toBe(false);
});

it("turns a car knocked on its nose away from the blow", () => {
    const hit = body({});
    partBodies([hit, body({ x: 1.85, z: -2.6, vx: -6 })], 2, seconds);
    //  From its right at the nose: round to its left.
    expect(hit.yawRate).toBeGreaterThan(0.1);
});

it("lands a falling car beside the one below", () => {
    const below = body({});
    const falls = body({ x: 0.4, y: 14, vy: 0, mode: CarMode.Air });
    while (falls.y > 0) {
        const was = falls.x;
        partBodies([falls, below], 2, seconds);
        expect(Math.abs(falls.x - was)).toBeLessThan(0.08);
        falls.vy -= 21 * seconds;
        falls.y += falls.vy * seconds;
        if (falls.y < 1.35) expect(isInside([falls, below], 0.05)).toBe(false);
    }
    expect(below).toMatchObject({ x: 0, z: 0 });
});

it("sends two trucks that lean too long apart, once", () => {
    const pair = [body({ x: -0.94 }), body({ x: 0.94 })];
    let pushes = 0;
    for (let step = 0; step < 150; step++) {
        pair[0]!.x = -0.94;
        pair[1]!.x = 0.94;
        pair[0]!.vx = 0.2;
        pair[1]!.vx = -0.2;
        partBodies(pair, 2, seconds);
        if (pair[1]!.vx > 2) pushes++;
    }
    expect(pushes).toBe(1);
});
