//  Who holds the reading: the closest car, but not by a hair and not for a
//  blink, so that everybody can see who has it. A hit takes it at once.

/** A car as the rule sees it. */
export interface Hopeful {
    seat: number;
    /** Metres from the funnel's middle. */
    distance: number;
    /** False while the funnel has it, it falls, or it was just hit. */
    canHold: boolean;
}

/** Metres a rival must be closer by to take the reading. */
export const leadMargin = 1;
/** Seconds a car keeps it at the least, */
export const leadHold = 1;
/** unless a rival is closer by this many metres. */
export const leadBeaten = 2.5;
/** Seconds after a hit in which a car cannot hold it. */
export const hitLoses = 1.4;

export function pickLeader(cars: readonly Hopeful[], holder: number, heldFor: number) {
    let held: Hopeful | undefined;
    let best: Hopeful | undefined;
    for (const car of cars) {
        if (!car.canHold) continue;
        if (car.seat === holder) held = car;
        if (!best || car.distance < best.distance) best = car;
    }
    if (!held || !best) return best?.seat ?? -1;
    const ahead = held.distance - best.distance;
    return ahead > (heldFor < leadHold ? leadBeaten : leadMargin) ? best.seat : holder;
}

/** The part of the pace each place is paid, the closest first. `[1]` pays the
 *  closest car alone, `[1, 0.5, 0.25]` the closest three. `tools/score.sh`
 *  plays whole rounds of both. */
export const score: { shares: readonly number[] } = { shares: [1, 0.5, 0.25] };

/** Who holds each paid place, the closest first, -1 where nobody can. Each
 *  place changes hands by the one rule above. */
export function pickPaid(
    cars: readonly Hopeful[],
    holders: readonly number[],
    heldFor: readonly number[],
    places = score.shares.length,
) {
    let left = cars;
    const paid: number[] = [];
    for (let place = 0; place < places; place++) {
        const seat = pickLeader(left, holders[place] ?? -1, heldFor[place] ?? 0);
        paid.push(seat);
        left = left.filter((car) => car.seat !== seat);
    }
    return paid;
}
