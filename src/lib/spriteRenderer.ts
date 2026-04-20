/**
 * Sprite sheet renderer.
 * Handles frame selection and canvas drawing for a 112x96 sprite sheet
 * with 7 columns x 3 rows (down/up/right), each frame 16x32px.
 */
import type { Direction, AnimState } from '../types';

export const FRAME_W = 16;
export const FRAME_H = 32;

const ROW_MAP: Record<Direction, number> = { down: 0, up: 1, right: 2, left: 2 };
const WALK_FRAMES = [0, 1, 2, 1];

/** Returns the sprite column for the current animation state and frame counter */
export function getFrameCol(state: AnimState, frameCount: number): number {
  if (state === 'idle') return 0;
  if (state === 'walk') return WALK_FRAMES[frameCount % 4];
  if (state === 'typing') return 4 + (frameCount % 2);
  return 5 + (frameCount % 2); // reading
}

/** Returns the sprite row for the given direction */
export function getFrameRow(direction: Direction): number {
  return ROW_MAP[direction];
}

/** Frame duration in ms per animation state. 0 = static (no cycling). */
export function getFrameDuration(state: AnimState): number {
  if (state === 'walk') return 150;
  if (state === 'typing') return 300;
  if (state === 'reading') return 400;
  return 0;
}

/** Draw one sprite frame to the canvas */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  direction: Direction,
  col: number,
  scale: number,
) {
  const row = getFrameRow(direction);
  const w = FRAME_W * scale;
  const h = FRAME_H * scale;

  ctx.clearRect(0, 0, w, h);
  ctx.save();

  // Flip horizontally for left-facing (reuses the right-facing row)
  if (direction === 'left') {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }

  ctx.drawImage(img, col * FRAME_W, row * FRAME_H, FRAME_W, FRAME_H, 0, 0, w, h);
  ctx.restore();
}
