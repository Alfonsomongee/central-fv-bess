/**
 * Free area of the main view (T15): the scene fills the screen, but the step's text panel, the top bar
 * and the bottom bar cover part of it. The camera shifts its projection so that the point a step looks
 * at lands in the middle of what is left, instead of behind the text.
 */
import type { PerspectiveCamera } from "three";

/** Pixels of the canvas that the chrome covers on each side. */
export interface FreeAreaInsets {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export const NO_INSETS: FreeAreaInsets = { left: 0, top: 0, right: 0, bottom: 0 };

export function freeAreaCentre(width: number, height: number, insets: FreeAreaInsets): { x: number; y: number } {
  return {
    x: (insets.left + (width - insets.right)) / 2,
    y: (insets.top + (height - insets.bottom)) / 2,
  };
}

/**
 * Shifts the camera's projection (`setViewOffset`) so that the centre of its view falls on the centre of the
 * free area. With no insets the offset is cleared and the camera is the plain one again.
 */
export function applyFreeArea(camera: PerspectiveCamera, width: number, height: number, insets: FreeAreaInsets): void {
  const centre = freeAreaCentre(width, height, insets);
  const dx = centre.x - width / 2;
  const dy = centre.y - height / 2;
  if (dx === 0 && dy === 0) {
    camera.clearViewOffset();
  } else {
    // The window of the full image that is drawn moves opposite to the shift of the content.
    camera.setViewOffset(width, height, -dx, -dy, width, height);
  }
  camera.updateProjectionMatrix();
}
