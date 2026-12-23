import { Frustum, Matrix4, type PerspectiveCamera } from "three";

//  What the camera could see, so the crowds on the land leave out the rest.

const frustum = new Frustum();
const seenBy = new Matrix4();
const inverse = new Matrix4();

/** Reads where the camera looks now. */
export function lookFrom(camera: PerspectiveCamera) {
    inverse.copy(camera.matrixWorld).invert();
    frustum.setFromProjectionMatrix(seenBy.multiplyMatrices(camera.projectionMatrix, inverse), camera.coordinateSystem, camera.reversedDepth);
}

/** Whether a ball at x, y, z could be in the picture. */
export function isInSight(x: number, y: number, z: number, radius: number) {
    for (const { normal, constant } of frustum.planes) if (normal.x * x + normal.y * y + normal.z * z + constant < -radius) return false;
    return true;
}
