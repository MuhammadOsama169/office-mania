import { useEffect, useRef } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Direction, DeathRecord, RemotePose } from '../types';

interface Props {
  controlledName: string | null;
  sessionId: string;
  authed: boolean;
  posRefs: Record<string, React.MutableRefObject<{ x: number; y: number }>>;
  directionRefOut: React.MutableRefObject<Direction>;
  chatMessageRef: React.MutableRefObject<string | null>;
  equippedItemIdRef: React.MutableRefObject<string | null>;
  remotePoseRef: React.MutableRefObject<Record<string, RemotePose>>;
  onRemoteChatsChange: (chats: Record<string, string | null>) => void;
  onRemoteEquippedChange: (eq: Record<string, string | null>) => void;
  onTopKillsChange: (rows: Array<{ name: string; kills: number }>) => void;
  onTopMemeTimesChange: (rows: Array<{ name: string; ms: number }>) => void;
  onDeathsChange: (deaths: Map<string, DeathRecord>) => void;
  /** Fired when the server's row for `controlledName` is owned by a different
   *  sessionId — means an authed login preempted this client's guest session. */
  onPreempted?: () => void;
  killActionRef: React.MutableRefObject<((victim: string, x: number, y: number) => void) | null>;
  recordMemeTimeActionRef: React.MutableRefObject<((name: string, ms: number) => void) | null>;
}

/**
 * Convex multiplayer glue. Rendered only when VITE_CONVEX_URL is set.
 * - Broadcasts the controlled player's pose + chat while moving (fast) and
 *   idles the write loop when nothing has changed.
 * - Subscribes to `players.list`; projects remote poses into the shared ref
 *   (per-frame read by RoamingAgent) and remote chats into React state (low
 *   frequency, re-renders fine).
 * - Subscribes to `listDeaths`; projects into OfficeScene's deadAgents.
 * - Exposes a `kill` action via ref so the parent's handleAttack can publish
 *   an attack to everyone without needing the Convex hook itself.
 */

/** ms between pose upserts while the player is actively moving. Lower =
 *  smoother remote, higher Convex write volume. 60ms gives ~16 writes/sec. */
