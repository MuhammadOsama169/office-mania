/**
 * Movement logic for agents.
 * Two modes: AI roaming (random waypoints within a room rect) and
 * keyboard-driven (allowed across any walkable area, with wall blockers).
 */
import type { Direction, AnimState } from '../types';

const AI_SPEED = 0.9;
const KB_SPEED = 2;

export interface Position { x: number; y: number }
export interface Bounds { minX: number; maxX: number; minY: number; maxY: number }

/** Composite walkable region.
 *  - `rooms`: allowed rects (each room's interior floor).
 *  - `openings`: allowed rects bridging rooms (doorway gaps).
 *  - `blockers`: rects that are NOT walkable even if inside a room/opening (walls, furniture collision).
 *  A point is walkable iff NOT inside any blocker AND IS inside any room or opening. */
export interface MoveBounds {
  rooms: Bounds[];
  openings: Bounds[];
  blockers?: Bounds[];
}

export function isWalkable(x: number, y: number, bounds: MoveBounds): boolean {
  if (bounds.blockers) {
    for (const r of bounds.blockers) {
      if (x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY) return false;
    }
  }
  for (const r of bounds.rooms) {
    if (x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY) return true;
  }
  for (const r of bounds.openings) {
    if (x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY) return true;
  }
  return false;
}

/** Pick a random point within a single bounding rect. */
export function randomTarget(bounds: Bounds): Position {
  return {
    x: bounds.minX + Math.random() * (bounds.maxX - bounds.minX),
    y: bounds.minY + Math.random() * (bounds.maxY - bounds.minY),
  };
}

/** Get the facing direction for movement from pos toward target */
export function directionToward(from: Position, to: Position): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** Pick a random idle state after arriving */
export function randomIdleState(): AnimState {
  const states: AnimState[] = ['idle', 'typing', 'reading', 'idle', 'idle'];
  return states[Math.floor(Math.random() * states.length)];
}

/** Move position one step toward target. Returns true if arrived. */
export function stepToward(pos: Position, target: Position): boolean {
  const dx = target.x - pos.x;
  const dy = target.y - pos.y;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist < AI_SPEED) {
    pos.x = target.x;
    pos.y = target.y;
    return true;
  }

  pos.x += (dx / dist) * AI_SPEED;
  pos.y += (dy / dist) * AI_SPEED;
  return false;
}

/** Apply keyboard input to position, respecting walkable bounds.
 *  On block, slides along the blocked axis by retrying x-only then y-only. */
export function applyKeyboard(
  pos: Position,
  keysDown: Set<string>,
  keyMap: [string, string, string, string],
  bounds: MoveBounds,
): { direction: Direction; moving: boolean } {
  const [kUp, kDown, kLeft, kRight] = keyMap;
  let dx = 0, dy = 0;

  if (keysDown.has(kUp)) dy -= KB_SPEED;
  if (keysDown.has(kDown)) dy += KB_SPEED;
  if (keysDown.has(kLeft)) dx -= KB_SPEED;
  if (keysDown.has(kRight)) dx += KB_SPEED;

  if (dx === 0 && dy === 0) return { direction: 'down', moving: false };

  // Movement uses "feet" position (bottom-center of sprite) for walkability checks
  // so rects can be drawn in natural floor coordinates.
  const FEET_X = 24;
  const FEET_Y = 80;

  const nx = pos.x + dx;
  const ny = pos.y + dy;
  if (isWalkable(nx + FEET_X, ny + FEET_Y, bounds)) {
    pos.x = nx; pos.y = ny;
  } else if (dx !== 0 && isWalkable(nx + FEET_X, pos.y + FEET_Y, bounds)) {
    pos.x = nx;
  } else if (dy !== 0 && isWalkable(pos.x + FEET_X, ny + FEET_Y, bounds)) {
    pos.y = ny;
  }

  const direction: Direction = Math.abs(dx) >= Math.abs(dy)
    ? (dx > 0 ? 'right' : 'left')
    : (dy > 0 ? 'down' : 'up');

  return { direction, moving: true };
}
