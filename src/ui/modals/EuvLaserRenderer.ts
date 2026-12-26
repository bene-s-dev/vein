/**
 * EuvLaserRenderer.ts
 * Echtzeit-Canvas-Renderer für die skeuomorphe Mars-Fabrik (EUV-Lithografie / 13,5 nm Laser-Plasma-Kammer).
 * Zeichnet Kollektor-Spiegeloptik, fokussierten CO2/EUV-Laserstrahl, Plasma-Pinch-Target
 * und Beugungsringe – performance-schonend und mit automatischem Stopp bei geschlossenem Modal.
 */

export interface EuvLaserHost {
  isMarsFactoryModalOpen?: boolean;
  marsFactory?: { queue?: Array<{ type?: string }> };
  _euvLaserRaf?: number | null;
  _euvLaserTime?: number;
}

interface PlasmaSpark {
  angle: number;
  dist: number;
  speed: number;
  life: number;
  maxLife: number;
}

export function stopEuvLaserRenderer(host: EuvLaserHost): void {
  if (host._euvLaserRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(host._euvLaserRaf);
  }
  host._euvLaserRaf = null;
}

export function startEuvLaserRenderer(host: EuvLaserHost, canvas: HTMLCanvasElement | null): void {
  stopEuvLaserRenderer(host);
  if (!canvas || typeof requestAnimationFrame !== 'function') return;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;

  const W = canvas.width || 220;
  const H = canvas.height || 104;
  const cx = W * 0.56;
  const cy = H * 0.52;

  const sparks: PlasmaSpark[] = Array.from({ length: 14 }, (_, i) => ({
    angle: (Math.PI * 2 * i) / 14,
    dist: 4 + (i % 5) * 6,
    speed: 24 + (i % 4) * 14,
    life: (i * 0.09) % 1,
    maxLife: 0.45 + (i % 3) * 0.22
  }));

  let lastTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  host._euvLaserTime = host._euvLaserTime || 0;

  const drawFrame = (now: number) => {
    if (!host.isMarsFactoryModalOpen || !canvas.isConnected) {
      host._euvLaserRaf = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    host._euvLaserTime = (host._euvLaserTime || 0) + dt;
    const t = host._euvLaserTime;

    const activeJobs = host.marsFactory?.queue?.length || 0;
    const isWorking = activeJobs > 0;
    const intensity = isWorking ? 1.0 : 0.42;

    // 1. Vakuum-Kammer Hintergrund (kühles Reinraum-Tiefblau/Anthrazit)
    const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, W * 0.65);
    bgGrad.addColorStop(0, isWorking ? 'rgba(56, 189, 248, 0.22)' : 'rgba(56, 189, 248, 0.09)');
    bgGrad.addColorStop(0.45, isWorking ? 'rgba(139, 92, 246, 0.12)' : 'rgba(30, 41, 59, 0.22)');
    bgGrad.addColorStop(1, '#060a12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Feines Präzisions-Fadenkreuz & Mikrometer-Raster
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(W, cy);
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, H);
    ctx.stroke();

    // 3. Mo/Si-Bragg-Kollektorspiegel links (EUV-typische parabolische Spiegeloptik)
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx - 26, cy, 38, Math.PI * 0.68, Math.PI * 1.32);
    ctx.stroke();
    ctx.strokeStyle = isWorking ? 'rgba(56, 189, 248, 0.65)' : 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx - 26, cy, 34, Math.PI * 0.72, Math.PI * 1.28);
    ctx.stroke();

    // Fokus-Optik-Linse rechts (Wafer-/Schmelz-Auslass)
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 32, cy, 24, -Math.PI * 0.28, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();

    // 4. Primär-Laserstrahl (von linker Emitter-Düse ins Plasma-Target + reflektierter EUV-Kegel nach rechts)
    const pulse = 0.85 + 0.15 * Math.sin(t * (isWorking ? 26 : 5)) + (isWorking ? 0.08 * Math.sin(t * 63) : 0);
    const beamAlpha = intensity * pulse;

    // Äußerer EUV-Halo (Violett/Cyan)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    ctx.strokeStyle = `rgba(168, 85, 247, ${(0.38 * beamAlpha).toFixed(3)})`;
    ctx.lineWidth = isWorking ? 7 : 3.5;
    ctx.beginPath();
    ctx.moveTo(6, cy);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Innerer Laser-Kern (Cyan-Weiß)
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.85 * beamAlpha).toFixed(3)})`;
    ctx.lineWidth = isWorking ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(6, cy);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.95 * beamAlpha).toFixed(3)})`;
    ctx.lineWidth = isWorking ? 1.1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(6, cy);
    ctx.lineTo(cx, cy);
    ctx.stroke();

    // Gebündelter 13.5nm EUV-Sekundärkegel zur rechten Optik
    const coneGrad = ctx.createLinearGradient(cx, cy, W - 8, cy);
    coneGrad.addColorStop(0, `rgba(192, 132, 252, ${(0.45 * beamAlpha).toFixed(3)})`);
    coneGrad.addColorStop(0.6, `rgba(56, 189, 248, ${(0.22 * beamAlpha).toFixed(3)})`);
    coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 2);
    ctx.lineTo(W - 8, cy - (isWorking ? 16 : 9));
    ctx.lineTo(W - 8, cy + (isWorking ? 16 : 9));
    ctx.lineTo(cx, cy + 2);
    ctx.closePath();
    ctx.fill();

    // 5. Tröpfchen-Zuführung von oben (Zinn/Erz-Mikrotropfen fällt in den Fokus)
    const dropY = ((t * (isWorking ? 130 : 42)) % cy);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
    ctx.beginPath();
    ctx.arc(cx, dropY, isWorking ? 1.6 : 1.2, 0, Math.PI * 2);
    ctx.fill();

    // 6. Plasma-Pinch-Kern im Brennpunkt (13.5 nm EUV-Quelle)
    const coreR = (isWorking ? 14 : 7) * pulse;
    const pinchGrad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, coreR * 2.1);
    pinchGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    pinchGrad.addColorStop(0.28, `rgba(186, 230, 253, ${(0.9 * beamAlpha).toFixed(3)})`);
    pinchGrad.addColorStop(0.58, `rgba(168, 85, 247, ${(0.55 * beamAlpha).toFixed(3)})`);
    pinchGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = pinchGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Expandierende EUV-Beugungsringe
    for (let r = 0; r < 2; r++) {
      const phase = ((t * (isWorking ? 1.6 : 0.55) + r * 0.5) % 1);
      const ringR = 5 + phase * (isWorking ? 34 : 20);
      const ringA = (1 - phase) * (isWorking ? 0.42 : 0.16);
      ctx.strokeStyle = r === 0
        ? `rgba(56, 189, 248, ${ringA.toFixed(3)})`
        : `rgba(192, 132, 252, ${ringA.toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 7. Mikro-Plasmafunken bei aktiver Veredelung
    if (isWorking) {
      for (const sp of sparks) {
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sp.life = 0;
          sp.angle = Math.random() * Math.PI * 2;
          sp.dist = 3;
          sp.speed = 28 + Math.random() * 44;
        }
        sp.dist += sp.speed * dt;
        const a = Math.max(0, 1 - sp.life / sp.maxLife);
        const sx = cx + Math.cos(sp.angle) * sp.dist;
        const sy = cy + Math.sin(sp.angle) * sp.dist;
        ctx.fillStyle = a > 0.5
          ? `rgba(224, 242, 254, ${(a * 0.9).toFixed(3)})`
          : `rgba(192, 132, 252, ${(a * 0.85).toFixed(3)})`;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
    }

    ctx.restore();

    // 8. Dezente Laser-Emitter-Düse links + HUD-Wellenlängen-Overlay
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, cy - 6, 9, 12);
    ctx.fillStyle = isWorking ? '#38bdf8' : '#64748b';
    ctx.fillRect(7, cy - 2, 3, 4);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillText('PLASMA-LASER', 7, 13);
    ctx.fillStyle = isWorking ? '#38bdf8' : '#34d399';
    ctx.fillText(isWorking ? `FOKUS AKTIV · ${activeJobs}×` : 'OPTIK BEREIT', 7, H - 7);

    host._euvLaserRaf = requestAnimationFrame(drawFrame);
  };

  host._euvLaserRaf = requestAnimationFrame(drawFrame);
}
