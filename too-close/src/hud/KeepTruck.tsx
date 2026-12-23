import { sendCommand, useWorld, useWorldRead } from "@spawnite/engine";
import { useEffect, useRef } from "react";
import { trucks } from "../car/trucks";
import { readMyPaint } from "../round/roundRecord";

const key = "too-close-truck";

/** The truck this tab drove last, asked for in each room it comes to: a quick
 *  match is another room, and so is the lobby again. */
export function KeepTruck() {
    const world = useWorld();
    const paint = useWorldRead(readMyPaint);
    const hasAsked = useRef(false);
    useEffect(() => {
        if (paint < 0) return;
        try {
            const kept = sessionStorage.getItem(key);
            if (hasAsked.current) sessionStorage.setItem(key, String(paint));
            else if (kept !== null && Number(kept) !== paint) void sendCommand(world, trucks.commands.keepTruck, { paint: Number(kept) });
        } catch {
            //  A browser that keeps nothing gives the first free truck.
        }
        hasAsked.current = true;
    }, [paint, world]);
    return null;
}
