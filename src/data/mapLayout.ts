/**
 * Top-down office floor-plan layout.
 *
 * One shared world coordinate space. The scene is larger than the viewport;
 * the camera scrolls to keep the local player centered.
 *
 * Layout sketch (world = 1800 x 1200):
 *
 *   ┌────────────────┬──────────────┬──────────────┐
 *   │                │              │              │
 *   │   Conference   │   Office A   │   Office B   │
 *   │                │              │              │
 *   └──────┐  ┌──────┴─┐  ┌─────────┴┐  ┌──────────┘
 *          │  │        │  │          │  │
 *   ─────── corridor ──────────────────────────
 *          │  │        │  │          │  │
 *   ┌──────┘  └──────┬─┘  └─────────┬┘  └──────────┐
 *   │                │              │              │
 *   │    Kitchen     │   Office C   │   Office D   │
 *   │                │              │              │
 *   └────────────────┴──────────────┴──────────────┘
 */

import type { FurnitureItem, ChestAnchor } from '../types';

export const WORLD_W = 1800;
export const WORLD_H = 1200;
export const WALL_TH = 14;

export type RoomId = 'conference' | 'office_a' | 'office_b' | 'kitchen' | 'office_c' | 'office_d';

export interface Rect { minX: number; maxX: number; minY: number; maxY: number }

export interface Room {
  id: RoomId;
  name: string;
  /** Interior walkable rect (between walls, feet-coordinate friendly). */
  interior: Rect;
  /** Slight per-room floor tint — just a CSS filter applied to the base tile. */
  tint: string;
}

/* ── Room interiors (inside the wall rectangles) ─────────────────── */

const TOP_Y0 = WALL_TH;          // 14
const TOP_Y1 = 534;              // bottom of top rooms (above corridor top wall)
const CORRIDOR_Y0 = 548;         // below top corridor wall
const CORRIDOR_Y1 = 660;         // above bottom corridor wall
const BOT_Y0 = 674;              // below bottom corridor wall
const BOT_Y1 = WORLD_H - WALL_TH; // 1186

export const CORRIDOR: Rect = { minX: WALL_TH, maxX: WORLD_W - WALL_TH, minY: CORRIDOR_Y0, maxY: CORRIDOR_Y1 };

export const ROOMS: Room[] = [
  { id: 'conference', name: 'Conference · Green Zone',
    // sepia → hue-rotate(60deg) forces any grayscale floor into a green palette,
    // which pure hue-rotate can't do since grayscale has no hue to rotate.
    interior: { minX: WALL_TH,  maxX: 700,  minY: TOP_Y0, maxY: TOP_Y1 },
    tint: 'sepia(0.85) saturate(2.2) hue-rotate(60deg) brightness(1.05)' },
  { id: 'office_a',   name: 'Office A',
    interior: { minX: 714,      maxX: 1200, minY: TOP_Y0, maxY: TOP_Y1 },
    tint: 'hue-rotate(195deg) saturate(0.5) brightness(1.10)' },
  { id: 'office_b',   name: 'Office B',
    interior: { minX: 1214,     maxX: WORLD_W - WALL_TH, minY: TOP_Y0, maxY: TOP_Y1 },
    tint: 'hue-rotate(200deg) saturate(0.5) brightness(1.08)' },
  { id: 'kitchen',    name: 'Kitchen',
    interior: { minX: WALL_TH,  maxX: 580,  minY: BOT_Y0, maxY: BOT_Y1 },
    tint: 'hue-rotate(185deg) saturate(0.45) brightness(1.15)' },
  { id: 'office_c',   name: 'Office C',
    interior: { minX: 594,      maxX: 1140, minY: BOT_Y0, maxY: BOT_Y1 },
    tint: 'hue-rotate(195deg) saturate(0.5) brightness(1.10)' },
  { id: 'office_d',   name: 'Office D',
    interior: { minX: 1154,     maxX: WORLD_W - WALL_TH, minY: BOT_Y0, maxY: BOT_Y1 },
    tint: 'hue-rotate(200deg) saturate(0.5) brightness(1.08)' },
];

export function getRoom(id: RoomId): Room {
  const r = ROOMS.find((x) => x.id === id);
  if (!r) throw new Error(`unknown room ${id}`);
  return r;
}

/** Rooms where combat is disabled. Attackers cannot damage anyone inside, and
 *  characters inside cannot be damaged regardless of where the hit came from. */
export const GREEN_ZONE_ROOMS: RoomId[] = ['conference'];

export function isInGreenZone(x: number, y: number): boolean {
  for (const id of GREEN_ZONE_ROOMS) {
    const r = getRoom(id).interior;
    if (x >= r.minX && x <= r.maxX && y >= r.minY && y <= r.maxY) return true;
  }
  return false;
}

