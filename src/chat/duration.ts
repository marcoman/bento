/**
 * Render an elapsed time the way a person would say it.
 * Under a minute stays in seconds. Past that, minutes carry the bulk.
 */
export function formatElapsed(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const totalSeconds = safe / 1000;
  let minutes = Math.floor(totalSeconds / 60);
  let seconds = totalSeconds - minutes * 60;
  if (Number(seconds.toFixed(1)) >= 60) {
    minutes += 1;
    seconds = 0;
  }
  if (minutes === 0) return `${seconds.toFixed(1)}s`;
  return `${minutes}m ${seconds.toFixed(1)}s`;
}
