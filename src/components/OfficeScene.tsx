import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { RoamingAgent } from './PixelAgent';
import { Chest } from './Chest';
import { WorldLayer } from './WorldLayer';
import { ChatBar } from './ChatBar';
import { MultiplayerSync } from './MultiplayerSync';
import { avatars } from '../data/avatars';
import { pickRandomItem } from '../data/items';
import { isNearby, findNearest } from '../lib/proximity';
import { sfx, SFX } from '../lib/audio';
import {
  WORLD_W, WORLD_H, WALLS, DOORWAYS, ROOMS, CORRIDOR,
  WALKABLE_ROOMS, WALKABLE_OPENINGS,
  buildFurniture, getRoom,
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

function DeathMarker({ name, x, y, respawnAt }: { name: string; x: number; y: number; respawnAt: number }) {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    function tick() {
      const remaining = Math.max(0, respawnAt - Date.now());
      const mins = Math.floor(remaining / 60000);
      const secs = Math.floor((remaining % 60000) / 1000);
      setTimeLeft(`${mins}:${secs.toString().padStart(2, '0')}`);
    }
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [respawnAt]);

  return (
    <div
      className="absolute flex flex-col items-center pointer-events-none"
      style={{ left: x, top: y, zIndex: Math.floor(y) + 1 }}
    >
      <img
        src="/sprites/items/S_Death02.png"
        alt="dead"
        style={{ width: 40, height: 40, imageRendering: 'pixelated', opacity: 0.8 }}
      />
      <span className="text-[10px] text-red-400 font-bold" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}>
        {name}
      </span>
      <span className="text-[9px] text-white/50 font-mono">{timeLeft}</span>
    </div>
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
  onIdleDisconnect?: () => void;
}

const IDLE_TIMEOUT_MS = 2 * 60 * 1000;
const IDLE_POLL_MS = 2000;

