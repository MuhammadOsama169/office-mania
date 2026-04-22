import { useEffect, useRef, useState, useCallback } from 'react';
import type { Direction, AnimState, SpriteProps, RoamingAgentProps } from '../types';
import { FRAME_W, FRAME_H, getFrameCol, getFrameDuration, drawFrame } from '../lib/spriteRenderer';
import { randomTarget, directionToward, randomIdleState, stepToward, applyKeyboard } from '../lib/movement';
import { sfx, SFX } from '../lib/audio';
import { items } from '../data/items';
import { getPhrase, phraseCount } from '../data/characterTraits';

// ─── Sprite renderer ────────────────────────────────────────────────
// Draws a single animated pixel character on a canvas.
// Handles frame cycling (walk/type/read) and horizontal flip for left.

export function PixelAgent({ charIndex, direction = 'down', state = 'idle', scale = 3, name, cssFilter }: SpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const frameRef = useRef(0);
  const [loaded, setLoaded] = useState(false);

  // Load sprite sheet
  useEffect(() => {
    const img = new Image();
    img.src = `/sprites/char_${charIndex}.png`;
    img.onload = () => { imgRef.current = img; setLoaded(true); };
  }, [charIndex]);

  // Animation loop - cycles frames and redraws canvas each rAF
  useEffect(() => {
    if (!loaded || !canvasRef.current || !imgRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    let animFrame: number;
    let lastTime = 0;
    let frameTimer = 0;
    const dur = getFrameDuration(state);

    function tick(time: number) {
      const delta = time - lastTime;
      lastTime = time;

      if (dur > 0) {
        frameTimer += delta;
        if (frameTimer >= dur) { frameTimer = 0; frameRef.current++; }
      }

      const col = getFrameCol(state, frameRef.current);
      drawFrame(ctx, imgRef.current!, direction, col, scale);
      animFrame = requestAnimationFrame(tick);
    }

    animFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animFrame);
  }, [loaded, direction, state, scale]);

  return (
    <div className="flex flex-col items-center gap-0.5">
      <canvas
        ref={canvasRef}
        width={FRAME_W * scale}
        height={FRAME_H * scale}
        style={{ imageRendering: 'pixelated', filter: cssFilter || undefined }}
      />
      {name && (
        <span
          className="text-[10px] text-white/80 font-semibold whitespace-nowrap leading-none"
          style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}
        >
          {name}
        </span>
      )}
    </div>
  );
}

// ─── Speech bubble ──────────────────────────────────────────────────

function SpeechBubble({ message, ghost }: { message: string; ghost?: boolean }) {
  return (
    <div style={{
      background: ghost ? 'rgba(240,240,255,0.92)' : '#fff',
      color: ghost ? '#3a3a5a' : '#1a1a1a',
      fontStyle: ghost ? 'italic' : undefined,
      fontSize: 10, fontWeight: 600,
      padding: '4px 8px', borderRadius: 8,
      whiteSpace: 'normal', wordBreak: 'break-word',
      maxWidth: 220, minWidth: 40,
      textAlign: 'center', lineHeight: 1.3,
      boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
      marginTop: 2, marginBottom: 2,
      pointerEvents: 'none',
    }}>
      {message}
    </div>
  );
}

// ─── Angel (ghost) sprite ───────────────────────────────────────────
// Shown in place of the character when they're dead. They can still move
// and chat, but they can't be killed or kill anyone.

function AngelSprite({ scale = 3 }: { scale?: number }) {
  return (
    <img
      src="/sprites/S_Holy04.png"
      alt="ghost"
      draggable={false}
      className="select-none"
      style={{
        width: 16 * scale,
        height: 16 * scale,
        imageRendering: 'pixelated',
        animation: 'ghostFloat 1.6s ease-in-out infinite',
        filter: 'drop-shadow(0 0 6px rgba(255,240,170,0.9))',
      }}
    />
  );
}

function EquippedBadge({ itemId, scale }: { itemId: string; scale: number }) {
  const item = items.find((i) => i.id === itemId);
  if (!item) return null;
  const size = 12 * Math.max(1, scale / 2);
  return (
    <img
      src={item.icon}
      alt={item.name}
      draggable={false}
      title={item.name}
      style={{
        position: 'absolute',
        right: -size * 0.4,
        bottom: size * 0.9,
        width: size,
        height: size,
        imageRendering: 'pixelated',
        filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.8))',
        pointerEvents: 'none',
        zIndex: 3,
      }}
    />
  );
}

function RespawnCountdown({ respawnAt }: { respawnAt: number }) {
  const [label, setLabel] = useState('');
  useEffect(() => {
    function tick() {
      const remaining = Math.max(0, respawnAt - Date.now());
      const secs = Math.ceil(remaining / 1000);
      setLabel(`${secs}s`);
    }
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [respawnAt]);
  return (
    <span className="text-[9px] font-mono text-amber-200/80" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}>
      {label}
    </span>
  );
}

// ─── Roaming Agent ──────────────────────────────────────────────────
// Wraps PixelAgent with position management, entry animation,
// AI roaming OR keyboard control, and random chat bubbles.

