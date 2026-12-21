import { describe, it, expect } from 'vitest';
import { encodeSaveCode, decodeSaveCode } from './SaveCodec.js';

describe('SaveCodec – VEIN1-Kodierung & Prüfsummen-Sicherheit', () => {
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

  it('akzeptiert unverschlüsseltes Legacy-JSON und lehnt ungültige Eingaben ab', () => {
    const legacy = JSON.stringify({ player: { cash: 500 } });
    expect(decodeSaveCode(legacy).data.player).toEqual({ cash: 500 });
    expect(() => decodeSaveCode('')).toThrow(/Leer/i);
    expect(() => decodeSaveCode('INVALID:123')).toThrow(/Unbekanntes Format/i);
    expect(() => decodeSaveCode('{}')).toThrow(/Ungültiges JSON/i);
  });
});
