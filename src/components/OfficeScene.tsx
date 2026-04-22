import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { RoamingAgent } from './PixelAgent';
import { Chest } from './Chest';
import { WorldLayer } from './WorldLayer';
import { ChatBar } from './ChatBar';
import { MultiplayerSync } from './MultiplayerSync';
import { MobileControls } from './MobileControls';
import { PuzzleModal } from './PuzzleModal';
import { PuzzleMonitor } from './PuzzleMonitor';
import { useIsTouchDevice } from '../hooks/useIsTouchDevice';
import { avatars } from '../data/avatars';
import { pickRandomItem } from '../data/items';
import { pickRandomMeme, scramble, swapPieces } from '../data/memes';
import { formatTime } from '../lib/formatTime';
import { isNearby, findNearest } from '../lib/proximity';
import { sfx, SFX } from '../lib/audio';
import {
  WORLD_W, WORLD_H, WALLS, DOORWAYS, ROOMS, CORRIDOR,
  WALKABLE_ROOMS, WALKABLE_OPENINGS, PUZZLE_STATIONS,
  buildFurniture, getRoom, isInGreenZone,
} from '../data/mapLayout';
import type { ChestState, DeathRecord, Direction, Item, MoveBounds, FurnitureItem, RemotePose, RoomId } from '../types';

const MULTIPLAYER_ENABLED = !!import.meta.env.VITE_CONVEX_URL;

function FurnitureSprite({ item }: { item: FurnitureItem }) {
  return (
    <img
      src={item.sprite}
      alt=""
      draggable={false}
      className="absolute pointer-events-none select-none"
      style={{
        left: item.x,
        top: item.y,
        width: item.w,
        height: item.h,
        imageRendering: 'pixelated',
        transform: item.flip ? 'scaleX(-1)' : undefined,
        zIndex: item.zIndex ?? Math.floor(item.y + item.h),
      }}
    />
  );
}

/** Blue-gray tiled floor panel. Uses the existing pixel floor sprite tinted via
 *  CSS filter so each room can have a slightly different palette. */
function FloorPanel({
  x, y, w, h, tint,
}: { x: number; y: number; w: number; h: number; tint: string }) {
  return (
    <div
      className="absolute"
      style={{
        left: x, top: y, width: w, height: h,
        background: '#b8c4d8',
      }}
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'url(/sprites/floor_3.png)',
          backgroundRepeat: 'repeat',
          backgroundSize: '48px 48px',
          imageRendering: 'pixelated',
          filter: tint,
          opacity: 0.65,
        }}
      />
      {/* Faint grid seams so tiles read as a grid rather than a blur */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(90,110,140,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(90,110,140,0.18) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />
    </div>
  );
}

let chestIdCounter = 0;
const nextChestId = () => `chest_${++chestIdCounter}`;

interface Props {
  starredNames: Set<string>;
  controlledName: string | null;
  sessionId: string;
  authed: boolean;
  onIdleDisconnect?: () => void;
  onPreempted?: () => void;
}

const IDLE_TIMEOUT_MS = 2 * 60 * 1000;
const IDLE_POLL_MS = 2000;