/* ── Doorways (walkable gaps bridging a room to the corridor) ───── */

const DOORWAY_W = 90;

export const DOORWAYS: Array<Rect & { room: RoomId }> = [
  // Top rooms → corridor (through the top corridor wall at y=534..548)
  { room: 'conference', minX: 200, maxX: 200 + DOORWAY_W, minY: TOP_Y1, maxY: CORRIDOR_Y0 },
  { room: 'office_a',   minX: 900, maxX: 900 + DOORWAY_W, minY: TOP_Y1, maxY: CORRIDOR_Y0 },
  { room: 'office_b',   minX: 1440, maxX: 1440 + DOORWAY_W, minY: TOP_Y1, maxY: CORRIDOR_Y0 },
  // Bottom rooms → corridor (through the bottom corridor wall at y=660..674)
  { room: 'kitchen',    minX: 200, maxX: 200 + DOORWAY_W, minY: CORRIDOR_Y1, maxY: BOT_Y0 },
  { room: 'office_c',   minX: 800, maxX: 800 + DOORWAY_W, minY: CORRIDOR_Y1, maxY: BOT_Y0 },
  { room: 'office_d',   minX: 1400, maxX: 1400 + DOORWAY_W, minY: CORRIDOR_Y1, maxY: BOT_Y0 },
];

/* ── Wall rectangles (visual + blocker) ─────────────────────────── */

export const WALLS: Rect[] = [
  // Outer walls
  { minX: 0, maxX: WORLD_W, minY: 0, maxY: WALL_TH },
  { minX: 0, maxX: WORLD_W, minY: WORLD_H - WALL_TH, maxY: WORLD_H },
  { minX: 0, maxX: WALL_TH, minY: 0, maxY: WORLD_H },
  { minX: WORLD_W - WALL_TH, maxX: WORLD_W, minY: 0, maxY: WORLD_H },

  // Interior verticals, top band
  { minX: 700, maxX: 714, minY: TOP_Y0, maxY: TOP_Y1 + (CORRIDOR_Y0 - TOP_Y1) }, // extends into corridor wall
  { minX: 1200, maxX: 1214, minY: TOP_Y0, maxY: CORRIDOR_Y0 },

  // Interior verticals, bottom band
  { minX: 580, maxX: 594, minY: CORRIDOR_Y1, maxY: BOT_Y1 },
  { minX: 1140, maxX: 1154, minY: CORRIDOR_Y1, maxY: BOT_Y1 },

  // Top corridor wall (y=534..548) with 3 doorway gaps for top rooms
  { minX: WALL_TH, maxX: 200, minY: TOP_Y1, maxY: CORRIDOR_Y0 },
  { minX: 200 + DOORWAY_W, maxX: 900, minY: TOP_Y1, maxY: CORRIDOR_Y0 },
  { minX: 900 + DOORWAY_W, maxX: 1440, minY: TOP_Y1, maxY: CORRIDOR_Y0 },
  { minX: 1440 + DOORWAY_W, maxX: WORLD_W - WALL_TH, minY: TOP_Y1, maxY: CORRIDOR_Y0 },

  // Bottom corridor wall (y=660..674) with 3 doorway gaps for bottom rooms
  { minX: WALL_TH, maxX: 200, minY: CORRIDOR_Y1, maxY: BOT_Y0 },
  { minX: 200 + DOORWAY_W, maxX: 800, minY: CORRIDOR_Y1, maxY: BOT_Y0 },
  { minX: 800 + DOORWAY_W, maxX: 1400, minY: CORRIDOR_Y1, maxY: BOT_Y0 },
  { minX: 1400 + DOORWAY_W, maxX: WORLD_W - WALL_TH, minY: CORRIDOR_Y1, maxY: BOT_Y0 },
];

/* ── Furniture + chest anchors, per room ─────────────────────────── */

const S = 3;
const SZ = {
  plant: { w: 16 * S, h: 32 * S },
  deskFront: { w: 48 * S, h: 32 * S },
  pc: { w: 16 * S, h: 32 * S },
  woodChair: { w: 16 * S, h: 32 * S },
  cushion: { w: 16 * S, h: 16 * S },
  coffeeTable: { w: 32 * S, h: 32 * S },
  wb: { w: 32 * S, h: 32 * S },
} as const;

const SPRITE = {
  plant: '/sprites/furniture/PLANT/PLANT.png',
  deskFront: '/sprites/furniture/DESK/DESK_FRONT.png',
  pcFrame: (f: number) => `/sprites/furniture/PC/PC_FRONT_ON_${(f % 3) + 1}.png`,
  chairBack: '/sprites/furniture/WOODEN_CHAIR/WOODEN_CHAIR_BACK.png',
  cushionSide: '/sprites/furniture/CUSHIONED_CHAIR/CUSHIONED_CHAIR_SIDE.png',
  coffeeTable: '/sprites/furniture/COFFEE_TABLE/COFFEE_TABLE.png',
  whiteboard: '/sprites/furniture/WHITEBOARD/WHITEBOARD.png',
};

