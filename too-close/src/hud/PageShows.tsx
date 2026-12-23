import { sendCommand, useLoading, useWorld } from "@spawnite/engine";
import { useEffect } from "react";
import { cars } from "../car/cars";

/** Tells the room that this page's first picture comes now: its loading screen goes once the shaders are
 *  built, 0.3 s and more after this. From here on the room leaves its car where it stands. */
export function PageShows() {
    const world = useWorld();
    const isBuilt = useLoading((state) => state.shadersCompiled);
    useEffect(() => {
        if (isBuilt) void sendCommand(world, cars.commands.pageShows, {});
    }, [isBuilt, world]);
    return null;
}
