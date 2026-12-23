import { InputType, setInput, useCoarsePointer, usePreferredInput } from "@spawnite/engine";
import { useEffect, useMemo, useRef, type PointerEvent } from "react";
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
export const tapHolds = 120;

type Input = typeof driving.inputs.horn;

/** A button of the car's held from code. A tap shorter than a few steps is
 *  held for those; a touch the browser took lets go at once. */
export function makeHold(set: (isDown: boolean, isCanceled: boolean) => void) {
    let pressedAt: number | undefined;
    let ending: ReturnType<typeof setTimeout> | undefined;
    const end = (isCanceled: boolean) => {
        clearTimeout(ending);
        ending = undefined;
        pressedAt = undefined;
        set(false, isCanceled);
    };
    return {
        press() {
            if (ending !== undefined) end(false);
            if (pressedAt !== undefined) return;
            pressedAt = Date.now();
            set(true, false);
        },
        letGo(isCanceled = false) {
            if (pressedAt === undefined) return;
            const left = pressedAt + tapHolds - Date.now();
            if (isCanceled || left <= 0) end(isCanceled);
            else ending ??= setTimeout(() => end(false), left);
        },
    };
}

/** `input` held by a finger: let go when what holds it is gone from the screen. */
export function useHold(input: Input) {
    const hold = useMemo(() => makeHold((isDown, isCanceled) => (isCanceled ? setInput(input, false, { canceled: true }) : setInput(input, isDown))), [input]);
    useEffect(() => () => hold.letGo(true), [hold]);
    return hold;
}

/** What a plain button takes to hold `input` while it is down. A key or a
 *  screen reader presses it as a tap. */
export function useHoldButton(input: Input) {
    const hold = useHold(input);
    const liftedAt = useRef(-Infinity);
    useEffect(() => {
        const lose = () => hold.letGo(true);
        window.addEventListener("blur", lose);
        document.addEventListener("visibilitychange", lose);
        return () => {
            window.removeEventListener("blur", lose);
            document.removeEventListener("visibilitychange", lose);
        };
    }, [hold]);
    const lift = (isCanceled: boolean) => {
        liftedAt.current = performance.now();
        hold.letGo(isCanceled);
    };
    return {
        around: {
            onPointerDown: ({ target, pointerId }: PointerEvent) => {
                hold.press();
                //  A finger is the button's until it lifts. A mouse is only when asked for.
                (target as Element).setPointerCapture(pointerId);
            },
            onPointerUp: () => lift(false),
            onPointerCancel: () => lift(true),
        },
        onPress: () => {
            //  The click that follows a finger's own press.
            if (performance.now() - liftedAt.current < 700) return;
            hold.press();
            hold.letGo();
        },
    };
}

/** Presses a button of the car's from code, as one tap of its key. */
export function tapInput(input: Input) {
    setInput(input, true);
    window.setTimeout(() => setInput(input, false), tapHolds);
}
