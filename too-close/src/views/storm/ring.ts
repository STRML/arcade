import { Color } from "three";
import { atan, float, fract, smoothstep, uniform } from "three/tsl";
import { CarMode, liftRadius } from "../../car/drive";
import { RoundPhase } from "../../round/roundRecord";
import { shown } from "../scene";
import { readPaint } from "../car/paints";
import { stormUniforms } from "./atmosphere";

/** The one line on the ground: over it the funnel takes a car. It goes with
 *  the storm and never changes size, and it burns in the paint of whoever is
 *  closest, as the storm does: with nobody there, in its own. */
export const ringUniforms = {
    /** A touch outside the true line: the band says where it gets
     *  dangerous, and the last metre is the driver's to feel. */
    radius: uniform(liftRadius + 1.3),
    color: uniform(new Color("#ff8a1c")),
    strength: uniform(0),
};

/** The line's broken strokes at a place on the ground, 0 to 1: they run round
 *  with the wind. */
export const readStroke = (at: any): any => {
    const round = atan(at.y.sub(stormUniforms.foot.y), at.x.sub(stormUniforms.foot.x)).mul(26 / (Math.PI * 2));
    const stroke = fract(round.sub((stormUniforms.seconds as any).mul(0.55))) as any;
    return float(smoothstep(0, 0.05, stroke).mul(smoothstep(0.72, 0.66, stroke)));
};

const own = new Color("#ff8a1c");
const paint = new Color();
let seat = -2;

export function stepRing() {
    const { mine, closest } = shown;
    const holds = closest && closest.mode === CarMode.Ground && shown.phase === RoundPhase.Storm ? closest : undefined;
    if ((holds?.seat ?? -1) !== seat) {
        seat = holds?.seat ?? -1;
        paint.copy(own);
        if (holds) {
            const { h, s } = paint.set(readPaint(holds.paint)).getHSL({ h: 0, s: 0, l: 0 });
            paint.setHSL(h, Math.min(1, s * 1.2), 0.55);
        }
    }
    ringUniforms.color.value.lerp(paint, 1 - Math.exp(-shown.delta * 12));
    const isOn = shown.phase === RoundPhase.Storm || shown.phase === RoundPhase.Ready;
    //  It burns up as I come to it, so the last metres are read off the ground.
    const near = mine && mine.mode === CarMode.Ground ? Math.max(0, Math.min(1, 1 - (mine.distance - liftRadius - 2) / 26)) : 0;
    const goal = isOn ? 0.5 + near * near * 0.75 : 0;
    ringUniforms.strength.value += (goal - ringUniforms.strength.value) * Math.min(1, shown.delta * 4);
}
