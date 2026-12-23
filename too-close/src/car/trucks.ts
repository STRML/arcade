import {
    defineCommand,
    definePlugin,
    defineSystem,
    integer,
    Phase,
    readCommands,
    readControlled,
    readEach,
    readGameSeconds,
    readInput,
    readInputChanges,
    setTrait,
    type AuthoritativeStep,
    type Entity,
} from "@spawnite/engine/core";
import { findRound, Line, RoundTrait, standings, StandingTrait } from "../round/roundRecord";
import { CarTrait } from "./car";
import { LateTrait } from "./cars";
import { driving } from "./inputs";
import { paints } from "../views/car/paints";

/** Seconds between two sounds of one horn. */
const hornRest = 0.33;
/** Seconds until a computer driver's horn answers a person's. */
const answersAfter = 0.7;

interface Truck {
    car: Entity;
    seat: number;
    paint: number;
    steered: number;
    honkedAt: number;
    isPerson: boolean;
}

/** On the line a driver chooses a truck and sounds its horn. Neither moves a
 *  car: the round knows nothing of paint or horns. */
function runTrucks(step: AuthoritativeStep) {
    const now = readGameSeconds(step);
    const line = findRound(step.world)?.get(RoundTrait)?.line ?? Line.Off;
    const isLined = line !== Line.Off;
    const all: Truck[] = [];
    readEach(step.world, standings, ([{ seat, paint, steered, honkedAt, isPerson }], car) => {
        all.push({ car, seat, paint, steered, honkedAt, isPerson });
    });
    const worn = new Set(all.map(({ paint }) => paint));
    const wear = (truck: Truck, paint: number) => {
        worn.delete(truck.paint);
        worn.add(paint);
        truck.paint = paint;
        setTrait(step, truck.car, StandingTrait, { paint });
    };
    /** The next free one that way, or its own again where all are taken. */
    const turn = (truck: Truck, way: number) => {
        for (let far = 1; far < paints.length; far++) {
            const paint = (truck.paint + way * far + paints.length * far) % paints.length;
            if (!worn.has(paint)) return wear(truck, paint);
        }
    };
    const honk = (truck: Truck) => {
        if (now - truck.honkedAt < hornRest) return;
        truck.honkedAt = now;
        setTrait(step, truck.car, StandingTrait, { honkedAt: now });
    };
    const readTruck = (player: Entity) => {
        const [car] = readControlled(step.world, player, CarTrait);
        return all.find((each) => each.car === car);
    };

    for (const command of readCommands(step, trucks.commands.chooseTruck)) {
        const truck = readTruck(command.player);
        if (!truck || !isLined) command.refuse("round-running");
        else {
            turn(truck, command.payload.step < 0 ? -1 : 1);
            command.accept();
        }
    }
    for (const command of readCommands(step, trucks.commands.keepTruck)) {
        const truck = readTruck(command.player);
        const { paint } = command.payload;
        //  A page that comes into a running match has not driven yet.
        if (!truck || (!isLined && !truck.car.has(LateTrait))) command.refuse("round-running");
        else if (paint !== truck.paint && worn.has(paint)) command.refuse("taken");
        else {
            wear(truck, paint);
            command.accept();
        }
    }
    for (const truck of all) {
        if (!truck.isPerson) continue;
        const steered = Math.sign(Math.round(readInput(truck.car, driving.inputs.steer)));
        if (steered !== truck.steered) {
            setTrait(step, truck.car, StandingTrait, { steered });
            if (isLined && steered !== 0) turn(truck, steered);
        }
        const isPressed = (input: typeof driving.inputs.horn) => readInputChanges(step, truck.car, input).some(({ isDown }) => isDown);
        if (isPressed(driving.inputs.horn) || (isLined && isPressed(driving.inputs.drift))) honk(truck);
    }
    if (!isLined) return;
    for (const { isPerson, honkedAt, seat } of all) {
        const late = now - honkedAt - answersAfter;
        if (!isPerson || late < 0 || late >= step.deltaSeconds) continue;
        const [nearest] = all.filter((each) => !each.isPerson).sort((a, b) => Math.abs(a.seat - seat) - Math.abs(b.seat - seat));
        if (nearest) honk(nearest);
    }
}

/** Each driver's truck, chosen on the line, and its horn. */
export const trucks = definePlugin(() => ({
    name: "trucks",
    commands: {
        /** To the next truck nobody has: 1 or -1. */
        chooseTruck: defineCommand({ step: integer(-1, 1) }, { refusals: ["round-running"] }),
        /** The truck chosen in the room this page came from. */
        keepTruck: defineCommand({ paint: integer(0, paints.length - 1) }, { refusals: ["round-running", "taken"] }),
    },
    systems: [defineSystem({ name: "run", phase: Phase.Rules, answers: ["chooseTruck", "keepTruck"], run: runTrucks })],
}));
