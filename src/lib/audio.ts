/**
 * Dead-simple SFX helper.
 * - Preloads each clip once on first use and caches the Audio element.
 * - `play` for one-shots (rewinds to start; overlapping same sound just restarts).
 * - `startLoop` / `stopLoop` for sustained sounds like footsteps.
 *
 * Browser autoplay policy: playback requires a prior user gesture. The login
 * modal's submit click satisfies that — every play() after login works.
 */
class SfxPlayer {
  private cache = new Map<string, HTMLAudioElement>();
  private looping = new Set<string>();

  private get(src: string): HTMLAudioElement {
    let a = this.cache.get(src);
    if (!a) {
      a = new Audio(src);
      a.preload = 'auto';
      this.cache.set(src, a);
    }
    return a;
  }

  play(src: string, volume = 1) {
    const a = this.get(src);
    a.loop = false;
    a.volume = volume;
    try { a.currentTime = 0; } catch { /* some browsers throw before first load */ }
    void a.play().catch(() => { /* autoplay blocked before first gesture */ });
  }

  startLoop(src: string, volume = 0.4) {
    if (this.looping.has(src)) return;
    this.looping.add(src);
    const a = this.get(src);
    a.loop = true;
    a.volume = volume;
    void a.play().catch(() => { /* retried on next call */ });
  }

  stopLoop(src: string) {
    if (!this.looping.has(src)) return;
    this.looping.delete(src);
    const a = this.cache.get(src);
    if (a) {
      a.pause();
      try { a.currentTime = 0; } catch { /* noop */ }
    }
  }
}

export const sfx = new SfxPlayer();

export const SFX = {
  walk: '/audio/walk.mp3',
  swing: '/audio/swing.mp3',
  chat: '/audio/chat.mp3',
} as const;
