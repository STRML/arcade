import type { LookPick } from "@spawnite/engine";
import { overcast } from "@spawnite/engine/looks/overcast";

/** The frame's finish. The storm lights and airs its own scene, so the
 *  rig's sun, fill and fog stand down. */
export const stormLook = {
    base: overcast,
    environment: { intensity: 0 },
    sun: 0,
    fill: 0,
    exposure: 1.1,
    sunShadows: false,
    fog: false,
    bloom: { intensity: 0.55, threshold: 1.1 },
    ambientOcclusion: false,
    vignette: { offset: 0.32, darkness: 0.28 },
    grading: { hue: 0, saturation: 0.08, brightness: 0, contrast: 0.05 },
    characterLight: false,
} satisfies LookPick;
