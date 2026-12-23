import type { ShownCar } from "./scene";
import { readDepth } from "../car/bodies";
import { CarMode } from "../car/drive";

//  Which cars touch, as they are drawn: a knock is heard and seen where the
//  two bodies meet on this screen, whoever's page worked it out.

interface Pair {
    gap: number;
    /** Metres a second the gap closes at, over the last few pictures. */
    closing: number;
    /** Seconds since the two last touched. */
    apart: number;
    seen: number;
}

const pairs = new Map<number, Pair>();
/** Metres between two bodies that still count as a touch. */
const touches = 0.04;
const one = { x: 0, z: 0, yaw: 0 };
const two = { x: 0, z: 0, yaw: 0 };
/** Seconds apart before a touch is a new one, not the same lean. */
const isNewAfter = 0.22;
let frame = 0;

export function stepContacts(cars: readonly ShownCar[], seconds: number) {
    frame++;
    for (const car of cars) car.contactAge += seconds;
    for (let i = 0; i < cars.length; i++)
        for (let j = i + 1; j < cars.length; j++) meet(cars[i], cars[j], seconds);
    for (const [key, pair] of pairs) if (pair.seen !== frame) pairs.delete(key);
}

function meet(a: ShownCar, b: ShownCar, seconds: number) {
    const x = b.position.x - a.position.x;
    const z = b.position.z - a.position.z;
    if (x * x + z * z > 64 || a.mode === CarMode.Lifted || b.mode === CarMode.Lifted || Math.abs(b.position.y - a.position.y) > 1.5) return;
    two.x = x;
    two.z = z;
    one.yaw = a.yaw;
    two.yaw = b.yaw;
    const gap = -readDepth(one, two);
    const key = Math.min(a.seat, b.seat) * 64 + Math.max(a.seat, b.seat);
    let pair = pairs.get(key);
    if (!pair) pairs.set(key, (pair = { gap, closing: 0, apart: 9, seen: frame }));
    //  A car put right by the room's word jumps: no faster than the two drive.
    const most = Math.hypot(b.velocity.x - a.velocity.x, b.velocity.z - a.velocity.z) + 2;
    const rate = Math.min(most, (pair.gap - gap) / Math.max(seconds, 0.004));
    pair.closing += (rate - pair.closing) * Math.min(1, seconds * 24);
    pair.gap = gap;
    pair.seen = frame;
    if (gap > touches) {
        pair.apart += seconds;
        return;
    }
    if (pair.apart > isNewAfter && pair.closing > 0.6) {
        mark(a, b, x, z, pair.closing);
        mark(b, a, -x, -z, pair.closing);
    }
    pair.apart = 0;
}

function mark(car: ShownCar, other: ShownCar, x: number, z: number, speed: number) {
    const along = -Math.sin(car.yaw) * x - Math.cos(car.yaw) * z;
    const across = Math.cos(car.yaw) * x - Math.sin(car.yaw) * z;
    car.contactAge = 0;
    car.contactSeat = other.seat;
    car.contactSpeed = speed;
    car.contactSide = Math.abs(along) > 2.6 ? 0 : Math.sign(across);
}
