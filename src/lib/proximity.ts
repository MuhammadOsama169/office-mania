/**
 * Proximity checks for chest interaction and combat.
 */

export interface Pos { x: number; y: number }

export function isNearby(a: Pos, b: Pos, radius: number): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy <= radius * radius;
}

export function findNearest(from: Pos, targets: Pos[], maxRadius: number): number {
  let closest = -1;
  let closestDist = maxRadius * maxRadius;
  for (let i = 0; i < targets.length; i++) {
    const dx = from.x - targets[i].x;
    const dy = from.y - targets[i].y;
    const dist = dx * dx + dy * dy;
    if (dist < closestDist) {
      closestDist = dist;
      closest = i;
    }
  }
  return closest;
}
