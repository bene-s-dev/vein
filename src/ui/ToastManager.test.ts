import { describe, it, expect } from 'vitest';
import { sanitizeToastText, inferToastType, ToastManager } from './ToastManager.js';

describe('ToastManager', () => {
  it('strips system emojis and collapses extra whitespace cleanly', () => {
    expect(sanitizeToastText('💾 Slot 1   erfolgreich geladen!')).toBe('Slot 1 erfolgreich geladen!');
    expect(sanitizeToastText('🧪 Wasserprobe geborgen')).toBe('Wasserprobe geborgen');
  });

  it('infers toast severity from German notification strings', () => {
    expect(inferToastType('Spielstand erfolgreich gespeichert')).toBe('success');
    expect(inferToastType('Fehler: Ungültiger Code')).toBe('warning');
    expect(inferToastType('Neuer Sektor erreicht')).toBe('info');
  });

  it('safely no-ops when called in a non-DOM environment', () => {
    const tm = new ToastManager();
    expect(() => tm.showToast('Hallo', 'info')).not.toThrow();
    expect(tm.toasts.size).toBe(0);
  });

  it('escapes HTML/XSS payloads in toast text before setting innerHTML', () => {
    const origDocument = (globalThis as any).document;
    const origRaf = (globalThis as any).requestAnimationFrame;
    const createdElements: any[] = [];

    const makeEl = (tag: string) => {
      const children: any[] = [];
      const el: any = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        innerHTML: '',
        parentNode: null,
        classList: { add: () => {}, remove: () => {} },
        appendChild(child: any) {
          child.parentNode = el;
          children.push(child);
          return child;
        },
        removeChild(child: any) {
          const idx = children.indexOf(child);
          if (idx >= 0) children.splice(idx, 1);
          child.parentNode = null;
          return child;
        },
        children
      };
      createdElements.push(el);
      return el;
    };

    const body = makeEl('body');
    (globalThis as any).document = {
      body,
      getElementById: () => null,
      contains: () => true,
      createElement: (tag: string) => makeEl(tag)
    };
    (globalThis as any).requestAnimationFrame = (cb: () => void) => {
      cb();
      return 0;
    };

    try {
      const tm = new ToastManager();
      tm.show({ id: 'xss-test', text: '<img src=x onerror=alert(1)>', type: 'info', duration: 0 });
      const entry = tm.toasts.get('xss-test');
      expect(entry).toBeDefined();
      const html = entry!.element.innerHTML;
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).not.toContain('<img');
      tm.clearAll();
    } finally {
      (globalThis as any).document = origDocument;
      (globalThis as any).requestAnimationFrame = origRaf;
    }
  });
});
