export const MEMES: string[] = [
  '/memes/yeah-i-guess-bro.png',
  '/memes/no-memes.webp',
  '/memes/what-do-you-mean-by-that.jpeg',
  '/memes/angry-cat.jpeg',
  '/memes/tailong.jpeg',
  '/memes/claude-idea.jpeg',
  '/memes/deploy-prod.jpeg',
];

// Rolling blacklist of recently returned memes so back-to-back puzzles and
// refresh-button rolls don't keep landing on the same 2–3 images. Keep this
// below MEMES.length - 1 so there's always at least one valid candidate.
const RECENT_LIMIT = Math.max(1, Math.min(4, MEMES.length - 2));
const recentMemes: string[] = [];

export function pickRandomMeme(exclude?: string): string {
  if (MEMES.length <= 1) return MEMES[0];
  const avoid = new Set<string>(recentMemes);
  if (exclude) avoid.add(exclude);
  let pool = MEMES.filter((m) => !avoid.has(m));
  if (pool.length === 0) pool = exclude ? MEMES.filter((m) => m !== exclude) : MEMES;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  recentMemes.push(pick);
  while (recentMemes.length > RECENT_LIMIT) recentMemes.shift();
  return pick;
}

/** Fisher–Yates on [0..n-1]. Rerolls if the result is the identity arrangement
 *  so the puzzle never starts already-solved. */
export function scramble(n: number): number[] {
  while (true) {
    const arr = Array.from({ length: n }, (_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.some((v, i) => v !== i)) return arr;
  }
}

export function isSolved(pieces: number[]): boolean {
  return pieces.every((p, i) => p === i);
}

export function swapPieces(pieces: number[], a: number, b: number): number[] {
  if (a === b || a < 0 || b < 0 || a >= pieces.length || b >= pieces.length) return pieces;
  const next = pieces.slice();
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}
