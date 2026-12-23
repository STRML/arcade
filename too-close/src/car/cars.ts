import {
    addTrait,
    core,
    createQuery,
    definePlugin,
    defineSystem,
    defineTrait,
    destroy,
    isRoomKind,
    Phase,
    Reach,
    readControlled,
    readEach,
    readGameSeconds,
    readInput,
    readPlayerName,
    removeTrait,
    type AuthoritativeStep,
    type Entity,
    type PredictedEntity,
    type PredictedStep,
    type World,
} from "@spawnite/engine/core";
import {
    findRound,
    readFreeSeat,
    readSlot,
    RoundPhase,
    RoundTrait,
    StandingTrait,
} from "../round/roundRecord";
import {
    allCars,
    CarTrait,
    drivenCars,
    resetCar,
    spawnCar,
    takeWheel,
    yawToRotation,
} from "./car";
import { names } from "../bots/think";
import { makeBody, partBodies, type Body } from "./bodies";
import { CarMode, stepCar, type CarState, type Controls } from "./drive";
import { driving } from "./inputs";
import { paints } from "../views/car/paints";
import { quick } from "../room";
import { makeStormMoment, readStorm } from "../storm/path";
import { props, visitProps } from "../world/props";
import { readHeight } from "../world/land";

const controls: Controls = {
    throttle: 0,
    steer: 0,
    drift: false,
    boost: false,
    slamLeft: false,
    slamRight: false,
};

function readControls(entity: PredictedEntity) {
    controls.throttle = readInput(entity, driving.inputs.throttle);
    controls.steer = readInput(entity, driving.inputs.steer);
    controls.drift = readInput(entity, driving.inputs.drift);
    controls.boost = readInput(entity, driving.inputs.boost);
    controls.slamLeft = readInput(entity, driving.inputs.slamLeft);
    controls.slamRight = readInput(entity, driving.inputs.slamRight);
}

/** One body a car, kept: these run for every tick a page replays. */
const bodies: Body[] = [];
const owners: unknown[] = [];

/** The round's clock for a step at `now`. */
export function readStormClock(
    round: { phase: string; startedAt: number } | undefined,
    now: number,
) {
    if (!round || round.phase === RoundPhase.Ready) return -1;
    return Math.max(0, now - round.startedAt);
}

function driveCars(step: PredictedStep) {
    const now = readGameSeconds(step);
    const round = findRound(step.world)?.get(RoundTrait);
    const drive = {
        now,
        seed: round?.seed ?? 1,
        stormSeconds: readStormClock(round, now),
        isHeld: round?.phase !== RoundPhase.Storm,
    };
    step.updateEachPredicted(drivenCars, ([car], entity) => {
        readControls(entity);
        stepCar(car as CarState, controls, drive, step.deltaSeconds);
    });
    //  Every car as it stands after its step. Another car reaches a page a
    //  moment late, so it is carried on along its way to this tick. On the
    //  room that moment is nothing.
    let count = 0;
    readEach(step.world, allCars, ([car], entity) => {
        const late = Math.min(0.5, Math.max(0, now - car.at));
        const { position, velocity } = car;
        const body = (bodies[count] ??= makeBody());
        owners[count++] = entity;
        body.vx = velocity.x;
        body.vy = velocity.y;
        body.vz = velocity.z;
        body.x = position.x + body.vx * late;
        body.y = position.y + (car.mode === CarMode.Air ? body.vy * late : 0);
        body.z = position.z + body.vz * late;
        body.yaw = car.yaw + car.yawRate * late;
        body.yawRate = car.yawRate;
        body.mode = car.mode;
        body.leans = car.leans;
    });
    partBodies(bodies, count, step.deltaSeconds);
    step.updateEachPredicted(drivenCars, ([car, transform], entity) => {
        const body = bodies[owners.indexOf(entity)];
        if (body && body.leans !== car.leans) car.leans = body.leans;
        if (body && (body.x !== car.position.x || body.z !== car.position.z)) {
            car.position.x = body.x;
            car.position.z = body.z;
            car.velocity.x = body.vx;
            car.velocity.z = body.vz;
            car.yawRate = body.yawRate;
            if (car.mode === CarMode.Ground) car.position.y = readHeight(body.x, body.z);
        }
        transform.position.copy(car.position);
        yawToRotation(car.yaw, transform.rotation);
    });
}

const arrival = makeStormMoment();

/** Where a car comes in: its slot on the road before the storm, or beside
 *  the storm and facing it once it is up. */
