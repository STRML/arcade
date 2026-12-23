import { Vector3, type PerspectiveCamera } from "three";
import { shown } from "./scene";

const at = new Vector3();
/** The camera the picture is drawn with. */
export const sight: { camera?: PerspectiveCamera } = {};

/** Whether the picture shows that place: in the frame, and not behind the
 *  funnel. */
export function isSeen(x: number, y: number, z: number) {
    const { camera } = sight;
    if (!camera) return true;
    at.set(x, y, z).project(camera);
    if (Math.abs(at.x) > 0.95 || Math.abs(at.y) > 1.2 || at.z > 1) return false;
    const { storm } = shown;
    const wayX = x - camera.position.x;
    const wayZ = z - camera.position.z;
    const far = Math.hypot(wayX, wayZ) || 1;
    const stormX = storm.x - camera.position.x;
    const stormZ = storm.z - camera.position.z;
    const along = (stormX * wayX + stormZ * wayZ) / far;
    const off = Math.abs(stormX * wayZ - stormZ * wayX) / far;
    return !(along > 0 && along < far - 8 && off < 13);
}
