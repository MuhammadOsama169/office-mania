import { useEffect, useRef, useState, useCallback } from 'react';
import type { Direction, AnimState, SpriteProps, RoamingAgentProps } from '../types';
import { FRAME_W, FRAME_H, getFrameCol, getFrameDuration, drawFrame } from '../lib/spriteRenderer';
import { randomTarget, directionToward, randomIdleState, stepToward, applyKeyboard } from '../lib/movement';
import { sfx, SFX } from '../lib/audio';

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

function SpeechBubble({ message }: { message: string }) {
  return (
    <div style={{
      background: '#fff', color: '#1a1a1a', fontSize: 9, fontWeight: 600,
      padding: '3px 7px', borderRadius: 6, whiteSpace: 'nowrap', maxWidth: 140,
      textAlign: 'center', lineHeight: 1.3, boxShadow: '0 2px 8px rgba(0,0,0,0.5)',
      marginTop: 2, pointerEvents: 'none',
    }}>
      {message}
    </div>
  );
}

// ─── Roaming Agent ──────────────────────────────────────────────────
// Wraps PixelAgent with position management, entry animation,
// AI roaming OR keyboard control, and random chat bubbles.

export function RoamingAgent({
  charIndex, name, cssFilter, starred, dead,
  startX, startY, minX, maxX, minY, maxY, moveBounds,
  scale = 3, enterFromX, enterFromY, enterDelay, keys,
  onAttack, posRef: externalPosRef, chatMessage,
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
        // Remote mode — another browser's Convex upsert is authoritative. Lerp
        // toward the reported position; snap when close so the tail of the
        // interpolation doesn't drag visibly after the sender stops.
        const dx = remote.x - pos.x;
        const dy = remote.y - pos.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.5) {
          pos.x = remote.x;
          pos.y = remote.y;
        } else {
          pos.x += dx * 0.35;
          pos.y += dy * 0.35;
        }
        setDirectionDedup(remote.direction);
        setAnimStateDedup(dist > 0.4 ? 'walk' : 'idle');
      } else if (isControlledRef.current && keysRef.current && moveBoundsRef.current) {
        // Keyboard mode — walkable region is rooms + doorways minus wall blockers.
        const result = applyKeyboard(pos, keysDown.current, keysRef.current, moveBoundsRef.current);
        if (result.moving) {
          setDirectionDedup(result.direction);
          setAnimStateDedup('walk');
        } else {
          setAnimStateDedup('idle');
        }
      } else {
        // AI roaming mode
        const arrived = stepToward(pos, targetRef.current);
        if (arrived && !arrivedRef.current) handleArrival();
      }

      // Update DOM position directly (no React re-render)
      if (containerRef.current) {
        containerRef.current.style.left = `${pos.x}px`;
        containerRef.current.style.top = `${pos.y}px`;
        containerRef.current.style.zIndex = `${Math.floor(pos.y)}`;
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
        transition: dead ? 'opacity 0.3s, transform 0.5s' : undefined,
        opacity: dead ? 0 : 1,
        transform: dead ? 'rotate(90deg) scale(0.5)' : undefined,
        pointerEvents: dead ? 'none' : undefined,
      }}
    >
      <div className="relative">
        {/* Star badge */}
        {starred && (
          <div style={{
            position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)',
            fontSize: 14, zIndex: 9999,
            filter: 'drop-shadow(0 0 4px rgba(255,231,146,0.8))',
            animation: 'starBob 1.5s ease-in-out infinite',
          }}>
            ⭐
          </div>
        )}

        {chatMessage && <SpeechBubble message={chatMessage} />}
        <PixelAgent
          charIndex={charIndex}
          direction={direction}
          state={dead ? 'idle' : animState}
          scale={scale}
          cssFilter={dead ? 'grayscale(1) brightness(0.5)' : cssFilter}
          name={name}
        />

      </div>
    </div>
  );
}
