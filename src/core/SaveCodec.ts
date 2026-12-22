/**
 * SaveCodec.ts
 * Verschlüsselung, Prüfsummen-Verifikation (FNV-1a) und Base64Url-Kodierung
 * für VEIN1-Spielstand-Codes (inkl. Legacy-JSON-Fallback).
 */

export const MAX_SAVE_INPUT_CHARS = 2 * 1024 * 1024;
export const MAX_SAVE_JSON_CHARS = 2 * 1024 * 1024;
// Base64url vergrößert die gepackte Nutzlast um 4/3; gültige VEIN1-Codes erlauben,
// deren dekodiertes JSON innerhalb von MAX_SAVE_JSON_CHARS liegt, auch wenn der Code selbst 2 MB überschreitet.
export const MAX_SAVE_ENCODED_CHARS = 6 + Math.ceil(((MAX_SAVE_JSON_CHARS + 4) * 4) / 3);

export interface DecodedSavePayload<T = Record<string, any>> {
  data: T;
  jsonStr: string;
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function fnv1aWithSalt(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  const salt = 'VEIN#B4S3-2026!K3Y';
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  for (let i = 0; i < salt.length; i++) {
    hash ^= salt.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function xorStream(bytes: Uint8Array, seed: number): Uint8Array {
  const out = new Uint8Array(bytes.length);
  let a = (seed ^ 0x5645494e) >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const keyByte = ((t ^ (t >>> 14)) >>> 0) & 0xff;
    out[i] = bytes[i] ^ keyByte;
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(sub));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(b64url: string): Uint8Array {
  const clean = String(b64url || '').replace(/\s+/g, '');
  let b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSaveCode(jsonStrOrObj: string | Record<string, unknown>): string {
  const jsonStr = typeof jsonStrOrObj === 'string' ? jsonStrOrObj : JSON.stringify(jsonStrOrObj);
  if (jsonStr.length > MAX_SAVE_JSON_CHARS) {
    throw new Error('Spielstand-JSON überschreitet die maximal zulässige Größe.');
  }
  const plainBytes = new TextEncoder().encode(jsonStr);
  if (plainBytes.length > MAX_SAVE_JSON_CHARS) {
    throw new Error('Spielstand-JSON überschreitet die maximal zulässige Größe.');
  }
  const checksum = fnv1aWithSalt(plainBytes);
  const cipherBytes = xorStream(plainBytes, checksum);

  const packed = new Uint8Array(4 + cipherBytes.length);
  packed[0] = (checksum >>> 24) & 0xff;
  packed[1] = (checksum >>> 16) & 0xff;
  packed[2] = (checksum >>> 8) & 0xff;
  packed[3] = checksum & 0xff;
  packed.set(cipherBytes, 4);

  return `VEIN1:${bytesToBase64Url(packed)}`;
}

export function decodeSaveCode<T extends { player?: unknown } = Record<string, any>>(rawInput: string): DecodedSavePayload<T> {
  const raw = String(rawInput || '');
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Leerer Spielstand-Code.');
  }
  const isVeinCode = trimmed.startsWith('VEIN1:');
  const maxAllowedInput = isVeinCode ? MAX_SAVE_ENCODED_CHARS : MAX_SAVE_INPUT_CHARS;
  if (raw.length > maxAllowedInput || trimmed.length > maxAllowedInput) {
    throw new Error('Spielstand-Code überschreitet die maximal zulässige Größe.');
  }

  if (trimmed.startsWith('{')) {
    if (trimmed.length > MAX_SAVE_JSON_CHARS) {
      throw new Error('Spielstand-JSON überschreitet die maximal zulässige Größe.');
    }
    const data = JSON.parse(trimmed) as T;
    if (!isPlainObject(data) || !isPlainObject(data.player)) {
      throw new Error('Ungültiges JSON-Spielstand-Format.');
    }
    return { data, jsonStr: trimmed };
  }

  if (!trimmed.startsWith('VEIN1:')) {
    throw new Error('Unbekanntes Format. Erwartet wird ein VEIN1-Code oder eine .vein/.json-Datei.');
  }

  const payloadB64 = trimmed.slice(6);
  const packed = base64UrlToBytes(payloadB64);
  if (packed.length < 6) {
    throw new Error('Spielstand-Code ist beschädigt oder abgeschnitten.');
  }

  const expectedChecksum = (
    ((packed[0] << 24) >>> 0) |
    (packed[1] << 16) |
    (packed[2] << 8) |
    packed[3]
  ) >>> 0;

  const cipherBytes = packed.subarray(4);
  if (cipherBytes.length > MAX_SAVE_JSON_CHARS) {
    throw new Error('Dekodierter Spielstand überschreitet die maximal zulässige Größe.');
  }

  const plainBytes = xorStream(cipherBytes, expectedChecksum);
  const actualChecksum = fnv1aWithSalt(plainBytes);

  if (actualChecksum !== expectedChecksum) {
    throw new Error('Prüfsumme fehlerhaft – Code wurde verändert oder unvollständig kopiert.');
  }

  const jsonStr = new TextDecoder().decode(plainBytes);
  if (jsonStr.length > MAX_SAVE_JSON_CHARS) {
    throw new Error('Dekodierter Spielstand überschreitet die maximal zulässige Größe.');
  }
  const data = JSON.parse(jsonStr) as T;
  if (!isPlainObject(data) || !isPlainObject(data.player)) {
    throw new Error('Ungültiger Spielstand-Inhalt.');
  }
  return { data, jsonStr };
}
