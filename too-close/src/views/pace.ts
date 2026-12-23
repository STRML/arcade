//  Which of the game's own levels this machine can hold, found once a visit,
//  on the start line and never in a round, from the card's own time for real pictures. Never
//  from the card's name, and never from how fast pictures come: the first
//  seconds of a page are slow on any machine.

/** One picture. */
export interface PaceMoment {
    /** Milliseconds since the last one. */
    took: number;
    /** Milliseconds the card worked on it, or 0 where it does not say. */
    card: number;
    /** The share of its full sharpness it was drawn at, 1 for all. */
    sharp: number;
    /** Whether the page was looked at. */
    isSeen: boolean;
}

/** Card milliseconds a level may take before the first round. Beside the
 *  funnel it takes about a third more, and 60 a second leave 16.7. */
export const holds = 10;
/** The next level up takes about a third more than the one below it. */
export const climbs = holds / 1.35;
/** Pictures left out after a change, then timed, and how often in a row a
 *  level must come out too dear before it goes. */
const skipped = 8;
const timed = 12;
const sure = 3;
/** Under this share of the stretch before, the times are still falling: the
 *  page is not done starting, and nothing is too dear yet. */
const falling = 0.93;

/** The rung to try next, or the same one to stay. `came` is the way of the
 *  last change: having come down it does not go up again. */
export function pickRung(rung: number, cost: number, came: number, top: number) {
    if (cost > holds) return Math.max(0, rung - 1);
    if (cost < climbs && came >= 0) return Math.min(top, rung + 1);
    return rung;
}

export function createPace(start: number, top = 3) {
    let rung = start;
    let isSettled = false;
    let left = skipped;
    let came = 0;
    let dear = 0;
    let before = 0;
    const costs: number[] = [];
    const go = (to: number) => {
        came = Math.sign(to - rung);
        rung = to;
        left = skipped;
        dear = before = 0;
    };
    return {
        get rung() {
            return rung;
        },
        /** Whether it is done for this visit. */
        get isSettled() {
            return isSettled;
        },
        /** A round is on: whatever stands now stays, and what was timed is let go. */
        rest() {
            left = skipped;
            dear = before = costs.length = 0;
        },
        step({ took, card, sharp, isSeen }: PaceMoment) {
            if (isSettled) return;
            //  Away, or stuck on something else: what was timed so far is let go.
            if (!isSeen || took > 250) {
                left = skipped;
                costs.length = 0;
                return;
            }
            if (!(card > 0)) return;
            if (left > 0) return void left--;
            costs.push(card / (sharp * sharp));
            if (costs.length < timed) return;
            //  What else the card does in between only ever adds to a time,
            //  so the quicker ones tell the truth.
            const cost = costs.sort((a, b) => a - b)[timed >> 2] ?? 0;
            costs.length = 0;
            const next = pickRung(rung, cost, came, top);
            const isFalling = cost < before * falling;
            before = cost;
            if (next < rung) {
                dear = isFalling ? 1 : dear + 1;
                if (dear < sure) return;
            }
            if (next === rung) isSettled = true;
            else go(next);
        },
    };
}
