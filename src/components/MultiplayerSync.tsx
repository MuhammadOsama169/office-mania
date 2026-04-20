import { useEffect } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import type { Direction, RemotePose } from '../types';

interface Props {
  controlledName: string | null;
  posRefs: Record<string, React.MutableRefObject<{ x: number; y: number }>>;
  directionRefOut: React.MutableRefObject<Direction>;
  remotePoseRef: React.MutableRefObject<Record<string, RemotePose>>;
}

/**
 * Convex multiplayer glue. Rendered only when VITE_CONVEX_URL is set.
 * - Every 150ms, upserts the controlled player's pose into `players`.
 * - Subscribes to `players.list` and projects every *other* player into
 *   `remotePoseRef` so RoamingAgent can snap them to remote-authoritative
 *   positions instead of running local AI roaming.
 * - On unmount / browser unload / controlled name change, calls `disconnect`.
 */
export function MultiplayerSync({ controlledName, posRefs, directionRefOut, remotePoseRef }: Props) {
  const upsert = useMutation(api.players.upsert);
  const disconnect = useMutation(api.players.disconnect);
  const players = useQuery(api.players.list);

  // Broadcast controlled player's pose on an interval, and disconnect on
  // cleanup so a logout or tab close immediately removes the record.
  useEffect(() => {
    if (!controlledName) return;
    const name = controlledName;
    const posRef = posRefs[name];
    if (!posRef) return;

    const id = setInterval(() => {
      const pos = posRef.current;
      upsert({
        name,
        x: pos.x,
        y: pos.y,
        direction: directionRefOut.current,
      }).catch(() => { /* ignore transient network blips */ });
    }, 150);

    const handleUnload = () => { void disconnect({ name }); };
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(id);
      window.removeEventListener('beforeunload', handleUnload);
      void disconnect({ name });
    };
  }, [controlledName, posRefs, directionRefOut, upsert, disconnect]);

  // Project the latest query result into the shared remote-pose bucket.
  // Excluding our own name keeps local keyboard control authoritative.
  useEffect(() => {
    if (!players) return;
    const next: Record<string, RemotePose> = {};
    for (const p of players) {
      if (p.name === controlledName) continue;
      next[p.name] = { x: p.x, y: p.y, direction: p.direction };
    }
    remotePoseRef.current = next;
  }, [players, controlledName, remotePoseRef]);

  return null;
}
