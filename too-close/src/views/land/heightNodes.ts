import { abs, float, Fn, fract, min, sin, smoothstep, vec2 } from "three/tsl";
import { roadHalf, roadSpacing } from "../../world/land";

//  The land's height, the shader's copy of `readHeight`: the two change
//  together.

/** Metres from the nearest road's centre line, along x and z. */
export const readRoadOff = /*@__PURE__*/ Fn(([p]: [any]) =>
    abs(fract(p.div(roadSpacing).add(0.5)).sub(0.5)).mul(roadSpacing) as any,
);

export const readHeightNode = /*@__PURE__*/ Fn(([p]: [any]) => {
    const { x, y: z } = p;
    const roll = sin(x.mul(0.0131).add(1.3))
        .mul(sin(z.mul(0.0113).add(0.4)))
        .mul(2.1)
        .add(sin(x.mul(0.031).add(z.mul(0.019))).mul(0.75))
        .add(sin(z.mul(0.047).sub(x.mul(0.023)).add(2.1)).mul(0.4));
    const off = readRoadOff(p) as any;
    const road = min(off.x, off.y);
    const bank = float(1).sub(smoothstep(roadHalf + 0.6, roadHalf + 5, road));
    const ditch = smoothstep(roadHalf + 2, roadHalf + 6, road).mul(
        float(1).sub(smoothstep(roadHalf + 6, roadHalf + 11, road)),
    );
    return roll.add(bank.mul(0.75)).sub(ditch.mul(0.45));
});

export const readGroundNormal = /*@__PURE__*/ Fn(([p]: [any]) => {
    const e = 0.6;
    const dx = readHeightNode(p.add(vec2(e, 0))).sub(readHeightNode(p.sub(vec2(e, 0))));
    const dz = readHeightNode(p.add(vec2(0, e))).sub(readHeightNode(p.sub(vec2(0, e))));
    return vec2(dx.div(-2 * e), dz.div(-2 * e));
});
