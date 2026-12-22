import { describe, it, expect } from 'vitest';
import { escapeHtml, sanitizePlayerName, sanitizeCallsign, escapeSqlLike, toSafeNumber, toSafeInt } from './escape.js';

describe('escape & sanitisation helpers', () => {
  it('escapes all five HTML and attribute characters', () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'> & more`)).toBe(
      '&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp; more'
    );
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(42)).toBe('42');
  });

  it('sanitizes player names and strips control chars, zero-width chars, and HTML delimiters', () => {
    expect(sanitizePlayerName('  <script>alert(1)</script>  ')).toBe('scriptalert(1)/script'.slice(0, 20));
    expect(sanitizePlayerName('Bene\u200B  \u0007  Miner')).toBe('Bene Miner');
    expect(sanitizePlayerName('   ')).toBe('Fahrer');
    expect(sanitizePlayerName(123)).toBe('Fahrer');
    expect(sanitizePlayerName('A'.repeat(40))).toHaveLength(20);
  });

  it('sanitizes vehicle callsigns to safe uppercase ASCII tokens', () => {
    expect(sanitizeCallsign('vein-09"<script>')).toBe('VEIN-09SCRIPT');
    expect(sanitizeCallsign('!!!')).toBe('VEIN-01');
  });

  it('escapes SQL LIKE wildcards so %% cannot match arbitrary rows', () => {
    expect(escapeSqlLike('%%_\\test')).toBe('\\%\\%\\_\\\\test');
  });

  it('wandelt unvertrauenswürdige numerische Metadaten sicher um', () => {
    expect(toSafeNumber('12.5', 0)).toBe(12.5);
    expect(toSafeNumber('<img src=x onerror=alert(1)>', 7)).toBe(7);
    expect(toSafeNumber(null, 3)).toBe(3);
    expect(toSafeNumber(Infinity, 5)).toBe(5);
    expect(toSafeNumber(-10, 0, 0, 100)).toBe(0);
    expect(toSafeNumber(250, 0, 0, 100)).toBe(100);
    expect(toSafeInt('42.9', 1, 1)).toBe(42);
    expect(toSafeInt('<img src=x>', 1, 1)).toBe(1);
    expect(toSafeInt(Number.NaN, 0, 0)).toBe(0);
  });
});
