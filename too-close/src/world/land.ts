//  The land: gently rolling fields cut by a grid of raised roads. Plain
//  arithmetic, so the room, a page and the ground's shader agree.

/** Metres between two roads, both ways. */
export const roadSpacing = 220;
/** Half a road's paved width. */
export const roadHalf = 5.2;
/** The land a car may drive on, half its width. */
export const landEdge = 720;

/** How far `value` lies from the nearest road's centre line. */
export function measureRoad(value: number) {
    const share = value / roadSpacing;
    return Math.abs(share - Math.round(share)) * roadSpacing;
}

function smooth(from: number, to: number, value: number) {
    const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return share * share * (3 - 2 * share);
}

/** The ground's height at `x`, `z`, metres. */
export function readHeight(x: number, z: number) {
    const roll =
        2.1 * Math.sin(x * 0.0131 + 1.3) * Math.sin(z * 0.0113 + 0.4) +
        0.75 * Math.sin(x * 0.031 + z * 0.019) +
        0.4 * Math.sin(z * 0.047 - x * 0.023 + 2.1);
    //  A road keeps the long roll, flattens the short one, and stands on a
    //  bank with a ditch beside it: a car that crosses one hops.
    const road = Math.min(measureRoad(x), measureRoad(z));
    const bank = 1 - smooth(roadHalf + 0.6, roadHalf + 5, road);
    const ditch =
        smooth(roadHalf + 2, roadHalf + 6, road) *
        (1 - smooth(roadHalf + 6, roadHalf + 11, road));
    return roll + bank * 0.75 - ditch * 0.45;
}

export function isOnRoad(x: number, z: number) {
    return Math.min(measureRoad(x), measureRoad(z)) < roadHalf + 0.5;
}