/** One workstation = desk + PC + chair. Returns furniture items + a "desk drawer" chest anchor. */
function workstation(
  keyPrefix: string,
  roomId: RoomId,
  cx: number,   // center x of the desk
  deskY: number,
  pcFrame: number,
): { furniture: FurnitureItem[]; anchor: ChestAnchor } {
  const items: FurnitureItem[] = [];
  const deskX = cx - SZ.deskFront.w / 2;
  items.push({ key: `${keyPrefix}-desk`, sprite: SPRITE.deskFront,
    x: deskX, y: deskY, w: SZ.deskFront.w, h: SZ.deskFront.h });
  items.push({ key: `${keyPrefix}-pc`, sprite: SPRITE.pcFrame(pcFrame),
    x: cx - SZ.pc.w / 2, y: deskY - SZ.pc.h + 18, w: SZ.pc.w, h: SZ.pc.h,
    zIndex: Math.floor(deskY) + 1 });
  items.push({ key: `${keyPrefix}-chair`, sprite: SPRITE.chairBack,
    x: cx - SZ.woodChair.w / 2, y: deskY + SZ.deskFront.h + 2, w: SZ.woodChair.w, h: SZ.woodChair.h });
  const anchor: ChestAnchor = {
    x: deskX + SZ.deskFront.w + 8,
    y: deskY + SZ.deskFront.h - 20,
    label: 'Desk drawer',
    roomId,
  };
  return { furniture: items, anchor };
}

