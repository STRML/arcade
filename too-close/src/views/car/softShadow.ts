import type { DirectionalLightShadow } from "three/webgpu";
import { floor, reference, renderGroup, texture, vec2 } from "three/tsl";

//  three's own filter turns five taps by a fixed noise at every pixel, which
//  leaves a grid of dots in each soft edge. Nine taps, weighed by where the
//  point lies between texels, make the same edge smooth.

type Any = any;
/** `sun.shadow.filterNode = softShadow` */
export const softShadow = ({ depthTexture, shadowCoord, shadow }: { depthTexture: Any; shadowCoord: Any; shadow: DirectionalLightShadow }): Any => {
    const size = (reference as Any)("mapSize", "vec2", shadow).setGroup(renderGroup);
    const at = shadowCoord.xy.mul(size).toVar();
    const base = floor(at.add(0.5)).toVar();
    const s = at.add(0.5).sub(base).toVar();
    const corner = base.sub(0.5).toVar();
    const weights = [s.mul(-3).add(4), vec2(7), s.mul(3).add(1)].map((w: Any) => w.toVar());
    const spots = [s.mul(-2).add(3).div(weights[0]).sub(2), s.add(3).div(7), s.div(weights[2]).add(2)].map((w: Any) => w.toVar());
    let sum: Any;
    for (let u = 0; u < 3; u++)
        for (let v = 0; v < 3; v++) {
            const spot = corner.add(vec2(spots[u].x, spots[v].y)).div(size);
            const lit = (texture(depthTexture, spot) as Any).compare(shadowCoord.z).mul(weights[u].x).mul(weights[v].y);
            sum = sum ? sum.add(lit) : lit;
        }
    return sum.div(144);
};