export function RoamingAgent({
  charIndex, name, cssFilter, starred, dead, respawnAt,
  startX, startY, minX, maxX, minY, maxY, moveBounds,
  scale = 3, enterFromX, enterFromY, enterDelay, keys,
  onAttack, posRef: externalPosRef, chatMessage, equippedItemId,
  remotePoseRef, directionRefOut,
}: RoamingAgentProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const internalPosRef = useRef({ x: enterFromX, y: enterFromY });
  const posRef = externalPosRef || internalPosRef;
  const targetRef = useRef({ x: startX, y: startY });
  const arrivedRef = useRef(false);
  const enteredRef = useRef(false);
  const frameIdRef = useRef(0);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keysDown = useRef(new Set<string>());
  const keysRef = useRef(keys);
  const moveBoundsRef = useRef(moveBounds);

  const isControlled = !!keys;
  const isControlledRef = useRef(isControlled);

  // Sync refs from props in an effect (lint forbids ref writes during render).
  useEffect(() => { keysRef.current = keys; }, [keys]);
  useEffect(() => { moveBoundsRef.current = moveBounds; }, [moveBounds]);
  useEffect(() => { isControlledRef.current = isControlled; }, [isControlled]);

  const [direction, setDirection] = useState<Direction>('down');
  const [animState, setAnimState] = useState<AnimState>('walk');

  // Click-to-talk: cycles through the character's `phrases` array from
  // characterTraits.ts. Local-only — each browser has its own cursor.
  // `talkingRef` pauses the AI roam loop so a clicked character stands still
  // while its speech bubble is visible.
  const phraseIdxRef = useRef(0);
  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const talkingRef = useRef(false);
  const [localBubble, setLocalBubble] = useState<string | null>(null);
  const handleSpriteClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (dead) return;
    if (phraseCount(name) === 0) return;
    const phrase = getPhrase(name, phraseIdxRef.current);
    if (!phrase) return;
    phraseIdxRef.current += 1;
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
    setLocalBubble(phrase);
    sfx.play(SFX.chat, 0.35);
    talkingRef.current = true;
    // Duration scales with text length so long lines stay on screen long
    // enough to read; base 3s + ~50ms/char, clamped to [4s, 10s].
    const duration = Math.max(4000, Math.min(10000, 3000 + phrase.length * 50));
    bubbleTimerRef.current = setTimeout(() => {
      setLocalBubble(null);
      talkingRef.current = false;
    }, duration);
  }, [dead, name]);
  useEffect(() => () => {
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
    talkingRef.current = false;
  }, []);
  const bubbleText = localBubble ?? chatMessage ?? null;
  // Lifted above wall zIndex (10000) while a bubble is showing so the text
  // and name label aren't clipped by the room-boundary walls.
  const hasBubbleRef = useRef(false);
  useEffect(() => { hasBubbleRef.current = !!bubbleText; }, [bubbleText]);

  // Track last-applied values so the rAF loop can dedupe setState calls when
  // nothing changed (remote mode would otherwise re-render every frame).
  const lastDirectionRef = useRef<Direction>('down');
  const lastAnimStateRef = useRef<AnimState>('walk');
  const setDirectionDedup = useCallback((d: Direction) => {
    if (lastDirectionRef.current === d) return;
    lastDirectionRef.current = d;
    setDirection(d);
  }, []);
  const setAnimStateDedup = useCallback((s: AnimState) => {
    if (lastAnimStateRef.current === s) return;
    lastAnimStateRef.current = s;
    setAnimState(s);
  }, []);

  // Mirror latest direction into the out-ref so MultiplayerSync can broadcast it.
  useEffect(() => { if (directionRefOut) directionRefOut.current = direction; }, [direction, directionRefOut]);

  // Footsteps — only audible for the controlled player, and only while they're
  // actually walking (not dead, not idle). Loops on walk.mp3; stopped on teardown.
  useEffect(() => {
    if (!isControlled || dead) return;
    if (animState === 'walk') sfx.startLoop(SFX.walk, 0.35);
    else sfx.stopLoop(SFX.walk);
    return () => sfx.stopLoop(SFX.walk);
  }, [isControlled, animState, dead]);

  // AI: pick a new random waypoint and start walking
  const pickNewTarget = useCallback(() => {
    targetRef.current = randomTarget({ minX, maxX, minY, maxY });
    arrivedRef.current = false;
    setDirection(directionToward(posRef.current, targetRef.current));
    setAnimState('walk');
  }, [minX, maxX, minY, maxY, posRef]);

  // AI: arrived at waypoint, idle for a bit then pick new target
  const handleArrival = useCallback(() => {
    arrivedRef.current = true;
    setAnimState(randomIdleState());
    idleTimerRef.current = setTimeout(pickNewTarget, 2000 + Math.random() * 5000);
  }, [pickNewTarget]);

  // Keyboard: listen for movement keys + spacebar (attack) + E (interact)
  useEffect(() => {
    if (!keys) return;

    function onKeyDown(e: KeyboardEvent) {
      if (keys!.includes(e.key)) { e.preventDefault(); keysDown.current.add(e.key); }
      if (e.key === ' ' && onAttack) {
        e.preventDefault();
        sfx.play(SFX.swing, 0.6);
        onAttack(posRef.current);
      }
    }
    function onKeyUp(e: KeyboardEvent) { keysDown.current.delete(e.key); }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); };
  }, [keys, onAttack]);

  // Main loop: entry → then keyboard or AI movement each frame
  useEffect(() => {
    // Delayed entry: agent walks in from offscreen after enterDelay
    const enterTimer = setTimeout(() => {
      enteredRef.current = true;
      setDirection(directionToward({ x: enterFromX, y: enterFromY }, { x: startX, y: startY }));
      setAnimState('walk');
    }, enterDelay * 1000);

    function loop() {
      // Wait until entered
      if (!enteredRef.current) {
        frameIdRef.current = requestAnimationFrame(loop);
        return;
      }

      const pos = posRef.current;
      const remote = remotePoseRef?.current?.[name];

      if (remote) {
        // Remote mode — another browser's Convex upsert is authoritative.
        // Extrapolate forward from the last received pose using the estimated
        // velocity (clamped) to hide the 80ms tick + network latency, then
        // lerp toward that target. Faster lerp factor catches up quickly when
        // the sender changes direction.
        const ageMs = Math.min(180, Math.max(0, performance.now() - remote.recvAt));
        const MAX_V = 0.4; // px/ms — sanity clamp; keyboard speed is ~0.12 px/ms
        const vx = Math.max(-MAX_V, Math.min(MAX_V, remote.vx));
        const vy = Math.max(-MAX_V, Math.min(MAX_V, remote.vy));
        const targetX = remote.x + vx * ageMs;
        const targetY = remote.y + vy * ageMs;
        const dx = targetX - pos.x;
        const dy = targetY - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.5) {
          pos.x = targetX;
          pos.y = targetY;
        } else {
          pos.x += dx * 0.55;
          pos.y += dy * 0.55;
        }
        setDirectionDedup(remote.direction);
        setAnimStateDedup(dist > 0.4 || Math.hypot(vx, vy) > 0.01 ? 'walk' : 'idle');
      } else if (isControlledRef.current && keysRef.current && moveBoundsRef.current) {
        // Keyboard mode — walkable region is rooms + doorways minus wall blockers.
        const result = applyKeyboard(pos, keysDown.current, keysRef.current, moveBoundsRef.current);
        if (result.moving) {
          setDirectionDedup(result.direction);
          setAnimStateDedup('walk');
        } else {
          setAnimStateDedup('idle');
        }
      } else if (talkingRef.current) {
        // Paused while the character is mid-speech-bubble — hold still so the
        // reader can actually follow the text without the sprite wandering off.
        setAnimStateDedup('idle');
      } else {
        // AI roaming mode
        const arrived = stepToward(pos, targetRef.current);
        if (arrived && !arrivedRef.current) handleArrival();
      }

      // Update DOM position directly (no React re-render)
      if (containerRef.current) {
        containerRef.current.style.left = `${pos.x}px`;
        containerRef.current.style.top = `${pos.y}px`;
        // While a speech bubble is visible, punch the whole agent above the
        // wall layer (10000) so the bubble + name aren't clipped. Otherwise
        // stick to feet-Y-based depth so furniture still sorts correctly.
        containerRef.current.style.zIndex = hasBubbleRef.current
          ? `${11000 + Math.floor(pos.y)}`
          : `${Math.floor(pos.y)}`;
      }

      frameIdRef.current = requestAnimationFrame(loop);
    }

    frameIdRef.current = requestAnimationFrame(loop);

    return () => {
      clearTimeout(enterTimer);
      cancelAnimationFrame(frameIdRef.current);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="absolute"
      style={{
        left: enterFromX, top: enterFromY, zIndex: Math.floor(enterFromY),
      }}
    >
      <div className="relative flex flex-col items-center">
        {/* Star badge */}
        {starred && !dead && (
          <div style={{
            position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)',
            fontSize: 14, zIndex: 9999,
            filter: 'drop-shadow(0 0 4px rgba(255,231,146,0.8))',
            animation: 'starBob 1.5s ease-in-out infinite',
          }}>
            ⭐
          </div>
        )}

        {bubbleText && <SpeechBubble message={bubbleText} ghost={dead} />}

        {dead ? (
          <div className="flex flex-col items-center gap-0.5">
            <AngelSprite scale={scale} />
            <span
              className="text-[10px] font-semibold whitespace-nowrap leading-none"
              style={{ color: 'rgba(255,240,200,0.85)', textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}
            >
              {name}
            </span>
            {respawnAt != null && <RespawnCountdown respawnAt={respawnAt} />}
          </div>
        ) : (
          <div className="relative" onClick={handleSpriteClick} style={{ cursor: 'pointer' }}>
            <PixelAgent
              charIndex={charIndex}
              direction={direction}
              state={animState}
              scale={scale}
              cssFilter={cssFilter}
              name={name}
            />
            {equippedItemId && <EquippedBadge itemId={equippedItemId} scale={scale} />}
          </div>
        )}
      </div>
    </div>
  );
}
