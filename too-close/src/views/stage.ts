import type { World } from "@spawnite/engine/core";
import type { Object3D } from "three";

/** What the scene is made of, by what a player would call it. */
export type Part = "storm" | "land" | "grass" | "props" | "cars" | "bits";

/** Held for the test page (src/probe), which stands the cars where the scene is
 *  dearest and takes its parts away in turn. Nothing sets `place` in the game. */
export const stage: {
    parts?: Record<Part, Object3D[]>;
    /** Once a picture, after the cars are placed and before the camera. */
    place?: (world: World, renderer: unknown) => void;
    /** Whether the storm's own picture is left undrawn. */
    isSkyOff?: boolean;
    /** Draws the leaner round a slow phone gets, or the usual one. */
    setLean?: (isLean: boolean) => void;
} = {};
