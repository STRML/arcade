import { readHeight } from "../../world/land";
import { shown } from "../scene";
import type { createDebris } from "../land/debris";
import { puff } from "./particles";

//  The funnel's foot tears up the ground it stands on: sods and clods leave
//  its edge all the time, some flung out and some carried up.

let owed = 0;
const perSecond = 34;

export function stepFootTear(debris: ReturnType<typeof createDebris>) {
    const { storm, mine } = shown;
    if (shown.stormClock <= 0 || !mine || mine.distance > 170) return;
    owed = Math.min(6, owed + shown.delta * perSecond);
    for (; owed >= 1; owed--) {
        const angle = Math.random() * Math.PI * 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const out = 15 + Math.random() * 4.5;
        const x = storm.x + c * out;
        const z = storm.z + s * out;
        const y = readHeight(x, z) + 0.2;
        const isTaken = Math.random() < 0.45;
        const round = 9 + Math.random() * 9;
        const away = isTaken ? 3 : 4 + Math.random() * 6;
        const vx = storm.vx * 0.6 - s * round + c * away;
        const vz = storm.vz * 0.6 + c * round + s * away;
        const size = 0.22 + Math.random() ** 2 * 0.75;
        const shade = 0.6 + Math.random() * 0.8;
        const isSod = Math.random() < 0.4;
        debris.tear(x, y, z, vx, 7 + Math.random() * 8, vz, size, size * (0.45 + Math.random() * 0.4), size * (0.8 + Math.random() * 0.7), (isSod ? 0.06 : 0.085) * shade, (isSod ? 0.065 : 0.056) * shade, (isSod ? 0.022 : 0.034) * shade, isTaken);
        if (Math.random() < 0.55) puff(x + c * 3, y + 0.3, z + s * 3, vx * 0.6 + c * 3, 1 + Math.random() * 2.5, vz * 0.6 + s * 3, 1.1, 1.9, 0.42, 0, 0.42);
    }
    debris.flush();
}
