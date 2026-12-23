//  A held session steps the game picture by picture, slower than real time.
//  There the interface's own animations follow the game's seconds, so that a
//  recording shows them at the speed a player sees.
const isHeld = typeof location !== "undefined" && new URLSearchParams(location.search).has("held");

const born = new WeakMap<Animation, number>();

/** Puts every running animation of the game's own interface at its age in game
 *  seconds. The app's own, such as the loading screen, keep their time. */
export function holdAnimations(seconds: number) {
    if (!isHeld) return;
    for (const root of document.querySelectorAll(".chase, .line")) for (const each of root.getAnimations({ subtree: true })) {
        let start = born.get(each);
        if (start === undefined) {
            born.set(each, (start = seconds));
            each.pause();
        }
        const age = (seconds - start) * 1000;
        if (age >= Number(each.effect?.getComputedTiming().endTime ?? 0)) each.finish();
        else each.currentTime = age;
    }
}
