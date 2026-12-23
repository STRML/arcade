// @vitest-environment node
import { appendFileSync } from "node:fs";
import { holdInput, requirePlayerId, sendCommand } from "@spawnite/engine/core";
import { startTestRoom } from "@spawnite/room/testing";
import { expect, it, onTestFinished } from "vitest";
import { readDepth } from "../src/car/bodies";
import { CarTrait } from "../src/car/car";
import { CarMode } from "../src/car/drive";
import { driving } from "../src/car/inputs";
import { game } from "../src/game";
import { rounds } from "../src/round/rounds";
import { shown, stepShown } from "../src/views/scene";

interface Stand { x: number; y: number; z: number; yaw: number; mode: number; key: unknown }

/** Every pair on the ground that stands in each other: how deep, how long. */
function watch() {
    const runs = new Map<string, number>();
    const seen = { meetings: 0, deepest: 0, longest: 0, steps: 0 };
    return Object.assign(seen, {
        look(cars: Stand[], line: number) {
            seen.steps++;
            for (const [i, a] of cars.entries())
                for (const [j, b] of cars.entries()) {
                    if (j <= i) continue;
                    const key = `${a.key} ${b.key}`;
                    const depth = a.mode === CarMode.Ground && b.mode === CarMode.Ground ? readDepth(a, b) : 0;
                    seen.deepest = Math.max(seen.deepest, depth);
                    if (depth <= line) {
                        runs.delete(key);
                        continue;
                    }
                    const run = (runs.get(key) ?? 0) + 1;
                    runs.set(key, run);
                    if (run === 1) seen.meetings++;
                    seen.longest = Math.max(seen.longest, run);
                }
        },
    });
}

/** The least gap between the two cars of each blow in its first three pictures. */
function watchBlows() {
    const open = new Map<number, { index: number; left: number }>();
    const gaps: number[] = [];
    return {
        gaps,
        look() {
            for (const hit of shown.cars) {
                if (hit.blowAge === 0 && !open.get(hit.seat)?.left) open.set(hit.seat, { index: gaps.push(99) - 1, left: 3 });
                const blow = open.get(hit.seat);
                const by = shown.cars.find((car) => car.seat === hit.shovedBy);
                if (!blow?.left || !by) continue;
                blow.left--;
                const gap = -readDepth({ ...pick(by), ...by.position }, { ...pick(hit), ...hit.position });
                gaps[blow.index] = Math.min(gaps[blow.index]!, gap);
            }
        },
    };
}

/** A driver who stays in the pack: after the nearest rival, or the storm. */
function steerToPack() {
    const { mine, cars, storm } = shown;
    if (!mine) return 0;
    const far = (car: (typeof cars)[number]) => car.position.distanceTo(mine.position);
    const near = cars.filter((car) => !car.isMine && car.mode === CarMode.Ground).sort((a, b) => far(a) - far(b))[0];
    const to = near && far(near) < 60 ? near.position.clone().addScaledVector(near.velocity, 0.4) : storm;
    const off = Math.atan2(mine.position.x - to.x, mine.position.z - to.z) - mine.yaw;
    return Math.max(-1, Math.min(1, -Math.atan2(Math.sin(off), Math.cos(off)) * 2.6));
}

it("keeps every two trucks out of each other, in the room and as a page draws them", { timeout: 60_000 }, async () => {
    const room = await startTestRoom({ game, privateRoom: { leaderPlayerId: requirePlayerId("Ada") } });
    onTestFinished(() => room.close());
    const ada = await room.joinPage({ name: "Ada" });
    await room.playUntil(sendCommand(ada.world, rounds.commands.start, {}));
    const inRoom = watch();
    const drawn = watch();
    const blows = watchBlows();
    const seconds = Number(process.env.SECONDS ?? 25);
    holdInput(ada, driving.inputs.throttle, 1);
    for (let tick = 0; tick < seconds * 60; tick++) {
        holdInput(ada, driving.inputs.steer, steerToPack());
        await room.play(1 / 60);
        inRoom.look(room.world.query(CarTrait).map((entity) => ({ ...entity.get(CarTrait)!.position, ...pick(entity.get(CarTrait)!), key: entity })), 0.05);
        stepShown(ada.world, 1 / 60);
        blows.look();
        drawn.look(shown.cars.map((car) => ({ ...car.position, ...pick(car), key: car.seat })), 0.05);
    }
    if (process.env.SECONDS) appendFileSync(".work/apart.txt", `${JSON.stringify({ inRoom, drawn, clock: shown.stormClock })}\n`);
    expect(shown.cars).toHaveLength(8);
    //  A deep meeting parts over a few steps, so nobody jumps.
    expect(inRoom.longest).toBeLessThan(30);
    expect(inRoom.meetings).toBeLessThan(4);
    expect(drawn.deepest).toBeLessThan(0.05);
    //  Sparks fly from two bodies that touch.
    expect(blows.gaps.filter((gap) => gap > 0.3).length).toBeLessThanOrEqual(1);
});

it("shows every truck where it is soon after a page was left alone", { timeout: 30_000 }, async () => {
    const room = await startTestRoom({ game, privateRoom: { leaderPlayerId: requirePlayerId("Ada") } });
    onTestFinished(() => room.close());
    const ada = await room.joinPage({ name: "Ada" });
    await room.playUntil(sendCommand(ada.world, rounds.commands.start, {}));
    holdInput(ada, driving.inputs.throttle, 1);
    /** Metres between where the farthest truck is drawn and where the page's world has it. */
    const farthest = () => {
        const places = ada.world.query(CarTrait).map((entity) => entity.get(CarTrait)!);
        return Math.max(...shown.cars.map((car) => Math.min(...places.map(({ position }) => Math.hypot(position.x - car.position.x, position.z - car.position.z)))));
    };
    //  Twelve seconds pass, with a picture only every half second.
    for (let each = 0; each < 24; each++) {
        await room.play(0.5);
        stepShown(ada.world, 1 / 60);
    }
    const gaps: number[] = [];
    for (let tick = 0; tick < 16; tick++) {
        gaps.push(farthest());
        await room.play(1 / 60);
        stepShown(ada.world, 1 / 60);
    }
    //  A page draws ahead of its last word, by some 5 metres at full speed.
    expect(gaps[15]!).toBeLessThan(8);
});

const pick = ({ yaw, mode }: { yaw: number; mode: number }) => ({ yaw, mode });
