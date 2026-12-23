/** A screen under a finger: small, and often on a slow line. It fetches its
 *  pictures at half size, and those its first view does without after the lobby. */
export const isPhone = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