export function OfficeScene({ starredNames, controlledName, sessionId, authed, onIdleDisconnect, onPreempted }: Props) {
  // Position refs for all agents (for proximity checks + camera follow)
  const agentPosRefs = useRef<Record<string, React.MutableRefObject<{ x: number; y: number }>>>(
    Object.fromEntries(avatars.map((a) => [a.name, { current: { x: 0, y: 0 } }]))
  );

  // Shared bucket of remote player poses keyed by name. MultiplayerSync
  // writes into this on every Convex query update; each RoamingAgent reads
  // its own entry (if present) to snap to a remote-authoritative position.
  const remotePoseRef = useRef<Record<string, RemotePose>>({});

  // Latest direction of the controlled agent, bubbled up via RoamingAgent's
  // `directionRefOut`. MultiplayerSync reads this when it broadcasts pose.
  const controlledDirectionRef = useRef<Direction>('down');

  // Mirrored from playerChatMessage / inventory state so the broadcast loop
  // can read them without tying itself to React render cycles.
  const chatMessageRef = useRef<string | null>(null);
  const equippedItemIdRef = useRef<string | null>(null);

  // Filled in by MultiplayerSync — call this when the local attack lands to
  // propagate the kill to every other browser.
  const killActionRef = useRef<((victim: string, x: number, y: number) => void) | null>(null);

  const [dims, setDims] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [chests, setChests] = useState<ChestState[]>([]);
  const [inventory, setInventory] = useState<Item | null>(null);
  const [deadAgents, setDeadAgents] = useState<Map<string, DeathRecord>>(new Map());
  const [remoteChats, setRemoteChats] = useState<Record<string, string | null>>({});
  const [remoteEquipped, setRemoteEquipped] = useState<Record<string, string | null>>({});
  const [emptyChestMsg, setEmptyChestMsg] = useState<{ x: number; y: number; key: number } | null>(null);
  const emptyMsgKey = useRef(0);
  const [playerChatMessage, setPlayerChatMessage] = useState<string | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => { chatMessageRef.current = playerChatMessage; }, [playerChatMessage]);
  useEffect(() => { equippedItemIdRef.current = inventory?.id ?? null; }, [inventory]);

  // Local-only puzzle state. Intentionally not in Convex — per-player,
  // reload-loss acceptable, saves DB traffic on every tile swap.
  // `chestId` is null when the puzzle was started from a conference monitor
  // rather than a world chest — claim just grants the weapon in that case.
  interface PuzzleState {
    chestId: string | null;
    memeUrl: string;
    gridSize: number;
    pieces: number[];
    awardedItem: Item | null;
    awardShown: boolean;
  }
  const [puzzle, setPuzzle] = useState<PuzzleState | null>(null);
  const [topMemeTimes, setTopMemeTimes] = useState<Array<{ name: string; ms: number }>>([]);
  const [topKills, setTopKills] = useState<Array<{ name: string; kills: number }>>([]);
  const recordMemeTimeActionRef = useRef<((name: string, ms: number) => void) | null>(null);

  // Ding when a remote player starts saying something new (including when
  // their bubble text changes). First mount seeds the prev map silently so
  // we don't spam sounds for chats already on-screen when we log in.
  const prevRemoteChatsRef = useRef<Record<string, string | null> | null>(null);
  useEffect(() => {
    const prev = prevRemoteChatsRef.current;
    if (prev !== null) {
      for (const [name, msg] of Object.entries(remoteChats)) {
        if (msg && msg !== prev[name]) {
          sfx.play(SFX.chat, 0.4);
          break; // one ding per tick even if multiple people talked at once
        }
      }
    }
    prevRemoteChatsRef.current = remoteChats;
  }, [remoteChats]);

  useEffect(() => {
    const onResize = () => setDims({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // Idle auto-disconnect: if the controlled player's position is unchanged
  // for IDLE_TIMEOUT_MS, release control so their character goes back to
  // AI roaming and the login modal re-opens.
  useEffect(() => {
    if (!controlledName || !onIdleDisconnect) return;
    const posRef = agentPosRefs.current[controlledName];
    if (!posRef) return;

    let last = { x: posRef.current.x, y: posRef.current.y };
    let lastMoveAt = Date.now();

    const id = setInterval(() => {
      const p = posRef.current;
      if (p.x !== last.x || p.y !== last.y) {
        last = { x: p.x, y: p.y };
        lastMoveAt = Date.now();
      } else if (Date.now() - lastMoveAt > IDLE_TIMEOUT_MS) {
        onIdleDisconnect();
      }
    }, IDLE_POLL_MS);

    return () => clearInterval(id);
  }, [controlledName, onIdleDisconnect]);

  // Animate PC screens
  const [pcFrame, setPcFrame] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPcFrame((f) => (f + 1) % 3), 550);
    return () => clearInterval(t);
  }, []);

  const layout = useMemo(() => buildFurniture(pcFrame), [pcFrame]);

  /** Keyboard-controlled walkable area: all rooms + doorways, minus wall blockers. */
  const moveBounds: MoveBounds = useMemo(() => ({
    rooms: WALKABLE_ROOMS,
    openings: WALKABLE_OPENINGS,
    blockers: WALLS,
  }), []);

  // Spawn chests at random anchors (3-5 at a time)
  const spawnChests = useCallback(() => {
    const anchors = layout.anchors;
    if (anchors.length === 0) return;
    const target = Math.min(4 + Math.floor(Math.random() * 3), anchors.length);
    const pool = [...anchors];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const newChests: ChestState[] = pool.slice(0, target).map((a) => ({
      id: nextChestId(),
      roomId: a.roomId,
      x: a.x,
      y: a.y,
      opened: false,
      item: null,
    }));
    setChests(newChests);
    // Exclude layout.anchors from deps: pcFrame ticks should NOT respawn chests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { spawnChests(); }, [spawnChests]);

  useEffect(() => {
    if (chests.length > 0 && chests.every((c) => c.opened)) {
      const timer = setTimeout(spawnChests, 15000);
      return () => clearTimeout(timer);
    }
  }, [chests, spawnChests]);

  const handleChestOpen = useCallback((chestId: string, skipProximity = false) => {
    if (!controlledName) return;
    if (deadAgents.has(controlledName)) return;
    if (puzzle) return; // already solving — ignore further chest taps
    const chest = chests.find((c) => c.id === chestId && !c.opened);
    if (!chest) return;

    if (!skipProximity) {
      const playerPos = agentPosRefs.current[controlledName]?.current;
      if (!playerPos) return;
      const playerCenter = { x: playerPos.x + 24, y: playerPos.y + 80 };
      if (!isNearby(playerCenter, { x: chest.x + 24, y: chest.y + 24 }, 100)) return;
    }

    const gridSize = 2;
    setPuzzle({
      chestId,
      memeUrl: pickRandomMeme(),
      gridSize,
      pieces: scramble(gridSize * gridSize),
      awardedItem: null,
      awardShown: false,
    });
  }, [controlledName, chests, deadAgents, puzzle]);

  const handlePuzzleSwap = useCallback((a: number, b: number) => {
    setPuzzle((p) => (p && !p.awardShown ? { ...p, pieces: swapPieces(p.pieces, a, b) } : p));
  }, []);

  const handlePuzzleRefresh = useCallback(() => {
    setPuzzle((p) => (p && !p.awardShown
      ? { ...p, memeUrl: pickRandomMeme(p.memeUrl), pieces: scramble(p.gridSize * p.gridSize) }
      : p));
  }, []);

  const handlePuzzleGiveUp = useCallback(() => {
    setPuzzle(null);
  }, []);

  // Solve: roll the loot (preserves items.ts 30% empty) and reveal the reward
  // overlay. The modal stays open until the user hits Claim.
  const handlePuzzleSolve = useCallback((elapsedSeconds: number) => {
    // Only record to the shared leaderboard when a real character is driving
    // (skip watch mode); action ref is populated by MultiplayerSync.
    if (controlledName && recordMemeTimeActionRef.current) {
      recordMemeTimeActionRef.current(controlledName, Math.round(elapsedSeconds * 1000));
    }
    setPuzzle((p) => {
      if (!p || p.awardShown) return p;
      return { ...p, awardedItem: pickRandomItem(), awardShown: true };
    });
  }, [controlledName]);

  const handlePuzzleClaim = useCallback(() => {
    setPuzzle((p) => {
      if (!p || !p.awardShown) return p;
      const { chestId, awardedItem } = p;
      if (awardedItem) {
        setInventory(awardedItem);
      } else if (chestId) {
        const c = chests.find((ch) => ch.id === chestId);
        if (c) {
          emptyMsgKey.current++;
          setEmptyChestMsg({ x: c.x, y: c.y - 10, key: emptyMsgKey.current });
          setTimeout(() => setEmptyChestMsg(null), 2000);
        }
      }
      if (chestId) {
        setChests((prev) => prev.map((c) => (c.id === chestId ? { ...c, opened: true, item: awardedItem } : c)));
      }
      return null;
    });
  }, [chests]);

  const handleMonitorClick = useCallback(() => {
    if (!controlledName) return;
    if (deadAgents.has(controlledName)) return;
    if (puzzle) return;
    const gridSize = 2;
    setPuzzle({
      chestId: null,
      memeUrl: pickRandomMeme(),
      gridSize,
      pieces: scramble(gridSize * gridSize),
      awardedItem: null,
      awardShown: false,
    });
  }, [controlledName, deadAgents, puzzle]);

  // E key / mobile "E" button: interact with the nearest thing — a puzzle
  // monitor wins over a chest when both are in range, since monitors are the
  // only interaction in the conference (green zone) and chests spawn outside.
  useEffect(() => {
    if (!controlledName) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'e' && e.key !== 'E') return;
      if (deadAgents.has(controlledName!)) return;
      if (puzzle) return;
      const playerPos = agentPosRefs.current[controlledName!]?.current;
      if (!playerPos) return;
      const playerCenter = { x: playerPos.x + 24, y: playerPos.y + 80 };

      const nearestMonitor = findNearest(
        playerCenter,
        PUZZLE_STATIONS.map((s) => ({ x: s.x + 24, y: s.y + 48 })),
        140,
      );
      if (nearestMonitor >= 0) {
        handleMonitorClick();
        return;
      }

      const unopened = chests.filter((c) => !c.opened);
      const nearestChest = findNearest(
        playerCenter,
        unopened.map((c) => ({ x: c.x + 24, y: c.y + 24 })),
        80,
      );
      if (nearestChest >= 0) handleChestOpen(unopened[nearestChest].id);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controlledName, chests, handleChestOpen, handleMonitorClick, deadAgents, puzzle]);

  const handleAttack = useCallback((attackerPos: { x: number; y: number }) => {
    if (!inventory || inventory.type !== 'weapon') return;
    if (!controlledName || deadAgents.has(controlledName)) return;

    // Attacker feet — used for the green-zone check too (safe while standing in it).
    const attackerFeet = { x: attackerPos.x + 24, y: attackerPos.y + 80 };
    if (isInGreenZone(attackerFeet.x, attackerFeet.y)) return;

    const targets = avatars
      .filter((a) => a.name !== controlledName && !deadAgents.has(a.name))
      .map((a) => {
        const p = agentPosRefs.current[a.name]?.current || { x: -999, y: -999 };
        return { name: a.name, pos: p, feet: { x: p.x + 24, y: p.y + 80 } };
      });
    const positions = targets.map((t) => t.pos);
    const nearest = findNearest(attackerPos, positions, 60);

    if (nearest >= 0) {
      const victim = targets[nearest];
      // Green zone protects victims too — no kills when they're standing inside.
      if (isInGreenZone(victim.feet.x, victim.feet.y)) return;

      setInventory(null);

      if (MULTIPLAYER_ENABLED && killActionRef.current) {
        killActionRef.current(victim.name, victim.pos.x, victim.pos.y);
      } else {
        const respawnAt = Date.now() + 30_000;
        setDeadAgents((prev) => new Map([...prev, [victim.name, { x: victim.pos.x, y: victim.pos.y, respawnAt }]]));
        setTimeout(() => {
          setDeadAgents((prev) => {
            const next = new Map(prev);
            next.delete(victim.name);
            return next;
          });
        }, 30_000);
      }
    }
  }, [inventory, controlledName, deadAgents]);

  /** Everybody spawns in the conference on first load (so all players gather
   *  in the green zone), but the AI's long-term roaming rect is its home-room.
   *  Since the AI's stepToward is straight-line (no pathfinding), bots will
   *  drift through walls as they leave the conference — visually harmless. */
  const agents = useMemo(() => {
    const conf = getRoom('conference').interior;
    const pad = 40;
    const cols = 4;
    return avatars.map((avatar, i) => {
      const roomId: RoomId = avatar.homeRoomId ?? 'conference';
      const home = getRoom(roomId).interior;
      // Spawn position — inside conference, loose 4-col grid.
      const col = i % cols;
      const row = Math.floor(i / cols);
      const usableW = (conf.maxX - pad) - (conf.minX + pad);
      const usableH = (conf.maxY - pad) - (conf.minY + pad);
      const spawnX = conf.minX + pad + (col + 0.5) * (usableW / cols) + (Math.random() - 0.5) * 30;
      const spawnY = conf.minY + pad + (row + 0.7) * (usableH / 2.5) + (Math.random() - 0.5) * 24;
      // Entry animation — slide in from above conference.
      const fromX = spawnX;
      const fromY = conf.minY - 80;
      return {
        avatar,
        startX: spawnX, startY: spawnY,
        enterFromX: fromX, enterFromY: fromY,
        enterDelay: 0.3 + i * 0.12,
        roamMinX: home.minX + pad,
        roamMaxX: home.maxX - pad - 40,
        roamMinY: home.minY + pad,
        roamMaxY: home.maxY - pad,
      };
    });
  }, []);

  const playerPosRef = controlledName ? agentPosRefs.current[controlledName] : null;

  // Game scale — zoom the pixel world up on large monitors so sprites and
  // rooms aren't tiny. The design resolution is 1280×800; on mobile we let
  // the scale drop below 1 (down to 0.7) so the character isn't a giant
  // sprite covering half the screen.
  //
  // `fillScale` is the minimum zoom required for the world (WORLD_W × WORLD_H)
  // to cover the viewport on at least one axis — without it, ultrawide or
  // 4K monitors would show black bars next to the map. We take the max of
  // the design-target scale and fillScale, so the world always extends to
  // the viewport edges on large desktops.
  const isTouch = useIsTouchDevice();
  const minScale = isTouch ? 0.7 : 1;
  const fillScale = Math.max(dims.w / WORLD_W, dims.h / WORLD_H);
  const targetScale = Math.min(2.75, Math.min(dims.w / 1280, dims.h / 800));
  const gameScale = Math.max(minScale, fillScale, targetScale);
  const effectiveW = dims.w / gameScale;
  const effectiveH = dims.h / gameScale;

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: '#070707' }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: effectiveW,
          height: effectiveH,
          transform: `scale(${gameScale})`,
          transformOrigin: 'top left',
          imageRendering: 'pixelated',
        }}
      >
      <WorldLayer
        worldW={WORLD_W}
        worldH={WORLD_H}
        viewportW={effectiveW}
        viewportH={effectiveH}
        targetPosRef={playerPosRef}
      >
        {/* Room floors */}
        {ROOMS.map((r) => (
          <FloorPanel
            key={`floor-${r.id}`}
            x={r.interior.minX}
            y={r.interior.minY}
            w={r.interior.maxX - r.interior.minX}
            h={r.interior.maxY - r.interior.minY}
            tint={r.tint}
          />
        ))}

        {/* Corridor floor (slightly different tint so the corridor reads as its own space) */}
        <FloorPanel
          x={CORRIDOR.minX}
          y={CORRIDOR.minY}
          w={CORRIDOR.maxX - CORRIDOR.minX}
          h={CORRIDOR.maxY - CORRIDOR.minY}
          tint="hue-rotate(205deg) saturate(0.4) brightness(0.95)"
        />

        {/* Doorway floors — small tiles bridging room ↔ corridor gaps */}
        {DOORWAYS.map((d, i) => (
          <FloorPanel
            key={`door-${i}`}
            x={d.minX}
            y={d.minY}
            w={d.maxX - d.minX}
            h={d.maxY - d.minY}
            tint="hue-rotate(205deg) saturate(0.4) brightness(0.95)"
          />
        ))}

        {/* Room name labels — subtle, top-left of each room */}
        {ROOMS.map((r) => (
          <div
            key={`label-${r.id}`}
            className="absolute pointer-events-none select-none font-mono"
            style={{
              left: r.interior.minX + 10,
              top: r.interior.minY + 6,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: 1.5,
              color: r.id === 'conference' ? 'rgba(80,180,110,0.85)' : 'rgba(40,60,90,0.45)',
              zIndex: 1,
            }}
          >
            {r.name.toUpperCase()}
          </div>
        ))}

        {/* Green-zone overlay — makes the safe zone unmistakable. We layer
         *  a semi-opaque green wash (so even grayscale floor sprites tint)
         *  plus an inset glow ring that reads as a boundary. */}
        {(() => {
          const conf = getRoom('conference').interior;
          const w = conf.maxX - conf.minX;
          const h = conf.maxY - conf.minY;
          return (
            <>
              <div
                className="absolute pointer-events-none"
                style={{
                  left: conf.minX,
                  top: conf.minY,
                  width: w,
                  height: h,
                  background: 'rgba(70, 200, 110, 0.28)',
                  boxShadow: 'inset 0 0 60px rgba(40, 200, 90, 0.55)',
                  border: '2px dashed rgba(120, 240, 150, 0.55)',
                  borderRadius: 2,
                  zIndex: 2,
                }}
              />
              {/* Bold "GREEN ZONE — NO KILLS" banner near the top of the room */}
              <div
                className="absolute pointer-events-none select-none font-mono"
                style={{
                  left: conf.minX + w / 2,
                  top: conf.minY + 22,
                  transform: 'translateX(-50%)',
                  padding: '3px 10px',
                  borderRadius: 999,
                  fontSize: 10,
                  fontWeight: 800,
                  letterSpacing: 1.6,
                  color: 'rgba(220, 255, 230, 0.95)',
                  background: 'rgba(28, 120, 60, 0.78)',
                  border: '1px solid rgba(130, 240, 160, 0.6)',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.35), 0 0 18px rgba(80,220,120,0.35)',
                  zIndex: 3,
                  whiteSpace: 'nowrap',
                }}
              >
                🛡 GREEN ZONE · NO KILLS
              </div>
            </>
          );
        })()}

        {/* Walls — thick black rectangles on top of floor */}
        {WALLS.map((w, i) => (
          <div
            key={`wall-${i}`}
            className="absolute pointer-events-none"
            style={{
              left: w.minX,
              top: w.minY,
              width: w.maxX - w.minX,
              height: w.maxY - w.minY,
              background: 'linear-gradient(180deg, #1a1a1a 0%, #050505 100%)',
              boxShadow: '0 2px 4px rgba(0,0,0,0.55)',
              zIndex: 10000,
            }}
          />
        ))}

        {/* Wall decor (whiteboards mounted on the back wall of each room) */}
        {layout.wallDecor.map((item) => (
          <FurnitureSprite key={item.key} item={item} />
        ))}

        {/* Furniture */}
        {layout.furniture.map((item) => (
          <FurnitureSprite key={item.key} item={item} />
        ))}

        {/* Chests */}
        {chests.map((c) => (
          <Chest
            key={c.id}
            x={c.x}
            y={c.y}
            opened={c.opened}
            item={c.item}
            onClick={() => handleChestOpen(c.id, true)}
          />
        ))}

        {/* Puzzle monitors — conference-room stations that launch a meme puzzle */}
        {PUZZLE_STATIONS.map((s) => (
          <PuzzleMonitor key={s.id} x={s.x} y={s.y} onClick={handleMonitorClick} />
        ))}

        {/* Agents — one per home room, camera follows the controlled one only.
         *  Dead agents still render here (as an angel) so they can keep moving
         *  and chatting until respawn; no separate death marker is drawn. */}
        {agents.map((a) => {
          const isControlled = controlledName === a.avatar.name;
          const deathRec = deadAgents.get(a.avatar.name);
          return (
            <RoamingAgent
              key={a.avatar.name}
              charIndex={a.avatar.charIndex}
              name={a.avatar.name}
              cssFilter={a.avatar.cssFilter}
              keys={isControlled ? ['w', 's', 'a', 'd'] : undefined}
              moveBounds={isControlled ? moveBounds : undefined}
              starred={starredNames.has(a.avatar.name.toLowerCase())}
              equippedItem={isControlled ? inventory : undefined}
              equippedItemId={isControlled ? (inventory?.id ?? null) : (remoteEquipped[a.avatar.name] ?? null)}
              dead={!!deathRec}
              respawnAt={deathRec?.respawnAt}
              onAttack={isControlled ? handleAttack : undefined}
              posRef={agentPosRefs.current[a.avatar.name]}
              chatMessage={isControlled ? playerChatMessage : (remoteChats[a.avatar.name] ?? undefined)}
              startX={a.startX}
              startY={a.startY}
              minX={a.roamMinX}
              maxX={a.roamMaxX}
              minY={a.roamMinY}
              maxY={a.roamMaxY}
              enterFromX={a.enterFromX}
              enterFromY={a.enterFromY}
              enterDelay={a.enterDelay}
              scale={3}
              remotePoseRef={MULTIPLAYER_ENABLED ? remotePoseRef : undefined}
              directionRefOut={isControlled ? controlledDirectionRef : undefined}
            />
          );
        })}

        {/* Empty chest floating text (world-positioned) */}
        {emptyChestMsg && (
          <div
            key={emptyChestMsg.key}
            className="absolute pointer-events-none"
            style={{ left: emptyChestMsg.x, top: emptyChestMsg.y, zIndex: 99999 }}
          >
            <div
              className="text-[11px] text-white/70 font-semibold whitespace-nowrap"
              style={{
                animation: 'floatUp 2s ease-out forwards',
                textShadow: '0 1px 4px rgba(0,0,0,0.9)',
              }}
            >
              Chest was empty!
            </div>
          </div>
        )}
      </WorldLayer>
      </div>

      {/* Screen-fixed HUD (stays put while world scrolls) */}
      {controlledName && inventory && (
        <div
          className="fixed left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-2 rounded-xl"
          style={{
            bottom: isTouch ? 'calc(env(safe-area-inset-bottom) + 164px)' : 80,
            background: 'rgba(26,26,26,0.85)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255,255,255,0.08)',
            zIndex: 99999,
            maxWidth: '90vw',
          }}
        >
          <img
            src={inventory.icon}
            alt={inventory.name}
            style={{ width: 28, height: 28, imageRendering: 'pixelated' }}
          />
          <span className="text-xs text-white/70 font-medium whitespace-nowrap">{inventory.name}</span>
          {!isTouch && (
            <span className="text-[10px] text-white/30 ml-1 whitespace-nowrap">[SPACE to attack]</span>
          )}
        </div>
      )}

      {/* Chat bar — persistent message input for the controlled player */}
      {controlledName && (
        <ChatBar
          hasActiveBubble={!!playerChatMessage}
          onSay={(text) => { sfx.play(SFX.chat, 0.5); setPlayerChatMessage(text); }}
          onClear={() => setPlayerChatMessage(null)}
          inputRef={chatInputRef}
        />
      )}

      {/* Mobile keypad — only on coarse-pointer devices */}
      {controlledName && (
        <MobileControls onChat={() => chatInputRef.current?.focus()} />
      )}

      {/* Help overlay (top-left corner, always visible) */}
      <div
        className="fixed pointer-events-none select-none"
        style={{
          top: 'calc(env(safe-area-inset-top) + 8px)',
          left: 'calc(env(safe-area-inset-left) + 8px)',
          right: isTouch ? 'calc(env(safe-area-inset-right) + 8px)' : undefined,
          background: 'rgba(0,0,0,0.55)',
          backdropFilter: 'blur(6px)',
          border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: 8,
          padding: '6px 10px',
          fontSize: 10,
          color: 'rgba(255,255,255,0.6)',
          fontFamily: 'monospace',
          letterSpacing: 0.5,
          zIndex: 99999,
          textAlign: isTouch ? 'center' : undefined,
          maxWidth: isTouch ? undefined : '90vw',
        }}
      >
        {isTouch
          ? 'D-pad move · E open · ⚔ attack · 💬 chat'
          : 'WASD move · E open · SPACE attack · ENTER chat'}
      </div>

      <div
        className="fixed select-none pointer-events-none flex flex-col gap-2"
        style={{
          top: 'calc(env(safe-area-inset-top) + 8px)',
          right: 'calc(env(safe-area-inset-right) + 8px)',
          zIndex: 99999,
        }}
      >
        {topMemeTimes.length > 0 && (
          <div
            style={{
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(6px)',
              border: '1px solid rgba(255,231,146,0.18)',
              borderRadius: 8,
              padding: '6px 10px',
              fontFamily: 'monospace',
              minWidth: 170,
            }}
          >
            <div className="text-[10px] font-bold tracking-wider text-amber-200/85 mb-1">
              🏆 MEME BEST
            </div>
            {topMemeTimes.slice(0, 5).map((t, i) => (
              <div
                key={`${t.name}-${i}`}
                className="flex items-center gap-2 text-[10px] tabular-nums"
                style={{
                  color: t.name === controlledName
                    ? 'rgba(255,231,146,0.95)'
                    : (i === 0 ? 'rgba(255,231,146,0.85)' : 'rgba(255,255,255,0.55)'),
                }}
              >
                <span className="w-4">#{i + 1}</span>
                <span className="flex-1 truncate">{t.name}</span>
                <span>{formatTime(t.ms / 1000)}</span>
              </div>
            ))}
          </div>
        )}

        {topKills.length > 0 && (
          <div
            style={{
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(6px)',
              border: '1px solid rgba(255,120,120,0.22)',
              borderRadius: 8,
              padding: '6px 10px',
              fontFamily: 'monospace',
              minWidth: 170,
            }}
          >
            <div className="text-[10px] font-bold tracking-wider text-red-300/85 mb-1">
              🗡 KNOCKOUTS
            </div>
            {topKills.slice(0, 5).map((row, i) => (
              <div
                key={`${row.name}-${i}`}
                className="flex items-center gap-2 text-[10px] tabular-nums"
                style={{
                  color: row.name === controlledName
                    ? 'rgba(255,231,146,0.95)'
                    : (i === 0 ? 'rgba(255,200,200,0.95)' : 'rgba(255,255,255,0.55)'),
                }}
              >
                <span className="w-4">#{i + 1}</span>
                <span className="flex-1 truncate">{row.name}</span>
                <span>{row.kills}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {MULTIPLAYER_ENABLED && (
        <MultiplayerSync
          controlledName={controlledName}
          sessionId={sessionId}
          authed={authed}
          posRefs={agentPosRefs.current}
          directionRefOut={controlledDirectionRef}
          chatMessageRef={chatMessageRef}
          equippedItemIdRef={equippedItemIdRef}
          remotePoseRef={remotePoseRef}
          onRemoteChatsChange={setRemoteChats}
          onRemoteEquippedChange={setRemoteEquipped}
          onTopKillsChange={setTopKills}
          onTopMemeTimesChange={setTopMemeTimes}
          onDeathsChange={setDeadAgents}
          onPreempted={onPreempted}
          killActionRef={killActionRef}
          recordMemeTimeActionRef={recordMemeTimeActionRef}
        />
      )}

      {puzzle && (
        <PuzzleModal
          memeUrl={puzzle.memeUrl}
          pieces={puzzle.pieces}
          gridSize={puzzle.gridSize}
          onSwap={handlePuzzleSwap}
          onGiveUp={handlePuzzleGiveUp}
          onRefresh={handlePuzzleRefresh}
          onSolve={handlePuzzleSolve}
          onClaim={handlePuzzleClaim}
          awardedItem={puzzle.awardShown ? puzzle.awardedItem : undefined}
          emptyAward={puzzle.awardShown && !puzzle.awardedItem}
        />
      )}
    </div>
  );
}