/** Build the full world furniture list + anchor list for the given pcFrame. */
export function buildFurniture(pcFrame: number): {
  furniture: FurnitureItem[];
  wallDecor: FurnitureItem[];
  anchors: ChestAnchor[];
} {
  const furniture: FurnitureItem[] = [];
  const wallDecor: FurnitureItem[] = [];
  const anchors: ChestAnchor[] = [];

  // ─── Conference room (top-left) ────────────────────────────────
  {
    const r = getRoom('conference').interior;
    const cx = (r.minX + r.maxX) / 2;
    const cy = (r.minY + r.maxY) / 2;
    // Center meeting table composed of 3 desks for length
    for (let i = 0; i < 3; i++) {
      furniture.push({ key: `conf-table-${i}`, sprite: SPRITE.deskFront,
        x: cx - (SZ.deskFront.w * 3) / 2 + i * SZ.deskFront.w,
        y: cy - SZ.deskFront.h / 2,
        w: SZ.deskFront.w, h: SZ.deskFront.h });
    }
    // Chairs around the table (4 along the bottom, 4 along the top)
    for (let i = 0; i < 4; i++) {
      const x = cx - 180 + i * 120;
      furniture.push({ key: `conf-chair-top-${i}`, sprite: SPRITE.chairBack,
        x: x - SZ.woodChair.w / 2, y: cy - SZ.deskFront.h / 2 - SZ.woodChair.h - 4,
        w: SZ.woodChair.w, h: SZ.woodChair.h });
      furniture.push({ key: `conf-chair-bot-${i}`, sprite: SPRITE.chairBack,
        x: x - SZ.woodChair.w / 2, y: cy + SZ.deskFront.h / 2 + 4,
        w: SZ.woodChair.w, h: SZ.woodChair.h });
    }
    // (Puzzle monitors replace the whiteboards here — see PUZZLE_STATIONS below.)
    // Corner plants
    furniture.push({ key: 'conf-plant-r', sprite: SPRITE.plant,
      x: r.maxX - SZ.plant.w - 12, y: r.maxY - SZ.plant.h - 12, w: SZ.plant.w, h: SZ.plant.h });
    furniture.push({ key: 'conf-plant-l', sprite: SPRITE.plant,
      x: r.minX + 12, y: r.maxY - SZ.plant.h - 12, w: SZ.plant.w, h: SZ.plant.h });
    // Chest anchor: under the table
    anchors.push({ x: cx - 24, y: cy + 40, label: 'Under the meeting table', roomId: 'conference' });
  }

  // ─── Office A, B, C, D (one workstation each + a plant) ────────
  const officeRooms: Array<{ id: RoomId; pcAt: number }> = [
    { id: 'office_a', pcAt: 0 },
    { id: 'office_b', pcAt: 1 },
    { id: 'office_c', pcAt: 2 },
    { id: 'office_d', pcAt: 0 },
  ];
  for (const { id, pcAt } of officeRooms) {
    const r = getRoom(id).interior;
    const cx = (r.minX + r.maxX) / 2;
    const deskY = r.minY + 90;
    const ws = workstation(id, id, cx, deskY, (pcFrame + pcAt) % 3);
    const stripMonitorAndBoard = id === 'office_c' || id === 'office_d';
    const items = stripMonitorAndBoard
      ? ws.furniture.filter((f) => !f.key.endsWith('-pc'))
      : ws.furniture;
    furniture.push(...items);
    anchors.push(ws.anchor);
    // Wall whiteboard — shifted off-center so it doesn't overlap the
    // desk-mounted PC (both used to sit centered on the back wall).
    if (!stripMonitorAndBoard) {
      wallDecor.push({ key: `${id}-wb`, sprite: SPRITE.whiteboard,
        x: Math.min(r.maxX - SZ.wb.w - 20, cx + 90),
        y: r.minY + 8, w: SZ.wb.w, h: SZ.wb.h });
    }
    // Corner plant
    furniture.push({ key: `${id}-plant`, sprite: SPRITE.plant,
      x: r.maxX - SZ.plant.w - 14, y: r.maxY - SZ.plant.h - 14, w: SZ.plant.w, h: SZ.plant.h });
    // Extra anchor in the corner
    anchors.push({ x: r.minX + 20, y: r.maxY - 50, label: 'Behind the chair', roomId: id });
  }

  // ─── Kitchen (bottom-left) ─────────────────────────────────────
  {
    const r = getRoom('kitchen').interior;
    const cx = (r.minX + r.maxX) / 2;
    const cy = (r.minY + r.maxY) / 2;
    // Coffee table in the middle
    furniture.push({ key: 'kit-table', sprite: SPRITE.coffeeTable,
      x: cx - SZ.coffeeTable.w / 2, y: cy - SZ.coffeeTable.h / 2,
      w: SZ.coffeeTable.w, h: SZ.coffeeTable.h });
    // Cushioned chairs on both sides
    furniture.push({ key: 'kit-cush-l', sprite: SPRITE.cushionSide,
      x: cx - SZ.coffeeTable.w / 2 - SZ.cushion.w - 6, y: cy - SZ.cushion.h / 2,
      w: SZ.cushion.w, h: SZ.cushion.h });
    furniture.push({ key: 'kit-cush-r', sprite: SPRITE.cushionSide,
      x: cx + SZ.coffeeTable.w / 2 + 6, y: cy - SZ.cushion.h / 2,
      w: SZ.cushion.w, h: SZ.cushion.h, flip: true });
    // Corner plants
    furniture.push({ key: 'kit-plant-l', sprite: SPRITE.plant,
      x: r.minX + 14, y: r.maxY - SZ.plant.h - 14, w: SZ.plant.w, h: SZ.plant.h });
    furniture.push({ key: 'kit-plant-r', sprite: SPRITE.plant,
      x: r.maxX - SZ.plant.w - 14, y: r.maxY - SZ.plant.h - 14, w: SZ.plant.w, h: SZ.plant.h });
    anchors.push({ x: cx - 24, y: cy + 80, label: 'Kitchenette', roomId: 'kitchen' });
    anchors.push({ x: r.minX + 30, y: r.minY + 80, label: 'Behind the counter', roomId: 'kitchen' });
  }

  // ─── Corridor decor: plants at the ends ────────────────────────
  furniture.push({ key: 'cor-plant-l', sprite: SPRITE.plant,
    x: WALL_TH + 20, y: CORRIDOR_Y0 + 20, w: SZ.plant.w, h: SZ.plant.h });
  furniture.push({ key: 'cor-plant-r', sprite: SPRITE.plant,
    x: WORLD_W - WALL_TH - SZ.plant.w - 20, y: CORRIDOR_Y0 + 20, w: SZ.plant.w, h: SZ.plant.h });

  return { furniture, wallDecor, anchors };
}

/** All rooms + corridor + doorways as walkable rects (for keyboard movement). */
export const WALKABLE_ROOMS: Rect[] = [
  ...ROOMS.map((r) => r.interior),
  CORRIDOR,
];

export const WALKABLE_OPENINGS: Rect[] = DOORWAYS.map(({ minX, maxX, minY, maxY }) => ({
  minX, maxX, minY, maxY,
}));

export interface PuzzleStation {
  id: string;
  x: number;
  y: number;
}

// Two clickable monitors on the back wall of the conference (green zone).
// Stand near one and click it to start a meme-puzzle minigame.
// `y` is offset far enough from the top wall that the "Start playing" toast
// above each monitor doesn't collide with the wall or the viewport-pinned
// help overlay.
export const PUZZLE_STATIONS: PuzzleStation[] = (() => {
  const r = getRoom('conference').interior;
  const y = r.minY + 70;
  return [
    { id: 'monitor-a', x: r.minX + 120, y },
    { id: 'monitor-b', x: r.maxX - 168, y },
  ];
})();
