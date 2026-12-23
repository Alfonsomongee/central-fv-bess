/** The shots of the tour. Built from the layout, so that they follow the plant if it changes. */
import type { CameraPose } from "../../scene/cameras";
import type { Shot } from "./Rig";

/** Focal length of the framings that the equipment and the tour share. */
export const HOUSE_FOCAL_MM = 27;

export const shotOf = (pose: CameraPose, focalMm = HOUSE_FOCAL_MM): Shot => ({ from: { ...pose, focalMm } });
