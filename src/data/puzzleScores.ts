export interface PuzzleScore {
  seconds: number;
  name: string;
}

const KEY = 'puzzle-top-times-v2';
const LEGACY_KEY = 'puzzle-top-times';
const MAX = 5;

function readRaw(): PuzzleScore[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((e): e is PuzzleScore =>
            e && typeof e.seconds === 'number' && Number.isFinite(e.seconds) && typeof e.name === 'string')
          .slice(0, MAX);
      }
    }
    // One-shot migration from the old "times only" format.
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const arr = JSON.parse(legacy);
      if (Array.isArray(arr)) {
        return arr
          .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
          .slice(0, MAX)
          .map((seconds) => ({ seconds, name: '—' }));
      }
    }
  } catch { /* private mode, bad JSON, etc. */ }
  return [];
}

export function getTopTimes(): PuzzleScore[] {
  // Collapse any legacy duplicates (earlier versions kept every solve,
  // letting one player fill multiple slots).
  const byName = new Map<string, PuzzleScore>();
  for (const s of readRaw()) {
    const prev = byName.get(s.name);
    if (!prev || s.seconds < prev.seconds) byName.set(s.name, s);
  }
  return [...byName.values()].sort((a, b) => a.seconds - b.seconds).slice(0, MAX);
}

export function recordTime(seconds: number, name: string): PuzzleScore[] {
  // One slot per player — keep only each name's best time, then rank.
  const byName = new Map<string, PuzzleScore>();
  for (const s of getTopTimes()) byName.set(s.name, s);
  const existing = byName.get(name);
  if (!existing || seconds < existing.seconds) byName.set(name, { seconds, name });
  const next = [...byName.values()]
    .sort((a, b) => a.seconds - b.seconds)
    .slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, seconds);
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  const ms = Math.floor((total - Math.floor(total)) * 10);
  return m > 0
    ? `${m}:${s.toString().padStart(2, '0')}.${ms}`
    : `${s}.${ms}s`;
}
