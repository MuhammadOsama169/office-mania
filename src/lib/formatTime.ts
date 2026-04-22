export function formatTime(seconds: number): string {
  const total = Math.max(0, seconds);
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  const ms = Math.floor((total - Math.floor(total)) * 10);
  return m > 0
    ? `${m}:${s.toString().padStart(2, '0')}.${ms}`
    : `${s}.${ms}s`;
}