export function OfficeScene({ starredNames, controlledName, onIdleDisconnect }: Props) {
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

  // Latest chat message to broadcast — mirrors playerChatMessage state so the
  // sync interval can read it without being coupled to React render cycles.
  const chatMessageRef = useRef<string | null>(null);

  // Filled in by MultiplayerSync — call this when the local attack lands to
  // propagate the kill to every other browser.
  const killActionRef = useRef<((victim: string, x: number, y: number) => void) | null>(null);

  const [dims, setDims] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [chests, setChests] = useState<ChestState[]>([]);
  const [inventory, setInventory] = useState<Item | null>(null);
  const [deadAgents, setDeadAgents] = useState<Map<string, DeathRecord>>(new Map());
  const [remoteChats, setRemoteChats] = useState<Record<string, string | null>>({});
  const [emptyChestMsg, setEmptyChestMsg] = useState<{ x: number; y: number; key: number } | null>(null);
  const emptyMsgKey = useRef(0);
  const [playerChatMessage, setPlayerChatMessage] = useState<string | null>(null);
  // Keep the ref synced with state so the broadcast loop picks up chat updates.
  useEffect(() => { chatMessageRef.current = playerChatMessage; }, [playerChatMessage]);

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
    return () => window.removeEventListener('resize', onResize);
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
    const chest = chests.find((c) => c.id === chestId && !c.opened);
    if (!chest) return;

    if (!skipProximity) {
      const playerPos = agentPosRefs.current[controlledName]?.current;
      if (!playerPos) return;
      const playerCenter = { x: playerPos.x + 24, y: playerPos.y + 80 };
      if (!isNearby(playerCenter, { x: chest.x + 24, y: chest.y + 24 }, 100)) return;
    }

    setChests((prev) => prev.map((c) => {
      if (c.id !== chestId || c.opened) return c;
      const item = pickRandomItem();
      if (item) {
        setInventory(item);
      } else {
        emptyMsgKey.current++;
        setEmptyChestMsg({ x: c.x, y: c.y - 10, key: emptyMsgKey.current });
        setTimeout(() => setEmptyChestMsg(null), 2000);
      }
      return { ...c, opened: true, item };
    }));
  }, [controlledName, chests]);

  // E key: open nearest unopened chest
  useEffect(() => {
    if (!controlledName) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'e' && e.key !== 'E') return;
      const playerPos = agentPosRefs.current[controlledName!]?.current;
      if (!playerPos) return;
      const playerCenter = { x: playerPos.x + 24, y: playerPos.y + 80 };
      const unopened = chests.filter((c) => !c.opened);
      const nearest = findNearest(playerCenter, unopened.map((c) => ({ x: c.x + 24, y: c.y + 24 })), 80);
      if (nearest >= 0) handleChestOpen(unopened[nearest].id);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controlledName, chests, handleChestOpen]);

  const handleAttack = useCallback((attackerPos: { x: number; y: number }) => {
    if (!inventory || inventory.type !== 'weapon') return;

    const targets = avatars
      .filter((a) => a.name !== controlledName && !deadAgents.has(a.name))
      .map((a) => ({ name: a.name, pos: agentPosRefs.current[a.name]?.current || { x: -999, y: -999 } }));
    const positions = targets.map((t) => t.pos);
    const nearest = findNearest(attackerPos, positions, 60);

    if (nearest >= 0) {
      const victim = targets[nearest].name;
      const victimPos = { ...positions[nearest] };
      setInventory(null);

      if (MULTIPLAYER_ENABLED && killActionRef.current) {
        // Publish the kill; the deaths subscription feeds every browser
        // (including this one) so deadAgents flips globally.
        killActionRef.current(victim, victimPos.x, victimPos.y);
      } else {
        const respawnAt = Date.now() + 60_000;
        setDeadAgents((prev) => new Map([...prev, [victim, { x: victimPos.x, y: victimPos.y, respawnAt }]]));
        setTimeout(() => {
          setDeadAgents((prev) => {
            const next = new Map(prev);
            next.delete(victim);
            return next;
          });
        }, 60_000);
      }
    }
  }, [inventory, controlledName, deadAgents]);

  /** One agent per home room. Each roams inside their room only. */
  const agents = useMemo(() => {
    return avatars.map((avatar, i) => {
      const roomId: RoomId = avatar.homeRoomId ?? 'conference';
      const r = getRoom(roomId).interior;
      const cx = (r.minX + r.maxX) / 2 + (Math.random() - 0.5) * 80;
      const cy = (r.minY + r.maxY) / 2 + 40 + (Math.random() - 0.5) * 40;
      // Enter sliding in from above the room
      const fromX = cx;
      const fromY = r.minY - 80;
      const pad = 40;
      return {
        avatar,
        startX: cx, startY: cy,
        enterFromX: fromX, enterFromY: fromY,
        enterDelay: 0.3 + i * 0.12,
        roamMinX: r.minX + pad,
        roamMaxX: r.maxX - pad - 40,
        roamMinY: r.minY + pad,
        roamMaxY: r.maxY - pad,
      };
    });
  }, []);

  const playerPosRef = controlledName ? agentPosRefs.current[controlledName] : null;

  // Game scale — zoom the pixel world up on large monitors so sprites and
  // rooms aren't tiny. The design resolution is 1280×800; we scale up so
  // whichever dimension fills the viewport, clamped to [1, 2.5] so ultra-
  // wide setups don't end up showing less than one full room.
  const gameScale = Math.max(
    1,
    Math.min(2.5, Math.min(dims.w / 1280, dims.h / 800)),
  );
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
              color: 'rgba(40,60,90,0.45)',
              zIndex: 1,
            }}
          >
            {r.name.toUpperCase()}
          </div>
        ))}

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

        {/* Agents — one per home room, camera follows the controlled one only */}
        {agents.map((a) => {
          const isControlled = controlledName === a.avatar.name;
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
              dead={deadAgents.has(a.avatar.name)}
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

        {/* Death markers — inside world so they scroll with the camera */}
        {Array.from(deadAgents.entries()).map(([name, { x, y, respawnAt }]) => (
          <DeathMarker key={name} name={name} x={x} y={y} respawnAt={respawnAt} />
        ))}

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
          className="fixed bottom-20 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-xl"
          style={{
            background: 'rgba(26,26,26,0.85)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255,255,255,0.08)',
            zIndex: 99999,
          }}
        >
          <img
            src={inventory.icon}
            alt={inventory.name}
            style={{ width: 28, height: 28, imageRendering: 'pixelated' }}
          />
          <span className="text-xs text-white/70 font-medium">{inventory.name}</span>
          <span className="text-[10px] text-white/30 ml-1">[SPACE to attack]</span>
        </div>
      )}

      {/* Chat bar — persistent message input for the controlled player */}
      {controlledName && (
        <ChatBar
          hasActiveBubble={!!playerChatMessage}
          onSay={(text) => { sfx.play(SFX.chat, 0.5); setPlayerChatMessage(text); }}
          onClear={() => setPlayerChatMessage(null)}
        />
      )}

      {/* Help overlay (top-left corner, always visible) */}
      <div
        className="fixed top-3 left-3 pointer-events-none select-none"
        style={{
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
        }}
      >
        WASD move · E open · SPACE attack · ENTER chat
      </div>

      {MULTIPLAYER_ENABLED && (
        <MultiplayerSync
          controlledName={controlledName}
          posRefs={agentPosRefs.current}
          directionRefOut={controlledDirectionRef}
          chatMessageRef={chatMessageRef}
          remotePoseRef={remotePoseRef}
          onRemoteChatsChange={setRemoteChats}
          onDeathsChange={setDeadAgents}
          killActionRef={killActionRef}
        />
      )}
    </div>
  );
}
