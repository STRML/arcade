import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    Fn,
    max,
    mix,
    normalize,
    smoothstep,
    abs,
    vec3,
    vec4,
} from "three/tsl";
import { createAtmosphere, skyBehind } from "./storm/atmosphere";

/** The one picture of the sky and the funnel, which the dome, the funnel's
 *  card and every reflection sample. */
export const atmosphere = createAtmosphere();

/** The sky a mirrored ray meets: the picture where the ray lands on the
 *  screen, the plain sky where it does not. */
export const readReflectedSky = /*@__PURE__*/ Fn(([ray, softness]: [any, any]) => {
    const way = normalize(vec3(ray.x, max(ray.y, 0.03), ray.z));
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(way, 0)));
    const at = vec3(
        clip.x.div(clip.w).mul(0.5).add(0.5),
        clip.y.div(clip.w).mul(-0.5).add(0.5),
        clip.w,
    ).toVar();
    const seen = (atmosphere.picture.sample(at.xy) as any).level(0).rgb;
    const share = smoothstep(0.5, 0.42, abs(at.x.sub(0.5)))
        .mul(smoothstep(0.5, 0.42, abs(at.y.sub(0.5))))
        .mul(at.z.greaterThan(0).select(1, 0));
    return mix(skyBehind(way), seen, share.mul(softness.oneMinus()));
});
