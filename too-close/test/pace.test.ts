import { expect, it } from "vitest";
import { createPace, type PaceMoment } from "../src/views/pace";

//  The share of the finest level's card time each one takes, as measured
//  beside the storm.
const shares = [0.36, 0.5, 0.75, 1];

/** Shows `count` pictures on a card that takes `finest` ms for the finest. */
function show(pace: ReturnType<typeof createPace>, finest: number, count: number, moment: Partial<PaceMoment> = {}) {
    const seen = [pace.rung];
    for (let at = 0; at < count; at++) {
        pace.step({ took: 17, card: finest * (shares[pace.rung] ?? 1), sharp: 1, isSeen: true, ...moment });
        if (seen.at(-1) !== pace.rung) seen.push(pace.rung);
    }
    return seen;
}

it.each([
    ["a strong card goes up", 6, 2, [2, 3]],
    ["one that holds the middle stays there", 12, 2, [2]],
    ["a weak card goes down", 20, 2, [2, 1]],
    ["a laptop's own graphics go to the plainest", 70, 2, [2, 1, 0]],
    ["one found strong last time stays up", 9, 3, [3]],
    ["one found weak last time comes back up on a better card", 6, 0, [0, 1, 2, 3]],
])("%s", (_, finest, start, expected) => {
    const pace = createPace(start);
    expect(show(pace, finest, 400)).toEqual(expected);
    expect(pace.isSettled).toBe(true);
});

it("turns round once at most, whatever the card, and then holds", () => {
    for (const start of [0, 1, 2, 3])
        for (let finest = 2; finest < 90; finest += 0.25) {
            const pace = createPace(start);
            const seen = show(pace, finest, 600);
            const ways = seen.slice(1).map((rung, at) => Math.sign(rung - seen[at]!));
            expect(ways.filter((way, at) => at > 0 && way !== ways[at - 1]).length, `${finest} ms: ${seen}`).toBeLessThanOrEqual(1);
            expect(pace.isSettled).toBe(true);
            expect(show(pace, 90, 200)).toHaveLength(1);
        }
});

it("a slow first second does not fool it", () => {
    const pace = createPace(2);
    show(pace, 6, 10, { took: 400, card: 60 });
    show(pace, 6, 12, { took: 90 });
    expect(show(pace, 6, 200).at(-1)).toBe(3);
});

it("one dear stretch is not enough to go down", () => {
    const pace = createPace(2);
    show(pace, 30, 20);
    expect(pace.rung).toBe(2);
    expect(show(pace, 12, 200)).toEqual([2]);
});

it("a tab in the background decides nothing", () => {
    const pace = createPace(2);
    expect(show(pace, 90, 500, { isSeen: false })).toEqual([2]);
    expect(pace.isSettled).toBe(false);
});

it("a card that tells no time keeps the level it has", () => {
    const pace = createPace(2);
    expect(show(pace, 90, 500, { card: 0, took: 40 })).toEqual([2]);
});

it("a picture drawn small does not pass for a cheap one", () => {
    const pace = createPace(2);
    expect(show(pace, 20, 300, { sharp: 0.6 }).at(-1)).toBeLessThan(2);
});

it("a round begun early keeps the level it has, and the next start line goes on", () => {
    const pace = createPace(2);
    show(pace, 90, 35);
    for (let at = 0; at < 500; at++) pace.rest();
    expect(pace.rung).toBe(2);
    expect(pace.isSettled).toBe(false);
    expect(show(pace, 90, 500)).toEqual([2, 1, 0]);
});

//  Card times as told on WebGL2 on an RTX 3070 Ti, whose clock also counts
//  what else the card did in between, and which fall for the first seconds.
const noisy = [30.1, 19.7, 23.5, 17.7, 10.6, 17.3, 13.3, 19.4, 22.6, 10.3, 12.8, 20.1, 18.9, 18.8, 17.6, 23.5, 15.2, 14.9, 18.5, 15.4, 16, 20.6, 13.5, 20.5, 18.1, 19.1, 12.4, 17.5, 11.9, 9.3, 17.6, 17.1];
const calmed = [12.9, 8.4, 15.2, 9.2, 13.9, 10.5, 8.8, 15, 6.5, 8.8, 14.8, 11.9, 8.5, 8.4, 14.5, 8.7, 8.7, 7.7, 11, 7.2];

it("times that swing and still fall do not send a good card down", () => {
    const pace = createPace(2);
    for (let at = 0; at < 400; at++) pace.step({ took: 30, card: noisy[at] ?? calmed[at % calmed.length]!, sharp: 1, isSeen: true });
    expect(pace.rung).toBe(2);
    expect(pace.isSettled).toBe(true);
});
