import "@spawnite/ui/brand-face.css";
import { useFrame } from "@react-three/fiber";
import { Hud, readGameSeconds, readInput, useCapturedCursor, useWorld, useWorldRead, type World } from "@spawnite/engine";
import { useCallback, useEffect, useRef } from "react";
import type { PerspectiveCamera } from "three";
import { readLocalCar } from "../car/car";
import { driving } from "../car/inputs";
import { findRound, Line, RoundPhase, RoundTrait } from "../round/roundRecord";
import { drawing } from "../views/level";
import { shown } from "../views/scene";
import { AfterRound } from "./AfterRound";
import { buildHud } from "./chaseHud";
import { holdAnimations } from "./gameClock";
import { KeepAwake } from "./KeepAwake";
import { KeepTruck } from "./KeepTruck";
import { PageShows } from "./PageShows";
import { Speaking } from "./Speaking";
import { StartLine } from "./StartLine";
import { Thumbs } from "./Thumbs";
import { HoldWide } from "./HoldWide";
import { useIsTouch } from "./byFinger";

/** From the count to the storm's end. */
function readIsDriving(world: World) {
    const round = findRound(world)?.get(RoundTrait);
    return !!round && round.line === Line.Off && round.phase !== RoundPhase.Over;
}

/** Whether this page's driver steers or drives now. */
function readIsSteered(world: World) {
    const car = readLocalCar(world);
    return !!car && (readInput(car, driving.inputs.throttle) !== 0 || readInput(car, driving.inputs.steer) !== 0);
}

/** The interface over the picture, stepped after the frame's cars and
 *  camera stand. */
export function ChaseHud() {
    const hud = useRef<ReturnType<typeof buildHud>>(undefined);
    //  The host mounts later than this component, so its ref builds the HUD.
    const host = useCallback((element: HTMLDivElement | null) => {
        hud.current?.dispose();
        hud.current = element ? buildHud(element) : undefined;
    }, []);
    const isTouch = useIsTouch();
    //  Space sounds the horn on the line, and would press again a button the
    //  mouse has pressed. One reached by Tab keeps its focus.
    useEffect(() => {
        const letGo = ({ detail }: MouseEvent) => {
            if (detail > 0 && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
        };
        window.addEventListener("click", letGo);
        return () => window.removeEventListener("click", letGo);
    }, []);
    const world = useWorld();
    //  While driving nothing on the screen is for the mouse: it stays in the
    //  window, unseen.
    const isDriving = useWorldRead(readIsDriving);
    useCapturedCursor(isDriving);
    const passed = useRef(0);
    useFrame(({ camera }) => {
        passed.current += shown.delta;
        //  Each step lays the page out again, so a phone at full speed takes every second one.
        if (drawing.isBare && passed.current > 0 && passed.current < 0.022) return;
        hud.current?.step(camera as PerspectiveCamera, findRound(world)?.get(RoundTrait), isTouch, passed.current, !isTouch && readIsSteered(world));
        passed.current = 0;
        holdAnimations(readGameSeconds(world));
    });
    return (
        <Hud>
            <KeepTruck />
            <PageShows />
            <Speaking />
            {/* The mouse goes through to the picture, which hides and holds it. */}
            <div ref={host} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />
            <StartLine isTouch={isTouch} />
            <AfterRound isTouch={isTouch} />
            <Thumbs isTouch={isTouch} isDriving={isDriving} />
            <KeepAwake isDriving={isTouch && isDriving} />
            <HoldWide isTouch={isTouch} />
        </Hud>
    );
}
