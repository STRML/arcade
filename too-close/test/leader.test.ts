import { expect, it } from "vitest";
import { leadBeaten, leadHold, leadMargin, pickLeader, pickPaid } from "../src/round/leader";

const car = (seat: number, distance: number, canHold = true) => ({ seat, distance, canHold });

it.each([
    ["the closest car takes a free reading", [car(1, 30), car(2, 28)], -1, 0, 2],
    ["a hair closer takes nothing", [car(1, 30), car(2, 30 - leadMargin + 0.1)], 1, 60, 1],
    ["clearly closer takes it once it was held", [car(1, 30), car(2, 30 - leadMargin - 0.1)], 1, leadHold, 2],
    ["clearly closer waits out the hold", [car(1, 30), car(2, 30 - leadMargin - 0.1)], 1, leadHold - 0.1, 1],
    ["far closer takes it at once", [car(1, 40), car(2, 40 - leadBeaten - 0.1)], 1, 0, 2],
    ["a hit car loses it at once", [car(1, 26, false), car(2, 34)], 1, 0, 2],
    ["nobody holds it when nobody can", [car(1, 26, false)], 1, 9, -1],
])("%s", (_, cars, holder, heldFor, expected) => {
    expect(pickLeader(cars, holder, heldFor)).toBe(expected);
});

const pack = [car(1, 26), car(2, 30), car(3, 34), car(4, 38)];

it.each([
    ["one place pays the closest alone", pack, [-1], [0], 1, [1]],
    ["three places pay the closest three in order", pack, [-1, -1, -1], [0, 0, 0], 3, [1, 2, 3]],
    ["a hair closer takes no lower place either", [car(1, 26), car(2, 30), car(3, 29.5)], [1, 2, 3], [9, 9, 9], 3, [1, 2, 3]],
    ["a pass for the first place moves the passed car down", [car(1, 30), car(2, 26), car(3, 34)], [1, 2, 3], [9, 9, 9], 3, [2, 1, 3]],
    ["a hit car is paid nothing and those behind move up", [car(1, 26, false), ...pack.slice(1)], [1, 2, 3], [9, 9, 9], 3, [2, 3, 4]],
    ["a place nobody can hold stays empty", [car(1, 26), car(2, 30, false)], [1, 2, -1], [9, 9, 9], 3, [1, -1, -1]],
])("%s", (_, cars, holders, heldFor, places, expected) => {
    expect(pickPaid(cars, holders, heldFor, places)).toEqual(expected);
});
