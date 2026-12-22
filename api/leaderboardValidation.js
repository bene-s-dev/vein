/**
 * Reine Validierungs- und CORS-Helfer für /api/leaderboard.
 * Werden von der Vercel-Serverless-Funktion und den Unit-Tests gemeinsam genutzt.
 */

export const ALLOWED_ORIGINS = [
  'https://vein.benedrive.de',
  'https://www.vein.benedrive.de',
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

export function getAllowedOrigins() {
  const extraRaw = process.env.LEADERBOARD_EXTRA_ORIGINS || '';
  if (!extraRaw.trim()) return ALLOWED_ORIGINS;
  const extras = extraRaw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return [...new Set([...ALLOWED_ORIGINS, ...extras])];
}

export function applyCors(req, res) {
  const origin = typeof req?.headers?.origin === 'string' ? req.headers.origin.trim() : '';
  if (!origin) return false;
  const allowed = getAllowedOrigins();
  if (!allowed.includes(origin)) return false;

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}

const CONTROL_AND_ZW_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\uFEFF]/g;
const ALLOWED_NAME_RE = /^[\p{L}\p{N} _.\-]+$/u;

export function validateName(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Name fehlt oder ist ungültig.' };
  }
  const cleaned = raw
    .normalize('NFC')
    .replace(CONTROL_AND_ZW_RE, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 2) {
    return { ok: false, error: 'Name muss mindestens 2 Zeichen lang sein.' };
  }
  if (cleaned.length > 20) {
    return { ok: false, error: 'Name darf maximal 20 Zeichen lang sein.' };
  }
  if (!ALLOWED_NAME_RE.test(cleaned)) {
    return { ok: false, error: 'Name enthält unzulässige Zeichen.' };
  }

  return {
    ok: true,
    name: cleaned,
    lowerName: cleaned.toLowerCase()
  };
}

const PLAYER_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
// Client-Zugangsdaten werden aus diesem Alphabet (36 Zeichen) erzeugt. Die gleiche
// Zeichenmenge erhält bestehende gespeicherte Zugangsdaten, lehnt aber Leerzeichen,
// Steuerzeichen und andere fehlerhafte Token-Eingaben ab.
const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function validatePlayerCredentials(playerId, token) {
  const cleanId = typeof playerId === 'string' ? playerId.trim() : '';
  const cleanToken = typeof token === 'string' ? token.trim() : '';

  if (!PLAYER_ID_RE.test(cleanId) || !TOKEN_RE.test(cleanToken)) {
    return { ok: false, error: 'Ungültige Spieler-Signatur.' };
  }

  return { ok: true, playerId: cleanId, token: cleanToken };
}

function parseStrictInteger(value) {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    return NaN;
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return NaN;
  }
  return num;
}

export function validateScoreRange(depth, level) {
  const cleanDepth = parseStrictInteger(depth);
  if (Number.isNaN(cleanDepth) || cleanDepth < 1 || cleanDepth > 5000) {
    return { ok: false, status: 400, error: 'Unplausibler Tiefenwert.' };
  }

  const cleanLevel = parseStrictInteger(level);
  if (Number.isNaN(cleanLevel) || cleanLevel < 1 || cleanLevel > 25) {
    return { ok: false, status: 400, error: 'Unplausibler Levelwert.' };
  }

  return { ok: true, depth: cleanDepth, level: cleanLevel };
}

export function validateScorePayload({ depth, level, existing, now = Date.now() }) {
  const rangeCheck = validateScoreRange(depth, level);
  if (!rangeCheck.ok) {
    return rangeCheck;
  }
  const cleanDepth = rangeCheck.depth;
  const cleanLevel = rangeCheck.level;

  if (!existing) {
    return {
      ok: false,
      status: 400,
      code: 'CLAIM_REQUIRED',
      error: 'Spielername muss zuerst registriert werden.'
    };
  }

  if (existing.lastSubmitMs && (now - existing.lastSubmitMs) < 3000) {
    return { ok: false, status: 429, error: 'Zu viele Anfragen.' };
  }

  const refTime = existing.lastSubmitMs || existing.createdAt || now;
  const elapsedSec = Math.max(1, (now - refTime) / 1000);
  const prevDepth = Number(existing.depth) || 0;
  const depthGain = cleanDepth - prevDepth;
  const maxAllowedGain = Math.max(250, Math.round(elapsedSec * 25));

  if (depthGain > maxAllowedGain) {
    return { ok: false, status: 400, error: 'Unplausibler Tiefensprung.' };
  }

  return {
    ok: true,
    depth: cleanDepth,
    level: cleanLevel
  };
}
