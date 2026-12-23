import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockSaveToDownloads = vi.fn();
const mockPickSaveFile = vi.fn();
const mockIsNativePlatform = vi.fn();

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockIsNativePlatform()
  },
  registerPlugin: () => ({
    saveToDownloads: (...args: any[]) => mockSaveToDownloads(...args),
    pickSaveFile: (...args: any[]) => mockPickSaveFile(...args)
  })
}));

import { exportSaveFile, importSaveFile } from './saveFileTransfer.js';

describe('saveFileTransfer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('nutzt auf Android (native) das SaveFile-Plugin für Export in Downloads und Import per Dateipicker', async () => {
    mockIsNativePlatform.mockReturnValue(true);
    mockSaveToDownloads.mockResolvedValue({
      saved: true,
      filename: 'vein-save-slot1.vein',
      location: 'Downloads/vein-save-slot1.vein'
    });
    mockPickSaveFile.mockResolvedValue({
      cancelled: false,
      filename: 'vein-save-slot1.vein',
      content: 'VEIN1:testpayload'
    });

    const exp = await exportSaveFile('vein-save-slot1.vein', 'VEIN1:testpayload');
    expect(mockSaveToDownloads).toHaveBeenCalledWith({
      filename: 'vein-save-slot1.vein',
      content: 'VEIN1:testpayload'
    });
    expect(exp.saved).toBe(true);
    expect(exp.location).toBe('Downloads/vein-save-slot1.vein');

    const imp = await importSaveFile();
    expect(mockPickSaveFile).toHaveBeenCalledTimes(1);
    expect(imp.cancelled).toBe(false);
    expect(imp.content).toBe('VEIN1:testpayload');
  });

  it('nutzt im Webbrowser den Blob-Download-Fallback für Export', async () => {
    mockIsNativePlatform.mockReturnValue(false);
    const click = vi.fn();
    const remove = vi.fn();
    const anchor: any = { href: '', download: '', style: {}, click, remove };
    const appendChild = vi.fn();
    const origDoc = (globalThis as any).document;
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;

    (globalThis as any).document = {
      createElement: vi.fn(() => anchor),
      body: { appendChild }
    };
    URL.createObjectURL = vi.fn(() => 'blob:mock-vein');
    URL.revokeObjectURL = vi.fn();

    try {
      const exp = await exportSaveFile('vein-save-slot2.vein', 'VEIN1:web');
      expect(exp.saved).toBe(true);
      expect(anchor.download).toBe('vein-save-slot2.vein');
      expect(appendChild).toHaveBeenCalledWith(anchor);
      expect(click).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledTimes(1);
    } finally {
      (globalThis as any).document = origDoc;
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });
});
