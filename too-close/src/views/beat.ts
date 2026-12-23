import { useSettings } from "@spawnite/engine";

//  A phone's even beat. The engine draws every so many turns of the screen, by
//  the fastest rate it ever saw the screen turn at; a phone's screen turns
//  faster under a finger and slower without one, and 30 pictures a second fall
//  to 20 or 15. Here the time since the last picture decides, whatever the screen
//  does. The engine's own limit is off, and it sees a screen no faster than the beat.

/** Whether a turn of the screen at `now` is due a picture, the last one having come at `last`.
 *  A turn a little early is taken: the next would be late by a whole one. */
export const isDue = (now: number, last: number, cap: number | null) => cap === null || now - last >= (1000 / cap) * 0.88;

export const beat: { busy: number; limit: number | null } = {
    /** The page's own work in the last picture, in milliseconds. */
    busy: 0,
    /** Pictures a second while the player has set no limit: 30 leaves a phone room for the
     *  worst moment, and stays cool. The test page (src/probe) takes it away. */
    limit: 30,
};

/** Lays the beat under everything the page does once a picture. Before the engine starts. */
export function keepBeat() {
    const next = window.requestAnimationFrame.bind(window);
    const drop = window.cancelAnimationFrame.bind(window);
    //  Far from the browser's own numbers.
    let made = 1e9;
    let last = Number.NEGATIVE_INFINITY;
    let isAsked = false;
    let waiting = new Map<number, FrameRequestCallback>();
    const ask = () => {
        if (isAsked) return;
        isAsked = true;
        next(turn);
    };
    const turn = (now: number) => {
        isAsked = false;
        if (!isDue(now, last, useSettings.getState().frameRateCap ?? beat.limit)) return ask();
        last = now;
        const due = waiting;
        waiting = new Map();
        const from = performance.now();
        for (const [id, call] of due) {
            //  One of them may call off another.
            if (!due.delete(id)) continue;
            called = due;
            try {
                call(now);
            } catch (error) {
                reportError(error);
            }
        }
        beat.busy = performance.now() - from;
    };
    let called = waiting;
    window.requestAnimationFrame = (call) => {
        waiting.set(++made, call);
        ask();
        return made;
    };
    window.cancelAnimationFrame = (id) => {
        if (id < 1e9) return drop(id);
        waiting.delete(id);
        called.delete(id);
    };
    //  The engine lets go of the rate it saw when the page changes its size.
    useSettings.subscribe((is, was) => {
        if (is.frameRateCap !== was.frameRateCap) setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
    });
}
