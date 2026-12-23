import type { DirectionalLightShadow } from "three/webgpu";
import { reference, renderGroup, texture, vec2 } from "three/tsl";

//  The film's shadow edge: seven taps each way under a tent, each already
//  smoothed between its texels by the card, so no step and no grain is left.

type Any = any;
const tent = [1, 2, 3, 4, 3, 2, 1];
/** Texels from one tap to the next. */
const apart = 1.2;

/** `sun.shadow.filterNode = filmShadow` */
export const filmShadow = ({ depthTexture, shadowCoord, shadow }: { depthTexture: Any; shadowCoord: Any; shadow: DirectionalLightShadow }): Any => {
    const texel = vec2(apart).div((reference as Any)("mapSize", "vec2", shadow).setGroup(renderGroup)).toVar();
    let sum: Any;
    tent.forEach((across, u) =>
        tent.forEach((down, v) => {
            const lit = (texture(depthTexture, shadowCoord.xy.add(texel.mul(vec2(u - 3, v - 3)))) as Any).compare(shadowCoord.z).mul(across * down);
            sum = sum ? sum.add(lit) : lit;
        }),
    );
    return sum.div(256);
};
