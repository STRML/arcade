// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { makeHold, tapHolds } from "../src/hud/byFinger";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const open = () => {
    const said: string[] = [];
    const hold = makeHold((isDown, isCanceled) => said.push(isDown ? "down" : isCanceled ? "taken" : "up"));
    return { said, hold };
};

it("holds a button while the finger is down, and a tap for the few steps it needs", () => {
    const { said, hold } = open();
    hold.press();
    vi.advanceTimersByTime(3000);
    expect(said).toEqual(["down"]);
    hold.letGo();
    expect(said).toEqual(["down", "up"]);

    hold.press();
    vi.advanceTimersByTime(20);
    hold.letGo();
    expect(said).toHaveLength(3);
    vi.advanceTimersByTime(tapHolds);
    expect(said).toEqual(["down", "up", "down", "up"]);
    //  Once is enough.
    hold.letGo();
    vi.advanceTimersByTime(tapHolds);
    expect(said).toHaveLength(4);
});

it("lets go at once of a touch the browser took, and of a tap pressed again", () => {
    const { said, hold } = open();
    hold.press();
    hold.letGo(true);
    expect(said).toEqual(["down", "taken"]);
    hold.press();
    vi.advanceTimersByTime(20);
    hold.letGo();
    hold.press();
    expect(said).toEqual(["down", "taken", "down", "up", "down"]);
    //  The first tap's end is not the second one's.
    vi.advanceTimersByTime(1000);
    expect(said).toHaveLength(5);
});