const MOVE_TICK_MS = 60;
/** Pixel dedupe threshold — below this, we treat the position as unchanged. */
const MIN_MOVE_PX = 0.05;
export function MultiplayerSync({
  controlledName,
  sessionId,
  authed,
  posRefs,
  directionRefOut,
  chatMessageRef,
  equippedItemIdRef,
  remotePoseRef,
  onRemoteChatsChange,
  onRemoteEquippedChange,
  onTopKillsChange,
  onTopMemeTimesChange,
  onDeathsChange,
  onPreempted,
  killActionRef,
  recordMemeTimeActionRef,
}: Props) {
  const upsert = useMutation(api.players.upsert);
  const disconnect = useMutation(api.players.disconnect);
  const kill = useMutation(api.players.kill);
  const recordMemeTime = useMutation(api.scores.recordMemeTime);
  const players = useQuery(api.players.list);
  const deaths = useQuery(api.players.listDeaths);
  const topKills = useQuery(api.scores.listTopKills);
  const topMemeTimes = useQuery(api.scores.listTopMemeTimes);

  const lastSent = useRef<{
    x: number;
    y: number;
    direction: Direction;
    chatMessage: string | null;
    equippedItemId: string | null;
  } | null>(null);

  // Expose kill through the parent's ref (stable slot, swap implementation).
  useEffect(() => {
    killActionRef.current = (victim, x, y) => {
      void kill({ victim, x, y, attacker: controlledName ?? undefined });
    };
    return () => { killActionRef.current = null; };
  }, [kill, killActionRef, controlledName]);

  // Expose the meme-time recorder the same way the kill action is exposed.
  useEffect(() => {
    recordMemeTimeActionRef.current = (name, ms) => {
      void recordMemeTime({ name, ms });
    };
    return () => { recordMemeTimeActionRef.current = null; };
  }, [recordMemeTime, recordMemeTimeActionRef]);

  // Broadcast loop: dedupe against lastSent so a still, silent player writes
  // nothing. When anything changed (pose, facing, chat), send the full payload.
  useEffect(() => {
    if (!controlledName) return;
    const name = controlledName;
    const posRef = posRefs[name];
    if (!posRef) return;

    lastSent.current = null;

    const id = setInterval(() => {
      const pos = posRef.current;
      const direction = directionRefOut.current;
      const chat = chatMessageRef.current;
      const equipped = equippedItemIdRef.current;
      const prev = lastSent.current;
      const movedEnough = !prev || Math.hypot(pos.x - prev.x, pos.y - prev.y) > MIN_MOVE_PX;
      const facingChanged = !prev || prev.direction !== direction;
      const chatChanged = !prev || prev.chatMessage !== chat;
      const equippedChanged = !prev || prev.equippedItemId !== equipped;
      if (!movedEnough && !facingChanged && !chatChanged && !equippedChanged) return;

      lastSent.current = { x: pos.x, y: pos.y, direction, chatMessage: chat, equippedItemId: equipped };
      upsert({
        name,
        x: pos.x,
        y: pos.y,
        direction,
        chatMessage: chat,
        equippedItemId: equipped,
        sessionId,
        authed,
      }).catch(() => { /* transient network blips — next tick retries */ });
    }, MOVE_TICK_MS);

    const handleUnload = () => { void disconnect({ name }); };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(id);
      window.removeEventListener('beforeunload', handleUnload);
      void disconnect({ name });
    };
  }, [controlledName, posRefs, directionRefOut, chatMessageRef, equippedItemIdRef, upsert, disconnect, sessionId, authed]);

  // Project players query into remote-pose ref (hot path — ref, not state)
  // and remote-chat state (cold path — React state, few updates).
  // We estimate a per-remote velocity from two successive updates so the
  // renderer can extrapolate forward by ~1 packet interval, hiding the
  // network-round-trip component of the lag.
  const lastChatsJSON = useRef<string>('');
  const lastEquippedJSON = useRef<string>('');
  const lastTopKillsJSON = useRef<string>('');
  const lastTopMemeTimesJSON = useRef<string>('');
  const prevPoseRef = useRef<Record<string, { x: number; y: number; t: number }>>({});
  // Preemption grace period: reset on every login so the first query tick
  // after mount (which may still reflect pre-upsert state) doesn't falsely
  // bounce the user back to the picker. Initialised in an effect to keep the
  // render path pure.
  const preemptArmedAtRef = useRef<number>(0);
  useEffect(() => { preemptArmedAtRef.current = performance.now(); }, [controlledName, sessionId]);
  useEffect(() => {
    if (!players) return;
    const now = performance.now();
    const nextPoses: Record<string, RemotePose> = {};
    const nextChats: Record<string, string | null> = {};
    const nextEquipped: Record<string, string | null> = {};
    const prevMap = prevPoseRef.current;
    const keptPrev: Record<string, { x: number; y: number; t: number }> = {};
    let preempted = false;
    for (const p of players) {
      if (p.name === controlledName) {
        // Only fire preemption for a *real* authed takeover by a different
        // session, and only after a short grace period so our own first
        // upsert has time to land before we self-trigger.
        const rowSession = (p as { sessionId?: string }).sessionId;
        const rowAuthed = (p as { authed?: boolean }).authed === true;
        const mismatched = !!rowSession && rowSession !== sessionId;
        const armed = performance.now() - preemptArmedAtRef.current > 1500;
        if (mismatched && rowAuthed && !authed && armed) preempted = true;
        continue;
      }
      const prev = prevMap[p.name];
      let vx = 0, vy = 0;
      if (prev) {
        const dt = Math.max(1, now - prev.t);
        const dx = p.x - prev.x;
        const dy = p.y - prev.y;
        // Tiny float jitter would otherwise feed noise into extrapolation.
        if (Math.hypot(dx, dy) > MIN_MOVE_PX) {
          vx = dx / dt;
          vy = dy / dt;
        }
      }
      const equipped = (p as { equippedItemId?: string | null }).equippedItemId ?? null;
      nextPoses[p.name] = {
        x: p.x,
        y: p.y,
        direction: p.direction,
        chatMessage: p.chatMessage ?? null,
        equippedItemId: equipped,
        recvAt: now,
        vx,
        vy,
      };
      nextChats[p.name] = p.chatMessage ?? null;
      nextEquipped[p.name] = equipped;
      keptPrev[p.name] = { x: p.x, y: p.y, t: now };
    }
    remotePoseRef.current = nextPoses;
    prevPoseRef.current = keptPrev;

    const chatsJSON = JSON.stringify(nextChats);
    if (chatsJSON !== lastChatsJSON.current) {
      lastChatsJSON.current = chatsJSON;
      onRemoteChatsChange(nextChats);
    }
    const equippedJSON = JSON.stringify(nextEquipped);
    if (equippedJSON !== lastEquippedJSON.current) {
      lastEquippedJSON.current = equippedJSON;
      onRemoteEquippedChange(nextEquipped);
    }
    if (preempted && onPreempted) onPreempted();
  }, [players, controlledName, sessionId, authed, remotePoseRef, onRemoteChatsChange, onRemoteEquippedChange, onPreempted]);

  // Leaderboards — pushed through reactive queries on the `scores` table so
  // they're shared across all browsers and survive disconnects.
  useEffect(() => {
    if (!topKills) return;
    const json = JSON.stringify(topKills);
    if (json !== lastTopKillsJSON.current) {
      lastTopKillsJSON.current = json;
      onTopKillsChange(topKills);
    }
  }, [topKills, onTopKillsChange]);

  useEffect(() => {
    if (!topMemeTimes) return;
    const json = JSON.stringify(topMemeTimes);
    if (json !== lastTopMemeTimesJSON.current) {
      lastTopMemeTimesJSON.current = json;
      onTopMemeTimesChange(topMemeTimes);
    }
  }, [topMemeTimes, onTopMemeTimesChange]);

  // Project deaths query into parent state.
  useEffect(() => {
    if (!deaths) return;
    const map = new Map<string, DeathRecord>();
    for (const d of deaths) {
      map.set(d.name, { x: d.x, y: d.y, respawnAt: d.respawnAt });
    }
    onDeathsChange(map);
  }, [deaths, onDeathsChange]);

  return null;
}
