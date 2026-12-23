import { useFullscreen } from "@spawnite/engine";
import { useEffect } from "react";

type Turns = ScreenOrientation & { lock?: (to: "landscape") => Promise<void> };

/** Holds a phone's picture wide while the game fills the screen, its own page's or
 *  the player app's around it, also where the phone itself is set to stay upright.
 *  An iPhone cannot, and a page that frames the game has to allow it: there the
 *  game plays however the phone is held. */
export function HoldWide({ isTouch }: { isTouch: boolean }) {
    const { isFullscreen } = useFullscreen();
    useEffect(() => {
        if (!isTouch || !isFullscreen) return;
        //  Refused by the browser or the page around it: nothing to undo.
        (screen.orientation as Turns | undefined)?.lock?.("landscape").catch(() => {});
    }, [isTouch, isFullscreen]);
    return null;
}
