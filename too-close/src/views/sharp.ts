import { QualityLevel, type QualityStore } from "@spawnite/engine";
import { keepSharp, readDense, readFull, readSharp, readShort, sharpness } from "./level";

//  How sharp a phone's picture is at Minimum: its screen's own lines up to 900, or as many as it holds.

const query = typeof location === "undefined" ? undefined : new URLSearchParams(location.search);
const isHeld = Boolean(query?.has("steady") || query?.has("probe"));

/** Dots to a pixel of the page a phone's picture stays at or under. From 2 up the engine draws with
 *  other shaders, and a step across that puts its cover over the round and rests the controls. */
const densest = 1.99;

/** The step a screen begins at, `short` pixels high with `dots` to a pixel: never one that draws the same as the next. */
export const readFirstSharp = (short: number, dots: number) => readFull(short * Math.min(densest, dots));

/** The step this page begins at. */
export const firstSharp = typeof window === "undefined" || !globalThis.screen ? 0 : Math.max(readFirstSharp(readShort(), window.devicePixelRatio), isHeld ? 0 : readSharp());

/** Dots to a pixel of the page at a step. */
export const readSharpRatio = (step: number, short = readShort()) => Math.min(densest, readDense(sharpness[step] ?? sharpness[0], short));

/** Draws from now on at another step. It only sizes the canvas anew. */
export function drawSharp(quality: { getState(): QualityStore; setState(part: Partial<QualityStore>): void }, step: number) {
    const { levels } = quality.getState();
    quality.setState({ levels: { ...levels, [QualityLevel.Minimum]: { ...levels[QualityLevel.Minimum], pixelRatio: readSharpRatio(step) } } });
    keepSharp(step);
}
