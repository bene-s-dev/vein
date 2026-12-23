import { Capacitor, registerPlugin } from '@capacitor/core';

export interface SaveExportResult {
  saved: boolean;
  cancelled?: boolean;
  filename: string;
  location?: string;
}

export interface SaveImportResult {
  cancelled?: boolean;
  filename?: string;
  content: string;
}

interface SaveFilePluginInterface {
  saveToDownloads(options: { filename: string; content: string }): Promise<SaveExportResult>;
  pickSaveFile(): Promise<SaveImportResult>;
}

const SaveFilePlugin = registerPlugin<SaveFilePluginInterface>('SaveFile');

function isNativePlatform(): boolean {
  try {
    return typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Speichert eine verschlüsselte .vein-Spielstand-Datei:
 * - Auf Android (Capacitor): nativ direkt in den öffentlichen Downloads-Ordner (MediaStore).
 * - Im Webbrowser: klassischer Blob-Download.
 */
export async function exportSaveFile(filename: string, content: string): Promise<SaveExportResult> {
  if (isNativePlatform()) {
    return SaveFilePlugin.saveToDownloads({ filename, content });
  }

  const blob = new Blob([content], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body?.appendChild?.(a);
  a.click();
  a.remove?.();
  setTimeout(() => {
    try { URL.revokeObjectURL(url); } catch { /* noop */ }
  }, 1000);

  return { saved: true, filename, location: `Downloads/${filename}` };
}

/**
 * Öffnet den Dateiauswahl-Dialog zum Laden einer .vein-Spielstand-Datei:
 * - Auf Android (Capacitor): nativer ACTION_OPEN_DOCUMENT Picker (zeigt alle .vein-Dateien in Downloads).
 * - Im Webbrowser: <input type="file"> mit FileReader.
 */
export async function importSaveFile(): Promise<SaveImportResult> {
  if (isNativePlatform()) {
    return SaveFilePlugin.pickSaveFile();
  }

  return new Promise<SaveImportResult>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vein,.json,.txt,*/*';
    input.style.display = 'none';

    let settled = false;
    const finish = (res: SaveImportResult) => {
      if (settled) return;
      settled = true;
      input.remove?.();
      resolve(res);
    };

    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        finish({ cancelled: true, content: '' });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        finish({ cancelled: false, filename: file.name, content: text });
      };
      reader.onerror = () => {
        if (settled) return;
        settled = true;
        input.remove?.();
        reject(new Error('Datei konnte nicht gelesen werden.'));
      };
      reader.readAsText(file);
    };

    input.oncancel = () => finish({ cancelled: true, content: '' });
    document.body?.appendChild?.(input);
    input.click();
  });
}
