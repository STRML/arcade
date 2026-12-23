import { InputType, setInput, useCoarsePointer, usePreferredInput } from "@spawnite/engine";
import type { driving } from "../car/inputs";

/** Whether the player plays by finger: the thumbs' controls, and no word of a
 *  key. A keyboard or a gamepad on a tablet takes it back. */
export function useIsTouch() {
    const isCoarse = useCoarsePointer();
    return usePreferredInput() === InputType.Touch && isCoarse;
}

/** The pedal under a thumb: the truck drives by itself, and a stick pulled
 *  back, more down than across, brakes it and then backs it up. */
export const readPedal = ({ x, y }: { x: number; y: number }) => (y < -0.5 && -y > Math.abs(x) ? -1 : 1);

/** Milliseconds a tapped button is held: a few steps, on a slow phone too. */
const tapHolds = 120;

/** Presses a button of the car's from code, as one tap of its key. */
export function tapInput(input: typeof driving.inputs.horn) {
    setInput(input, true);
    window.setTimeout(() => setInput(input, false), tapHolds);
}
