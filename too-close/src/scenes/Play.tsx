import { Lighting, Views } from "@spawnite/engine";
import { ChaseHud } from "../hud/ChaseHud";
import { StormViews } from "../views/StormViews";
import { stormLook } from "../views/stormLook";

export { game } from "../game";

/** The engine's sun is out (views/stormLook.ts), yet it lays out 144 MB for the shadows that sun
 *  would throw: a phone has none to spare. */
const unlit = globalThis.matchMedia?.("(pointer: coarse)").matches ? { farShadowMapSize: 0, cachedShadowMapSize: 0 } : {};

/** The storm over the fields. */
export function Play() {
    return (
        <>
            <Lighting look={stormLook} sky={false} {...unlit} />
            <Views>
                <StormViews />
                <ChaseHud />
            </Views>
        </>
    );
}
