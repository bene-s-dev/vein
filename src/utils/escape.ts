/**
 * escape.ts
 * Zentrales HTML-Escaping & Eingabe-Sanitising für alle dynamischen Spieler-,
 * Leaderboard- und Save-Strings (Schutz vor Stored XSS).
 */

const HTML_ESCAPE_MAP: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

/**
 * Escaped alle fünf sicherheitsrelevanten HTML- & Attributzeichen (& < > " ').
 */
export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

/**
 * Bereinigt Spielernamen an Eingabe-, Save-Import- und Leaderboard-Grenzen:
 * Unicode NFC, keine Steuer-/Zero-Width-Zeichen, keine HTML-Tags, max. 20 Zeichen.
 */
export function sanitizePlayerName(value: unknown, fallback = 'Fahrer'): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\uFEFF]/g, '')
    .replace(/[<>"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Bereinigt Fahrzeug-Rufzeichen (nur Großbuchstaben, Ziffern, Bindestrich, Unterstrich; max. 16 Zeichen).
 */
export function sanitizeCallsign(value: unknown, fallback = 'VEIN-01'): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Escaped SQL-LIKE-Wildcards (%, _, \) für sichere Supabase .ilike()-Abfragen.
 */
export function escapeSqlLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Wandelt einen unvertrauenswürdigen Wert (z. B. aus rohem Save-JSON oder localStorage-Metadaten)
 * in eine endliche Zahl um und fällt bei nicht-numerischen/NaN/Infinity-Werten sicher zurück.
 */
export function toSafeNumber(value: unknown, fallback = 0, min = -Infinity, max = Infinity): number {
  const n = typeof value === 'number'
    ? value
    : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Wie toSafeNumber, schneidet das Ergebnis aber auf eine Ganzzahl ab (für Stufen, Tiefen, Anzahlen).
 */
export function toSafeInt(value: unknown, fallback = 0, min = -Infinity, max = Infinity): number {
  const n = toSafeNumber(value, fallback, min, max);
  return Math.trunc(n);
}
