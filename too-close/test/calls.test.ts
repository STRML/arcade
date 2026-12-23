import { expect, it } from "vitest";
import { CallTone, readCall } from "../src/round/calls";
import { RoundPhase } from "../src/round/roundRecord";

const storm = (left: number) => readCall(RoundPhase.Storm, left - 180);

it.each([
    ["nothing before the count", readCall(RoundPhase.Ready, 5.4), undefined],
    ["five first", readCall(RoundPhase.Ready, 5), "5"],
    ["one last", readCall(RoundPhase.Ready, 0.2), "1"],
    ["the start", storm(179.9), "Go"],
    ["nothing on the way", storm(100), undefined],
    ["a minute left", storm(59.9), "60 seconds"],
    ["that call is short", storm(58), undefined],
    ["half a minute left", storm(30), "30 seconds"],
    ["ten", storm(10), "10"],
    ["one", storm(0.4), "1"],
    ["nothing at the end", storm(0), undefined],
    ["nothing on the final board", readCall(RoundPhase.Over, -181), undefined],
])("calls out %s", (_, call, words) => {
    expect(call?.words).toBe(words);
});

const joined = (left: number, came: number) => readCall(RoundPhase.Storm, left - 180, came)?.words;
it.each([
    ["the time left, to one who comes into a storm", joined(125.4, 125.4), "Round running, 2:05 left"],
    ["it as the clock has it", joined(123.2, 125.4), "Round running, 2:03 left"],
    ["it once", joined(122, 125.4), undefined],
    ["it alone, where a minute begins under it", joined(59.9, 62), "Round running, 0:59 left"],
    ["no half of a call after it", joined(58.9, 62), undefined],
    ["the next as ever", joined(30, 62), "30 seconds"],
    ["the last ten seconds over it", joined(9.5, 11), "10"],
])("tells %s", (_, words, expected) => {
    expect(words).toBe(expected);
});

it("gives each kind a tone of its own", () => {
    expect([readCall(RoundPhase.Ready, 3), storm(179.5), storm(59), storm(4)].map((call) => call?.tone)).toEqual([CallTone.Count, CallTone.Go, CallTone.Left, CallTone.Last]);
});
