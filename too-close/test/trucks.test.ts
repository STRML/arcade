// @vitest-environment node
import { holdInput, readControlled, readGameSeconds, requirePlayerId, sendCommand, setTrait, type World } from "@spawnite/engine/core";
import { startTestRoom, type TestPage, type TestRoom } from "@spawnite/room/testing";
import { expect, it, onTestFinished } from "vitest";
import { CarTrait } from "../src/car/car";
import { driving } from "../src/car/inputs";
import { trucks } from "../src/car/trucks";
import { game } from "../src/game";
import { findRound, Line, lineSeconds, readMyPaint, readySeconds, RoundPhase, RoundTrait, StandingTrait } from "../src/round/roundRecord";
import { rounds } from "../src/round/rounds";
import { paints } from "../src/views/car/paints";

const open = async () => {
    const room = await startTestRoom({ game, privateRoom: { leaderPlayerId: requirePlayerId("Ada") } });
    onTestFinished(() => room.close());
    return room;
};
const { throttle, steer, drift, horn } = driving.inputs;
const roundOf = (world: World) => findRound(world)!.get(RoundTrait)!;
const paintsOf = (world: World) => world.query(StandingTrait).map((car) => car.get(StandingTrait)!.paint);
const carOf = (room: TestRoom, page: TestPage) => readControlled(room.world, page.player, CarTrait)[0]!;
const standingOf = (room: TestRoom, page: TestPage) => carOf(room, page).get(StandingTrait)!;
const placeOf = (room: TestRoom, page: TestPage) => {
    const { position, yaw } = carOf(room, page).get(CarTrait)!;
    return [position.x, position.z, yaw];
};
const choose = async (room: TestRoom, page: TestPage, step: number) => await room.playUntil(sendCommand(page.world, trucks.commands.chooseTruck, { step }));
const start = async (room: TestRoom, page: TestPage) => {
    await room.playUntil(sendCommand(page.world, rounds.commands.start, {}));
    await room.play(0.3);
};
const tap = async (room: TestRoom, page: TestPage, input: typeof horn) => {
    holdInput(page, input, true);
    await room.play(0.05);
    holdInput(page, input, false);
    await room.play(0.05);
};

it("changes a truck on the line to the next one nobody has, and keeps it", async () => {
    const room = await open();
    const [ada, bea] = await room.joinPages([{ name: "Ada" }, { name: "Bea" }]);
    await room.play(0.5);
    //  Which of the first two is whose is the order they came in.
    await room.playUntil(sendCommand(ada.world, trucks.commands.keepTruck, { paint: 5 }));
    await room.playUntil(sendCommand(bea.world, trucks.commands.keepTruck, { paint: 1 }));
    await room.playUntil(sendCommand(ada.world, trucks.commands.keepTruck, { paint: 0 }));
    const stood = placeOf(room, ada);

    //  Past Bea's, and round to the last one the other way.
    expect(await choose(room, ada, 1)).toMatchObject({ status: "accepted" });
    await room.play(0.3);
    expect(readMyPaint(ada.world)).toBe(2);
    await choose(room, ada, -1);
    await choose(room, ada, -1);
    await room.play(0.3);
    expect(readMyPaint(ada.world)).toBe(paints.length - 1);
    expect(placeOf(room, ada)).toEqual(stood);

    //  The keys that steer choose here, once a press.
    holdInput(bea, steer, 1);
    await room.play(1);
    holdInput(bea, steer, 0);
    await room.play(0.1);
    expect(readMyPaint(bea.world)).toBe(2);

    await start(room, ada);
    await room.play(1);
    const worn = paintsOf(room.world);
    expect(new Set(worn).size).toBe(8);
    expect([standingOf(room, ada).paint, standingOf(room, bea).paint]).toEqual([paints.length - 1, 2]);
    //  The count has begun: no more of it.
    expect(await choose(room, ada, 1)).toMatchObject({ status: "refused", reason: "round-running" });
    holdInput(bea, steer, -1);
    await room.play(readySeconds);
    expect(roundOf(room.world).phase).toBe(RoundPhase.Storm);
    expect(paintsOf(room.world)).toEqual(worn);
});

it("takes a truck along to another room while nobody there has it", async () => {
    const room = await open();
    const [ada, bea] = await room.joinPages([{ name: "Ada" }, { name: "Bea" }]);
    const keep = async (page: TestPage, paint: number) => await room.playUntil(sendCommand(page.world, trucks.commands.keepTruck, { paint }));
    expect(await keep(ada, 7)).toMatchObject({ status: "accepted" });
    expect(await keep(bea, 7)).toMatchObject({ status: "refused", reason: "taken" });
    expect(standingOf(room, ada).paint).toBe(7);
    expect(standingOf(room, bea).paint).toBeLessThan(2);
});

it("sounds a horn on the line with Space, anywhere with H, three times a second at most", async () => {
    const room = await open();
    const [ada, bea] = await room.joinPages([{ name: "Ada" }, { name: "Bea" }]);
    await room.play(0.5);
    const heard = () => bea.world.query(StandingTrait).map((car) => car.get(StandingTrait)!).find((car) => car.name === "Ada")!.honkedAt;
    expect(heard()).toBeLessThan(0);
    await tap(room, ada, drift);
    await room.play(0.3);
    const first = heard();
    expect(readGameSeconds(room.world) - first).toBeLessThan(0.6);

    //  As fast as fingers go for two seconds.
    const sounded = new Set<number>();
    for (let press = 0; press < 20; press++) {
        await tap(room, ada, horn);
        sounded.add(standingOf(room, ada).honkedAt);
    }
    expect(sounded.size).toBeGreaterThan(4);
    expect(sounded.size).toBeLessThan(8);

    await start(room, ada);
    await room.play(readySeconds + 0.5);
    expect(roundOf(room.world).phase).toBe(RoundPhase.Storm);
    const before = standingOf(room, ada).honkedAt;
    holdInput(ada, throttle, 1);
    await tap(room, ada, drift);
    await room.play(0.3);
    expect(standingOf(room, ada).honkedAt).toBe(before);
    await tap(room, ada, horn);
    await room.play(0.3);
    expect(standingOf(room, ada).honkedAt).toBeGreaterThan(before);
});

it("answers a person's horn once between two rounds, from one computer driver", async () => {
    const room = await open();
    const [ada] = await room.joinPages([{ name: "Ada" }]);
    await start(room, ada);
    await room.play(1);
    await room.runAuthoritativeSystem((step) =>
        setTrait(step, findRound(step.world)!, RoundTrait, { line: Line.Next, startedAt: readGameSeconds(step) + lineSeconds }),
    );
    await tap(room, ada, drift);
    await room.play(2);
    const others = room.world.query(StandingTrait).map((car) => car.get(StandingTrait)!).filter((car) => !car.isPerson && car.honkedAt > 0);
    expect(others).toHaveLength(1);
    expect(others[0]!.honkedAt - standingOf(room, ada).honkedAt).toBeCloseTo(0.7, 1);
});
