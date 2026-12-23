import { useFrame, useThree } from "@react-three/fiber";
import { QualityLevel, useActiveQualityLevel, useCoarsePointer, useLoading, useQualityLevel, useQualityStore, useWorld } from "@spawnite/engine";
import { useMemo, useRef, useState } from "react";
import type { WebGPURenderer } from "three/webgpu";
import { findRound, Line, RoundTrait } from "../round/roundRecord";
import { film, keepHeld, keepLean, readFirst, readHeld, readLean, readLevel, rungs, sharpness, thinned, type Level } from "./level";
import { isFilm } from "./film";
import { beat } from "./beat";
import { createLean, createPace, createSharp } from "./pace";
import { drawSharp, firstSharp } from "./sharp";
import { stage } from "./stage";

//  A recording holds its level as it holds its size.
const isSteady = typeof location !== "undefined" && new URLSearchParams(location.search).has("steady");

//  The test page (src/probe) times Minimum itself.
const isProbe = typeof location !== "undefined" && new URLSearchParams(location.search).has("probe");

//  Until it is proven on an ordinary card, Automatic is the middle, and Minimum on a phone,
//  and only a page opened with ?find times the start line.
const isFinding = typeof location !== "undefined" && new URLSearchParams(location.search).has("find");

/** The level this game draws its own things at: the player's own choice, or
 *  while that is Automatic the middle (Minimum on a phone), or with ?find the one this machine was
 *  found to hold on its first start line. It never changes in a round. */
export function useLevel(): Level {
    const world = useWorld();
    const { gl } = useThree();
    const chosen = useQualityLevel();
    const active = useActiveQualityLevel();
    const quality = useQualityStore();
    if (import.meta.env?.DEV) Object.assign(window, { qualityDev: quality });
    const isOurs = chosen === QualityLevel.Auto && !isSteady;
    //  What it came to on the last visit comes first.
    const isTouch = useCoarsePointer();
    const start = useMemo(() => readFirst({ held: readHeld(), active, isTouch }), []);
    const pace = useMemo(() => createPace(start), [start]);
    const [rung, setRung] = useState(start);
    const seen = useRef({ at: 0, frame: 0, told: 0, sharp: 0, ratio: 0, isTiming: false });

    const lean = useMemo(() => createLean(!isSteady && !isProbe && readLean()), []);
    const [isLean, setLean] = useState(lean.isLean);
    if (isProbe) stage.setLean = setLean;
    const sharp = useMemo(() => createSharp(firstSharp, sharpness.length - 1), []);
    const leanSeen = useRef(0);
    useFrame(() => {
        const now = performance.now();
        const took = now - leanSeen.current;
        leanSeen.current = now;
        if (!isTouch || isFilm || isSteady || isProbe || active !== QualityLevel.Minimum || !useLoading.getState().shadersCompiled) return;
        const was = sharp.step;
        sharp.next(took, beat.busy, !document.hidden);
        if (sharp.step !== was) drawSharp(quality, sharp.step);
        //  Fewer dots come first, and what is drawn only then.
        if (isLean || !sharp.isSpent) return;
        lean.step(took, findRound(world)?.get(RoundTrait)?.line === Line.Off, !document.hidden);
        if (!lean.isLean) return;
        keepLean();
        setLean(true);
    });
    useFrame(() => {
        if (isFilm || !isFinding || !isOurs || pace.isSettled || !(gl as unknown as { backend?: object }).backend) return;
        const { current } = seen;
        const now = performance.now();
        const took = now - current.at;
        current.at = now;
        if (!useLoading.getState().shadersCompiled) return;
        const renderer = gl as unknown as WebGPURenderer;
        const { backend } = renderer as unknown as { backend: { trackTimestamp: boolean; isWebGPUBackend?: boolean; hasFeature?(name: string): boolean } };
        //  WebGL's clock also counts the card's waiting, which makes every level
        //  look nearly as dear as the finest: there the middle stands.
        if (!backend.isWebGPUBackend || !backend.hasFeature?.("timestamp-query")) return;
        //  Who comes in the middle of a round is timed on the next start line.
        const isRound = findRound(world)?.get(RoundTrait)?.line === Line.Off;
        if (isRound) pace.rest();
        else {
            //  Each word from the card counts once.
            const { timestamp } = renderer.info.render;
            const card = timestamp === current.told ? 0 : timestamp;
            current.told = timestamp;
            if (current.ratio !== window.devicePixelRatio) Object.assign(current, { ratio: window.devicePixelRatio, sharp: 0 });
            current.sharp = Math.max(current.sharp, renderer.getPixelRatio());
            if (import.meta.env?.DEV) ((window as unknown as { paceDev?: number[][] }).paceDev ??= []).push([Math.round(now), pace.rung, card, took]);
            pace.step({ took, card, sharp: renderer.getPixelRatio() / current.sharp, isSeen: !document.hidden });
        }
        if (pace.rung !== rung) {
            setRung(pace.rung);
            keepHeld(pace.rung);
        }
        //  The engine times a picture now and then for its resolution: the
        //  clock is taken over for the start line alone and then given back.
        const isTiming = !pace.isSettled && !isRound;
        if (isTiming || current.isTiming) backend.trackTimestamp = isTiming;
        current.isTiming = isTiming;
        if (isTiming) void renderer.resolveTimestampsAsync("render");
        if (pace.isSettled) keepHeld(pace.rung);
    });
    return useMemo(() => {
        if (isFilm) return film;
        const lay = (level: Level) => (level.isBare && isLean ? thinned(level) : level);
        if (!isOurs) return lay(readLevel(active));
        //  What would need new shaders stays as the page began with it, and
        //  follows on the next visit.
        const { hasFineGround, isBare } = readLevel(rungs[start] ?? active);
        return lay({ ...readLevel(rungs[rung] ?? active), hasFineGround, isBare });
    }, [isOurs, active, rung, start, isLean]);
}
