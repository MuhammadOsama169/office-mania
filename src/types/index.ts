import type { MoveBounds } from '../lib/movement';
import type { RoomId } from '../data/mapLayout';

export type Direction = 'down' | 'up' | 'right' | 'left';
export type AnimState = 'idle' | 'walk' | 'typing' | 'reading';

export type { MoveBounds };
export type { RoomId };

/** A pixel sprite drawn at an absolute world position. */
export interface FurnitureItem {
  key: string;
  sprite: string;
  x: number;
  y: number;
  w: number;
  h: number;
  flip?: boolean;
  zIndex?: number;
}

/** A named spawn point for chests. */
export interface ChestAnchor {
  x: number;
  y: number;
  label: string;
  roomId: RoomId;
}

export interface Avatar {
  name: string;
  /** Sprite sheet index (0-5) maps to char_0.png through char_5.png */
  charIndex: number;
  /** Optional CSS filter for unique tinting */
  cssFilter?: string;
  /** Which room this character lives in (controls spawn + AI roaming). */
  homeRoomId?: RoomId;
}

/** Login credentials, loaded from env — never bundled with the public avatar list. */
export interface AvatarCredential {
  name: string;
  phone: string;
  code: string;
}

export interface AgentPlacement {
  avatar: Avatar;
  startX: number;
  startY: number;
  enterFromX: number;
  enterFromY: number;
  enterDelay: number;
  roamMinX: number;
  roamMaxX: number;
  roamMinY: number;
  roamMaxY: number;
}

export interface SpriteProps {
  charIndex: number;
  direction?: Direction;
  state?: AnimState;
  scale?: number;
  name?: string;
  cssFilter?: string;
}

export interface Item {
  id: string;
  name: string;
  icon: string;
  type: 'weapon' | 'wearable' | 'both';
  slot?: 'head' | 'body' | 'hand';
}

export interface ChestState {
  id: string;
  roomId: RoomId;
  x: number;
  y: number;
  opened: boolean;
  item: Item | null;
}

export interface RoamingAgentProps {
  charIndex: number;
  name: string;
  cssFilter?: string;
  starred?: boolean;
  equippedItem?: Item | null;
  dead?: boolean;
  /** When set, shows a small countdown above the ghost sprite until revive. */
  respawnAt?: number;
  /** When set, renders the matching weapon icon next to the sprite's hand. */
  equippedItemId?: string | null;
  startX: number;
  startY: number;
  /** AI roaming rect (single room). */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Keyboard-controlled walkable region (rooms + doorways - wall blockers). */
  moveBounds?: MoveBounds;
  scale?: number;
  enterFromX: number;
  enterFromY: number;
  enterDelay: number;
  keys?: [string, string, string, string];
  /** Called when spacebar pressed - passes current position */
  onAttack?: (pos: { x: number; y: number }) => void;
  /** Ref to expose position for proximity checks */
  posRef?: React.MutableRefObject<{ x: number; y: number }>;
  /** Persistent speech bubble text. Null/undefined hides the bubble. */
  chatMessage?: string | null;
  /**
   * Shared ref bucket of remote player poses keyed by name. When the agent's
   * own name is present, AI roaming and keyboard control are skipped and the
   * avatar lerps toward the remote-authoritative position instead.
   */
  remotePoseRef?: React.MutableRefObject<Record<string, RemotePose>>;
  /** Out-ref updated whenever this agent's direction changes (for broadcasting). */
  directionRefOut?: React.MutableRefObject<Direction>;
}

/** A position + facing + chat bubble streamed from another browser via Convex.
 *  `vx`/`vy` are derived from consecutive updates (pixels per ms); the local
 *  renderer uses them to extrapolate forward to hide network latency. */
export interface RemotePose {
  x: number;
  y: number;
  direction: Direction;
  chatMessage?: string | null;
  /** Item id of the weapon the remote player is currently holding (null when unarmed). */
  equippedItemId?: string | null;
  /** Timestamp (performance.now) when this pose was received locally. */
  recvAt: number;
  /** Velocity in px/ms, estimated from the previous pose. 0,0 if unknown. */
  vx: number;
  vy: number;
}

/** A death record from Convex: victim name, where they fell, when they respawn. */
export interface DeathRecord {
  x: number;
  y: number;
  respawnAt: number;
}
