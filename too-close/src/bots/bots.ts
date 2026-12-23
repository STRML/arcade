import {
    addBotPlayer,
    definePlugin,
    defineSystem,
    defineTrait,
    kick,
    Phase,
    Reach,
    readControlled,
    readEach,
    readGameSeconds,
    readPlayers,
    addTrait,
    setTrait,
    updateEach,
    writeInput,
    createQuery,
    type AuthoritativeStep,
    type Entity,
} from "@spawnite/engine/core";
import { allCars, CarTrait } from "../car/car";
import { driving } from "../car/inputs";
import {
    findRound,
    Line,
    readPaid,
    RoundPhase,
    RoundTrait,
    StandingTrait,
} from "../round/roundRecord";
import { names, readTemper, restMind, setLuck, think, type SeenCar } from "./think";
import { makeStormMoment, readStorm } from "../storm/path";

/** Cars in a round: computer drivers fill the empty seats, and the start
 *  line holds people alone until somebody presses Start. */
export const carsInAll = 8;



/** What a computer driver keeps between ticks, on the room alone. */
const DriverTrait = defineTrait(
    "computerDriver",
    { ...restMind },
    { reach: Reach.Authority },
);
const drivers = createQuery(DriverTrait);

const storm = makeStormMoment();
function fillSeats(step: AuthoritativeStep) {
    const players = readPlayers(step.world);
    const { line, hasDrivers } = findRound(step.world)?.get(RoundTrait) ?? { line: Line.Waiting, hasDrivers: false };
    const wanted = line === Line.Waiting || !hasDrivers ? 0 : carsInAll;
    //  The driver with the least to lose gives its place up.
    let last: Entity | undefined;
    let least = Infinity;
    const taken = new Set<string>();
    readEach(step.world, drivers, (_, entity) => {
        const [car] = readControlled(step.world, entity, CarTrait);
        const standing = car?.get(StandingTrait);
        if (!car || !standing) return;
        taken.add(standing.name);
        if (standing.isPerson) setTrait(step, car, StandingTrait, { isPerson: false });
        if (standing.points >= least) return;
        least = standing.points;
        last = entity;
    });
    if (players.length < wanted) {
        const name = names.find((each) => !taken.has(each)) ?? "Wren";
        const bot = addBotPlayer(step, { name });
        if (!bot) return;
        const order = names.indexOf(name);
        addTrait(step, bot, DriverTrait, {
            ...readTemper(order),
            lane: order,
        });
    } else if (players.length > wanted && last)
        kick(step, last, { message: "A driver took the seat." });
}

const seen: SeenCar[] = [];

function driveBots(step: AuthoritativeStep) {
    const now = readGameSeconds(step);
    const round = findRound(step.world)?.get(RoundTrait);
    if (!round) return;
    const isStorm = round.phase === RoundPhase.Storm;
    readStorm(round.seed, Math.max(0, now - round.startedAt), storm);
    setLuck(round.seed);
    seen.length = 0;
    const [leader = -1, ...alsoPaid] = readPaid(round);
    let hunted = -1;
    readEach(step.world, allCars, ([car, standing]) => {
        //  For a test alone: every driver goes for the car of this name.
        if (import.meta.env?.DEV && standing.name === "Target") hunted = standing.seat;
        seen.push({
            x: car.position.x,
            z: car.position.z,
            vx: car.velocity.x,
            vz: car.velocity.z,
            yaw: car.yaw,
            mode: car.mode,
            seat: standing.seat,
            slamAt: car.slamAt,
            slamSide: car.slamSide,
            shovedAt: car.shovedAt,
            shovedBy: car.shovedBy,
            points: standing.points,
            isPerson: standing.isPerson,
        });
    });
    updateEach(step, drivers, ([mind], bot) => {
        const [entity] = readControlled(step.world, bot, CarTrait);
        const car = entity?.get(CarTrait);
        const seat = entity?.get(StandingTrait)?.seat ?? -1;
        if (!car) return;
        if (hunted >= 0 && mind.lane < 4) Object.assign(mind, { rival: hunted, side: mind.lane % 2 ? 1 : -1, nextSlamAt: Math.min(mind.nextSlamAt, now + 1.5) });
        const wanted = think(mind, car, seat, seen, storm, leader, isStorm, now, alsoPaid);
        const write = <T,>(handle: T, value: number | boolean) =>
            writeInput(step, bot, { handle, value } as never);
        write(driving.inputs.throttle, wanted.throttle);
        write(driving.inputs.steer, wanted.steer);
        write(driving.inputs.boost, wanted.boost);
        write(driving.inputs.drift, wanted.drift);
        write(driving.inputs.slamLeft, wanted.slamLeft);
        write(driving.inputs.slamRight, wanted.slamRight);
    });
}

export const bots = definePlugin(() => ({
    name: "bots",
    systems: [
        defineSystem({ name: "fillSeats", phase: Phase.Rules, run: fillSeats }),
        defineSystem({ name: "driveBots", phase: Phase.Input, run: driveBots }),
    ],
}));
