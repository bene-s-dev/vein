import { describe, it, expect } from 'vitest';
import { escapeHtml, sanitizePlayerName, sanitizeCallsign, escapeSqlLike } from './escape.js';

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
});
