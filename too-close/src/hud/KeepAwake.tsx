import { useEffect } from "react";

/** Holds the screen lit through a round, where the browser and the page it
 *  stands in allow it. The browser lets go whenever the page is hidden. */
export function KeepAwake({ isDriving }: { isDriving: boolean }) {
    useEffect(() => {
        if (!isDriving || !("wakeLock" in navigator)) return;
        let isDone = false;
        let lock: WakeLockSentinel | undefined;
        const ask = async () => {
            if (document.visibilityState !== "visible" || (lock && !lock.released)) return;
            try {
                const given = await navigator.wakeLock.request("screen");
                if (isDone) void given.release();
                else lock = given;
            } catch {
                //  Refused: the screen dims as the phone is set to.
            }
        };
        const onShown = () => void ask();
        onShown();
        document.addEventListener("visibilitychange", onShown);
        return () => {
            isDone = true;
            document.removeEventListener("visibilitychange", onShown);
            void lock?.release();
        };
    }, [isDriving]);
    return null;
}
