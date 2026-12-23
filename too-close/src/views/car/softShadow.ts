import type { DirectionalLightShadow } from "three/webgpu";
import { reference, renderGroup, texture, vec2 } from "three/tsl";

//  4-tap rotated/bilinear PCF shadow filter: smooth low-sun shadow edges at
//  less than half the texture bandwidth of the 9-tap 3x3 kernel.

type Any = any;
/** `sun.shadow.filterNode = softShadow` */
export const softShadow = ({ depthTexture, shadowCoord, shadow }: { depthTexture: Any; shadowCoord: Any; shadow: DirectionalLightShadow }): Any => {
    const texel = (reference as Any)("mapSize", "vec2", shadow).setGroup(renderGroup).reciprocal().toVar();
    const o = 0.85;
    const t0 = (texture(depthTexture, shadowCoord.xy.add(texel.mul(vec2(-o, -0.35)))) as Any).compare(shadowCoord.z);
    const t1 = (texture(depthTexture, shadowCoord.xy.add(texel.mul(vec2(0.35, -o)))) as Any).compare(shadowCoord.z);
    const t2 = (texture(depthTexture, shadowCoord.xy.add(texel.mul(vec2(o, 0.35)))) as Any).compare(shadowCoord.z);
    const t3 = (texture(depthTexture, shadowCoord.xy.add(texel.mul(vec2(-0.35, o)))) as Any).compare(shadowCoord.z);
    return t0.add(t1).add(t2).add(t3).mul(0.25);
};
