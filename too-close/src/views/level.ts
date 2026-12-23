import { QualityLevel } from "@spawnite/engine";
import type { CarsLevel } from "./car/carsView";

//  What the player's graphics setting changes in this game's own drawing. The
//  engine changes the rest: its passes after the picture and its resolution.

export interface Level {
    /** Steps the sky's picture walks through the funnel, and through the cloud. */
    storm: readonly [number, number];
    /** The sky picture's side, as a share of the screen's. */
    sky: number;
    /** Whether it is all drawn with its plainest shaders: no shadow of the sun's, a ground of
     *  one coat, thin tufts on it, a storm of a few looks. For a phone or a very old card. */
    isBare: boolean;
    /** Metres to which what stands on the land is drawn. */
    view: number;
    /** The most dots to a pixel of the page the sky's picture is counted from:
     *  the storm is soft, and is not drawn finer on a finer screen. */
    skyRatio: number;
    /** Whether that picture has too few steps to be laid over the screen as it is (setSoftness). */
    isCoarse: boolean;
    /** Texels of the sun's shadow, a side. */
    sunMap: number;
    /** The share of the plants that stand. */
    plants: number;
    /** The share of the way out to which trees and buildings are drawn whole
     *  and throw their shade. Past it each is its plainer shape. */
    whole: number;
    /** The share of the splinters, straw and dust of what breaks. */
    bits: number;
    /** Whether the ground by the car shows its stones, cracks and clods. */
    hasFineGround: boolean;
    /** The share of the lumps and stalks that lie on torn ground. Under all of
     *  them they throw no shade, which costs as much again. */
    clods: number;
    /** Whether a car far off keeps its cabin, its shadow and its tires' lugs, and all that flies up flies (car/carsView.ts). */
    cars: CarsLevel;
}

/** What a film is drawn at: past what a card holds at 60 pictures a second. */
export const film: Level = { storm: [110, 36], sky: 0.75, skyRatio: 4, isCoarse: false, sunMap: 8192, plants: 1, whole: 2.6, bits: 1, hasFineGround: true, clods: 1, cars: "film", isBare: false, view: Infinity };
const high: Level = { storm: [60, 20], sky: 0.5, skyRatio: 1.5, isCoarse: false, sunMap: 2048, plants: 1, whole: 1, bits: 1, hasFineGround: true, clods: 1, cars: "whole", isBare: false, view: Infinity };
const levels: Partial<Record<QualityLevel, Level>> = {
    [QualityLevel.Minimum]: { storm: [15, 6], sky: 0.3, skyRatio: 1.25, isCoarse: true, sunMap: 1024, plants: 1, whole: 0.2, bits: 0.2, hasFineGround: false, clods: 0, cars: "bare", isBare: true, view: 620 },
    [QualityLevel.Low]: { storm: [32, 11], sky: 0.32, skyRatio: 1.25, isCoarse: true, sunMap: 1024, plants: 0.55, whole: 0.6, bits: 0.6, hasFineGround: true, clods: 0.3, cars: "plain", isBare: false, view: Infinity },
    [QualityLevel.Medium]: { storm: [40, 15], sky: 0.36, skyRatio: 1.25, isCoarse: false, sunMap: 1536, plants: 0.8, whole: 0.8, bits: 0.8, hasFineGround: true, clods: 1, cars: "whole", isBare: false, view: Infinity },
};

export const readLevel = (level: QualityLevel): Level => levels[level] ?? high;

/** What the picture is drawn with now, for what stands over it. */
export const drawing = { isBare: false };

/** The levels from the plainest to the finest. */
export const rungs = [QualityLevel.Minimum, QualityLevel.Low, QualityLevel.Medium, QualityLevel.High] as const;

/** The rung a computer begins on: the picture is always whole, so a card with
 *  a screen of many dots, and any computer without one, takes the plainer level.
 *  The plainest is a phone's. In millions of dots: 1080p has 2.1, 1440p 3.7, 4K 8.3. */
export const pickStart = (dots: number, isGraphicsCard: boolean) => (isGraphicsCard && dots <= 3 ? 2 : 1);
/** The dots of this screen, in millions: a small window may fill it later. */
export const readDots = () => (screen.width * screen.height * window.devicePixelRatio ** 2) / 1e6;

/** The rung a page begins on: what it was found to hold, or the one the engine
 *  was given to start at. A phone begins on the plainest: a round that stutters is lost. */
export const readFirst = ({ held, active, isTouch }: { held: number | undefined; active: QualityLevel; isTouch: boolean }) =>
    held ?? Math.max(0, Math.min(isTouch ? 0 : 2, rungs.findIndex((level) => level === active)));

/** Lines of the picture at the lowest levels on a small screen, whose own dots
 *  to a pixel say nothing of what its card holds. */
const lines = { [QualityLevel.Minimum]: 600, [QualityLevel.Low]: 680, [QualityLevel.Medium]: 780 } as const;
/** The share of them a phone's picture may fall to: 540 of Minimum's. */
export const leastShare = 0.9;
/** Dots to a pixel of the page that give a level its lines on a screen `short` pixels high. */
export const readRatio = (level: keyof typeof lines, short: number) => Math.round((lines[level] / Math.max(1, short)) * 100) / 100;

//  The rung this machine was found to hold, for its next visit.
const heldAt = "too-close.held";
export function readHeld(): number | undefined {
    try {
        const held = localStorage.getItem(heldAt);
        return held !== null && Number(held) in rungs ? Number(held) : undefined;
    } catch {
        return undefined;
    }
}
export function keepHeld(rung: number) {
    try {
        localStorage.setItem(heldAt, String(rung));
    } catch {
        //  A window that keeps nothing finds it again next time.
    }
}
