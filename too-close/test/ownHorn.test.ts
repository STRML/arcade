// @vitest-environment node
import { holdInput, readGameSeconds, requirePlayerId, sendCommand, setTrait } from "@spawnite/engine/core";
import { StallDirection, startTestRoom, type TestPage, type TestRoom } from "@spawnite/room/testing";
import { expect, it, onTestFinished, vi } from "vitest";
import { driving } from "../src/car/inputs";
import { hornMost } from "../src/car/trucks";
import { game } from "../src/game";
import { findRound, readySeconds, RoundPhase, RoundTrait, stormSeconds } from "../src/round/roundRecord";
import { rounds } from "../src/round/rounds";
import { stepCarEffects } from "../src/views/effects/carEffects";
import { ChaseEvent, hear } from "../src/views/events";
import { shown, stepShown } from "../src/views/scene";
import { openHorns } from "./webAudio";

const { horn } = driving.inputs;
const picture = 1 / 60;

/** Ada's page drawn through a storm, with each start and end of her own horn there. */
const drive = async (link: { latencyMilliseconds: number; jitterMilliseconds?: number }) => {
    const room = await startTestRoom({ game, privateRoom: { leaderPlayerId: requirePlayerId("Ada") } });
    onTestFinished(() => room.close());
    const ada = await room.joinPage({ name: "Ada", link });
    await room.playUntil(sendCommand(ada.world, rounds.commands.start, {}));
    await room.play(readySeconds + 1);
    const { sound, horns, readBegun } = openHorns();
    onTestFinished(() => void vi.unstubAllGlobals());
    let now = 0;
    let isSounding = false;
    const starts: number[] = [];
    const ends: number[] = [];
    onTestFinished(
        hear(({ kind, seat }) => {
            if (kind !== ChaseEvent.Honked || seat !== shown.mine?.seat) return;
            horns.start(shown.mine!, shown.mine!);
            starts.push(now);
            isSounding = true;
        }),
    );
    const play = async (seconds: number) => {
        for (const end = now + seconds; now < end - 1e-6; ) {
            await room.play(picture);
            now += picture;
            stepShown(ada.world, picture);
            stepCarEffects();
            sound.advance(picture);
            horns.step();
            if (isSounding && !shown.mine?.isHornHeld) {
                ends.push(now);
                isSounding = false;
            }
        }
    };
    await play(0.5);
    return { room, ada, play, starts, ends, sound, readBegun, readNow: () => now };
};
const press = async ({ ada, play }: { ada: TestPage; play: (seconds: number) => Promise<void> }, seconds: number) => {
    holdInput(ada, horn, true);
    await play(seconds);
    holdInput(ada, horn, false);
};
/** Two pictures and a step of the room. */
const atOnce = 0.07;

it.each([{ latencyMilliseconds: 80 }, { latencyMilliseconds: 250, jitterMilliseconds: 25 }])(
    "sounds the driver's own horn as it is pressed and let go, and once a press, over $latencyMilliseconds ms",
    async (link) => {
        const page = await drive(link);
        const { play, starts, ends, readNow } = page;
        //  The first is let go before the room can have answered.
        const held = [0.05, 1, 0.1, 2];
        const downs: number[] = [];
        for (const seconds of held) {
            downs.push(readNow());
            await press(page, seconds);
            await play(1);
        }
        expect(starts).toHaveLength(held.length);
        expect(ends).toHaveLength(held.length);
        for (const [index, seconds] of held.entries()) {
            expect(starts[index]! - downs[index]!).toBeLessThan(atOnce);
            expect(Math.abs(ends[index]! - downs[index]! - seconds)).toBeLessThan(atOnce);
        }
    },
);

it("ends the driver's own horn after six seconds, and rests it between two presses, as the room does", async () => {
    const page = await drive({ latencyMilliseconds: 80 });
    const { play, starts, ends } = page;
    await press(page, hornMost + 1);
    await play(1);
    expect(starts).toHaveLength(1);
    expect(ends[0]! - starts[0]!).toBeCloseTo(hornMost, 1);
    await press(page, 0.05);
    await play(0.05);
    await press(page, 1);
    await play(1);
    expect(starts).toHaveLength(3);
    expect(starts[2]! - starts[1]!).toBeGreaterThan(0.3);
    expect(starts[2]! - starts[1]!).toBeLessThan(0.4);
});

it.each([0.1, 1.5])("sounds one press of %s s once and whole where the room hears of it 0.3 s late", async (held) => {
    const page = await drive({ latencyMilliseconds: 80 });
    const { ada, play, starts, ends, readNow } = page;
    ada.stallLink(0.3, { direction: StallDirection.ToRoom });
    const down = readNow();
    await press(page, held);
    await play(1.5);
    expect(starts).toEqual([expect.closeTo(down, 1)]);
    expect(ends).toHaveLength(1);
    expect(Math.abs(ends[0]! - down - held)).toBeLessThan(atOnce);
});

it.each([0.45, 0.7, 1.2])("sounds a held horn in one piece where the way to the room stalls for %s s", async (stall) => {
    const page = await drive({ latencyMilliseconds: 80 });
    const { ada, play, sound, readBegun } = page;
    ada.stallLink(stall, { direction: StallDirection.ToRoom });
    await press(page, 2);
    expect(sound.sources.size).toBeGreaterThan(0);
    await play(1.5);
    expect(readBegun()).toBe(1);
    expect(sound.sources.size).toBe(0);
});

it("is silent some seconds after the round's end, with the key still down", async () => {
    const page = await drive({ latencyMilliseconds: 80 });
    const { room, ada, play, sound, readBegun } = page;
    await room.runAuthoritativeSystem((step) => setTrait(step, findRound(step.world)!, RoundTrait, { startedAt: readGameSeconds(step) - stormSeconds + 1 }));
    holdInput(ada, horn, true);
    await play(0.5);
    expect(sound.sources.size).toBeGreaterThan(0);
    await play(hornMost + 1);
    expect(shown.phase).toBe(RoundPhase.Over);
    expect(sound.sources.size).toBe(0);
    expect(readBegun()).toBe(1);
});
