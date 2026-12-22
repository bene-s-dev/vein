import { describe, it, expect } from 'vitest';
import {
  encodeSaveCode,
  decodeSaveCode,
  MAX_SAVE_INPUT_CHARS,
  MAX_SAVE_JSON_CHARS
} from './SaveCodec.js';

describe('SaveCodec – VEIN1-Kodierung & Prüfsummen-Integrität', () => {
  it('kodiert und dekodiert einen Spielstand inkl. UTF-8-Umlauten verlustfrei', () => {
    const sample = {
      version: 1,
      player: { name: 'Bärbel Schürfer', cash: 42500, level: 7, geologistQuestCounts: { geologist_spectrometer: 2 } },
      refinery: { furnaceTier: 3, machineTier: 2, fuelCoal: 12 }
    };
    const code = encodeSaveCode(sample);
    expect(code.startsWith('VEIN1:')).toBe(true);

    const { data } = decodeSaveCode<typeof sample>(code);
    expect(data).toEqual(sample);
  });

  it('erkennt manipulierte oder abgeschnittene VEIN1-Codes über die FNV-1a-Prüfsumme', () => {
    const code = encodeSaveCode({ player: { cash: 100 } });
    const lastChar = code[code.length - 1];
    const tampered = code.slice(0, -1) + (lastChar === 'A' ? 'B' : 'A');
    expect(() => decodeSaveCode(tampered)).toThrow(/Prüfsumme|beschädigt|Unexpected|JSON/i);
    expect(() => decodeSaveCode('VEIN1:abc')).toThrow(/beschädigt/i);
  });

  it('akzeptiert unkodiertes Legacy-JSON und lehnt ungültige Eingaben ab', () => {
    const legacy = JSON.stringify({ player: { cash: 500 } });
    expect(decodeSaveCode(legacy).data.player).toEqual({ cash: 500 });
    expect(() => decodeSaveCode('')).toThrow(/Leer/i);
    expect(() => decodeSaveCode('INVALID:123')).toThrow(/Unbekanntes Format/i);
    expect(() => decodeSaveCode('{}')).toThrow(/Ungültiges JSON/i);
  });

  it('lehnt übergroße Eingaben und ungültige Root-/Player-Strukturen ab', () => {
    const oversized = 'A'.repeat(2 * 1024 * 1024 + 1);
    expect(() => decodeSaveCode(oversized)).toThrow(/groß|Größe/i);

    const oversizedLegacy = `{"player":{"name":"${'x'.repeat(2 * 1024 * 1024)}"}}`;
    expect(() => decodeSaveCode(oversizedLegacy)).toThrow(/groß|Größe/i);

    // Arrays / Primitives als Root oder player im Legacy-JSON und VEIN1-Format
    expect(() => decodeSaveCode('[]')).toThrow(/Unbekanntes Format/i);
    expect(() => decodeSaveCode('{"player":[]}')).toThrow(/Ungültiges JSON/i);
    expect(() => decodeSaveCode('{"player":"bad"}')).toThrow(/Ungültiges JSON/i);
    expect(() => decodeSaveCode('{"player":null}')).toThrow(/Ungültiges JSON/i);

    const arrayRootCode = encodeSaveCode(JSON.stringify([1, 2, 3]));
    expect(() => decodeSaveCode(arrayRootCode)).toThrow(/Ungültiger Spielstand/i);

    const primitiveRootCode = encodeSaveCode(JSON.stringify('hello'));
    expect(() => decodeSaveCode(primitiveRootCode)).toThrow(/Ungültiger Spielstand/i);

    const arrayPlayerCode = encodeSaveCode({ player: [] });
    expect(() => decodeSaveCode(arrayPlayerCode)).toThrow(/Ungültiger Spielstand/i);

    const primitivePlayerCode = encodeSaveCode({ player: 42 });
    expect(() => decodeSaveCode(primitivePlayerCode)).toThrow(/Ungültiger Spielstand/i);
  });

  it('importiert VEIN1-Codes größer als 2 MB, wenn das dekodierte JSON innerhalb des Limits liegt', () => {
    const filler = 'x'.repeat(1_600_000);
    const json = JSON.stringify({ version: 2, player: { cash: 1, name: 'Big' }, blob: filler });
    expect(json.length).toBeLessThanOrEqual(MAX_SAVE_JSON_CHARS);
    expect(json.length).toBeGreaterThan(1_500_000);

    const code = encodeSaveCode(json);
    expect(code.length).toBeGreaterThan(MAX_SAVE_INPUT_CHARS);
    const decoded = decodeSaveCode<{ player: { name: string }; blob: string }>(code);
    expect(decoded.data.player.name).toBe('Big');
    expect(decoded.data.blob).toBe(filler);

    // Beim Kodieren wird JSON jenseits des gemeinsamen Limits weiterhin konsequent abgelehnt.
    expect(() => encodeSaveCode({ player: { name: 'x'.repeat(MAX_SAVE_JSON_CHARS + 10) } })).toThrow(/groß|Größe/i);
  });
});