export function readArrival(world: World, seat: number, now: number) {
    const round = findRound(world)?.get(RoundTrait);
    const clock = readStormClock(round, now);
    if (!round || clock < 3) return readSlot(seat);
    readStorm(round.seed, clock, arrival);
    let place = readSlot(seat);
    //  Round the storm until a place is free: the last one tried will do.
    for (let turn = 0; turn < 16; turn++) {
        const angle = seat * 0.8 + 0.4 + turn * 0.39;
        const x = arrival.x + Math.cos(angle) * 105;
        const z = arrival.z + Math.sin(angle) * 105;
        place = { x, z, yaw: Math.atan2(x - arrival.x, z - arrival.z) };
        if (isClear(world, seat, x, z)) break;
    }
    return place;
}

/** Whether a car can stand here: no prop and no other car close by. */
function isClear(world: World, seat: number, x: number, z: number) {
    let isFree = true;
    visitProps(x, z, (index) => {
        const prop = props[index];
        if (prop && Math.hypot(prop.x - x, prop.z - z) < prop.reach + 5) isFree = false;
    });
    readEach(world, allCars, ([car, standing]) => {
        if (standing.seat !== seat && Math.hypot(car.position.x - x, car.position.z - z) < 14) isFree = false;
    });
    return isFree;
}

/** A car that came mid-round and has not driven yet: its player's page still
 *  loads, and the storm goes on without it. */
export const LateTrait = defineTrait("lateCar", { until: 0 }, { reach: Reach.Authority });
const lateCars = createQuery(LateTrait, CarTrait, StandingTrait);
/** Seconds a late car stands before it is placed again with no key pressed. */
const lateSeconds = 20;

/** Places a late car beside the storm again as its player starts to drive. */
function placeLate(step: AuthoritativeStep) {
    const now = readGameSeconds(step);
    const round = findRound(step.world)?.get(RoundTrait);
    const isStorm = round?.phase === RoundPhase.Storm;
    //  A page that opens a quick match loads while its count runs already.
    const isComing = round?.phase === RoundPhase.Ready && isRoomKind(step.world, quick);
    const ready: { entity: Entity; seat: number }[] = [];
    readEach(step.world, lateCars, ([late, , standing], entity) => {
        const { inputs } = driving;
        const isDriven =
            readInput(entity, inputs.throttle) !== 0 ||
            readInput(entity, inputs.steer) !== 0 ||
            [inputs.boost, inputs.drift, inputs.slamLeft, inputs.slamRight].some((each) => readInput(entity, each));
        if ((!isStorm && !isComing) || isDriven || now >= late.until) ready.push({ entity, seat: standing.seat });
    });
    for (const { entity, seat } of ready) {
        removeTrait(step, entity, LateTrait);
        //  Whoever drives off with the storm was here for its count.
        if (isStorm && now - round.startedAt > 3) resetCar(step, entity, readArrival(step.world, seat, now));
    }
}

/** The first paint no car on the land wears. */
function readFreePaint(world: World, first: number) {
    const worn = new Set<number>();
    readEach(world, allCars, ([, standing]) => worn.add(standing.paint));
    for (let paint = first; paint < paints.length; paint++) if (!worn.has(paint)) return paint;
    return 0;
}

/** One car for each player, driven by the player's page. */
export const cars = definePlugin(() => ({
    name: "cars",
    onPlayerJoin: ({ step, player }) => {
        const seat = readFreeSeat(step.world);
        const car = spawnCar(step, readArrival(step.world, seat, readGameSeconds(step)), {
            seat,
            name: readPlayerName(player),
            //  The first two paints wait for people.
            paint: readFreePaint(step.world, names.includes(readPlayerName(player)) ? 2 : 0),
        });
        takeWheel(step, player, car);
        const isDriver = names.includes(readPlayerName(player));
        const isStorm = findRound(step.world)?.get(RoundTrait)?.phase === RoundPhase.Storm;
        if (!isDriver && (isStorm || isRoomKind(step.world, quick)))
            addTrait(step, car, LateTrait, { until: readGameSeconds(step) + lateSeconds });
    },
    onPlayerLeave: ({ step, player }) => {
        for (const car of readControlled(step.world, player, CarTrait))
            destroy(step, car);
    },
    systems: [
        defineSystem({ name: "placeLate", phase: Phase.Rules, run: placeLate }),
        defineSystem({
            name: "drive",
            phase: Phase.Physics,
            before: [core.systems.physics],
            predicted: true,
            run: driveCars,
        }),
    ],
}));
