import { Lighting, Views } from "@spawnite/engine";
import { ChaseHud } from "../hud/ChaseHud";
import { StormViews } from "../views/StormViews";
import { stormLook } from "../views/stormLook";

export { game } from "../game";

/** The storm over the fields. */
export function Play() {
    return (
        <>
            <Lighting look={stormLook} sky={false} />
            <Views>
                <StormViews />
                <ChaseHud />
            </Views>
        </>
    );
}
