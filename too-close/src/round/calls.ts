import { readySeconds, RoundPhase, stormSeconds } from "./roundRecord";

/** What the round calls out in the middle of the picture, each with its sound. */
export enum CallTone {
    /** The seconds before the storm. */
    Count = "count",
    /** The storm begins. */
    Go = "go",
    /** A minute left, and half of one. */
    Left = "left",
    /** The last ten seconds, one by one. */
    Last = "last",
}

export interface Call {
    tone: CallTone;
    words: string;
}

/** The seconds left that are called out. */
export const callsAt = [60, 30] as const;
/** How long such a call stands, and the start's word. */
const leftStands = 1.8;
const goStands = 0.9;
export const lastSeconds = 10;

/** The call that stands now. `until` is seconds to the storm's start, below 0 once it blows. */
export function readCall(phase: string, until: number): Call | undefined {
    if (phase === RoundPhase.Ready)
        return until > 0 && until <= readySeconds ? { tone: CallTone.Count, words: String(Math.ceil(until)) } : undefined;
    if (phase !== RoundPhase.Storm) return undefined;
    if (-until < goStands) return { tone: CallTone.Go, words: "Go" };
    const left = stormSeconds + until;
    if (left <= 0) return undefined;
    if (left <= lastSeconds) return { tone: CallTone.Last, words: String(Math.ceil(left)) };
    for (const at of callsAt) if (left <= at && left > at - leftStands) return { tone: CallTone.Left, words: `${at} seconds` };
    return undefined;
}
