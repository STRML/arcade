import { PointLight, type HemisphereLight } from "three/webgpu";
import { shown } from "../scene";
import { stormUniforms } from "./atmosphere";

//  Light that is not the sun's: a sheet of lightning inside the cloud every
//  few seconds, and the blue-green arc of a power pole as it goes down.

const roll = (at: number) => {
    const value = Math.sin(at * 127.1 + 11.7) * 43758.5453;
    return value - Math.floor(value);
};
/** Seconds in which at most one sheet goes. */
const slot = 4.2;
/** A stutter: how bright so long after it began. */
const flicker = (age: number) =>
    age < 0 || age > 0.75
        ? 0
        : Math.max(
              Math.exp(-age * 22),
              age > 0.09 ? 0.75 * Math.exp(-(age - 0.09) * 15) : 0,
              age > 0.27 ? Math.exp(-(age - 0.27) * 8) : 0,
          );

export const arc = new PointLight("#dbe9ff", 0, 40, 1.8);
let arcAge = 9;

/** A pole went down at this place. */
export function strikeArc(x: number, y: number, z: number) {
    arc.position.set(x, y, z);
    arcAge = 0;
}

export function stepLightning(sky: HemisphereLight, skyLight: number) {
    //  The same sheet on every page: from the round's own clock.
    const now = Math.max(0, shown.stormClock);
    const turn = Math.floor(now / slot);
    const key = shown.seed + turn * 17.3;
    const goes = roll(key) < 0.62;
    const begins = turn * slot + roll(key + 3) * (slot - 0.8);
    const light = goes ? flicker(now - begins) * (0.55 + roll(key + 5) * 0.6) : 0;
    const angle = roll(key + 7) * Math.PI * 2;
    const far = 40 + roll(key + 9) * 260;
    stormUniforms.flash.value.set(shown.storm.x + Math.cos(angle) * far, shown.storm.z + Math.sin(angle) * far, light * 2.6, 0);
    sky.intensity = skyLight + light * 2.2;
    arcAge += shown.delta;
    arc.intensity = arcAge < 0.7 ? 620 * flicker(arcAge) * (0.7 + 0.3 * Math.sin(arcAge * 190)) : 0;
}

//  Dev only: a tool holds the flash lit to take its still.
if (import.meta.env?.DEV && typeof window !== "undefined") Object.assign(window, { lightDev: { flash: stormUniforms.flash.value, storm: stormUniforms } });
