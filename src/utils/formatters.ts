/**
 * Shared Formatierungs-Helfer für konsistente Zahlen-, Geld- & Zeitdarstellung.
 */

export function formatEuro(amount: number | null | undefined): string {
  const num = Number(amount) || 0;
  return `€${Math.round(num).toLocaleString('de-DE')}`;
}

export function formatClockMs(ms: number | null | undefined): string {
  const totalSec = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDepthMeters(depth: number | null | undefined): string {
  const m = Math.max(0, Math.floor(Number(depth) || 0));
  return `${m.toLocaleString('de-DE')} m`;
}
