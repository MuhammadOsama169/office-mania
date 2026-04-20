import { useEffect, useRef } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Direction, DeathRecord, RemotePose } from '../types';

interface Props {
  controlledName: string | null;
  posRefs: Record<string, React.MutableRefObject<{ x: number; y: number }>>;
  directionRefOut: React.MutableRefObject<Direction>;
  chatMessageRef: React.MutableRefObject<string | null>;
  remotePoseRef: React.MutableRefObject<Record<string, RemotePose>>;
  onRemoteChatsChange: (chats: Record<string, string | null>) => void;
  onDeathsChange: (deaths: Map<string, DeathRecord>) => void;
  killActionRef: React.MutableRefObject<((victim: string, x: number, y: number) => void) | null>;
}

/**
 * Convex multiplayer glue. Rendered only when VITE_CONVEX_URL is set.
 * - Broadcasts controlled player's pose + chat to `players` at 150ms, skipping
 *   frames where nothing changed so idle players generate zero writes.
 * - Subscribes to `players.list`; projects remote poses into the shared ref
 *   (per-frame read by RoamingAgent) and remote chats into React state (low
 *   frequency, re-renders fine).
 * - Subscribes to `listDeaths`; projects into OfficeScene's deadAgents.
 * - Exposes a `kill` action via ref so the parent's handleAttack can publish
 *   an attack to everyone without needing the Convex hook itself.
 */
export function MultiplayerSync({
  controlledName,
  posRefs,
  directionRefOut,
  chatMessageRef,
  remotePoseRef,
  onRemoteChatsChange,
  onDeathsChange,
  killActionRef,
}: Props) {
  const upsert = useMutation(api.players.upsert);
  const disconnect = useMutation(api.players.disconnect);
  const kill = useMutation(api.players.kill);
  const players = useQuery(api.players.list);
  const deaths = useQuery(api.players.listDeaths);

  const lastSent = useRef<{ x: number; y: number; direction: Direction; chatMessage: string | null } | null>(null);

  // Expose kill through the parent's ref (stable slot, swap implementation).
  useEffect(() => {
    killActionRef.current = (victim, x, y) => {
      void kill({ victim, x, y });
    };
    return () => { killActionRef.current = null; };
  }, [kill, killActionRef]);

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
      const prev = lastSent.current;
      const movedEnough = !prev || Math.hypot(pos.x - prev.x, pos.y - prev.y) > 0.5;
      const facingChanged = !prev || prev.direction !== direction;
      const chatChanged = !prev || prev.chatMessage !== chat;
      if (!movedEnough && !facingChanged && !chatChanged) return;

      lastSent.current = { x: pos.x, y: pos.y, direction, chatMessage: chat };
      upsert({
        name,
        x: pos.x,
        y: pos.y,
        direction,
        chatMessage: chat,
      }).catch(() => { /* transient network blips — next tick retries */ });
    }, 150);

    const handleUnload = () => { void disconnect({ name }); };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(id);
      window.removeEventListener('beforeunload', handleUnload);
      void disconnect({ name });
    };
  }, [controlledName, posRefs, directionRefOut, chatMessageRef, upsert, disconnect]);

  // Project players query into remote-pose ref (hot path — ref, not state)
  // and remote-chat state (cold path — React state, few updates).
  const lastChatsJSON = useRef<string>('');
  useEffect(() => {
    if (!players) return;
    const nextPoses: Record<string, RemotePose> = {};
    const nextChats: Record<string, string | null> = {};
    for (const p of players) {
      if (p.name === controlledName) continue;
      nextPoses[p.name] = {
        x: p.x,
        y: p.y,
        direction: p.direction,
        chatMessage: p.chatMessage ?? null,
      };
      nextChats[p.name] = p.chatMessage ?? null;
    }
    remotePoseRef.current = nextPoses;

    // Only re-render parent when the chat map actually changes — most query
    // updates are pure position churn and shouldn't trigger React re-renders.
    const serialized = JSON.stringify(nextChats);
    if (serialized !== lastChatsJSON.current) {
      lastChatsJSON.current = serialized;
      onRemoteChatsChange(nextChats);
    }
  }, [players, controlledName, remotePoseRef, onRemoteChatsChange]);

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
