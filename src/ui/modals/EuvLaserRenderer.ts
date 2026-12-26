/**
 * EuvLaserRenderer.ts
 * Echtzeit-Canvas-Renderer für das eckige Schauglas der Mars-Fabrik.
 * Zeichnet unscharfe blaue Schweißblitze, Lichtbögen und Funken hinter
 * getöntem Schutzglas – performance-schonend und mit automatischem Stopp bei geschlossenem Modal.
 */

export interface EuvLaserHost {
  isMarsFactoryModalOpen?: boolean;
  marsFactory?: { queue?: Array<{ type?: string }> };
  _euvLaserRaf?: number | null;
  _euvLaserTime?: number;
}

interface WeldSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: 'cyan' | 'white' | 'blue';
}

interface ArcBolt {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
  thickness: number;
  flashX: number;
  flashY: number;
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
  const H = canvas.height || 112;

  const sparks: WeldSpark[] = Array.from({ length: 24 }, () => ({
    x: W * 0.5,
    y: H * 0.5,
    vx: 0,
    vy: 0,
    life: 1,
    maxLife: 0.5,
    size: 2,
    hue: 'cyan'
  }));

  const bolts: ArcBolt[] = [];
  let nextBoltCooldown = 0.08;
  let ambientFlash = 0;

  const spawnSparkBurst = (ox: number, oy: number, count: number, power: number) => {
    let spawned = 0;
    for (const s of sparks) {
      if (s.life < s.maxLife) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = (28 + Math.random() * 82) * power;
      s.x = ox + (Math.random() - 0.5) * 10;
      s.y = oy + (Math.random() - 0.5) * 8;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed - 18 * power;
      s.life = 0;
      s.maxLife = 0.25 + Math.random() * 0.55;
      s.size = 1.6 + Math.random() * 3.0;
      const r = Math.random();
      s.hue = r < 0.35 ? 'white' : (r < 0.8 ? 'cyan' : 'blue');
      spawned++;
      if (spawned >= count) break;
    }
  };

  const spawnArcBolt = (isWorking: boolean) => {
    const startX = W * (0.2 + Math.random() * 0.22);
    const startY = H * (0.28 + Math.random() * 0.44);
    const endX = W * (0.58 + Math.random() * 0.24);
    const endY = H * (0.28 + Math.random() * 0.44);
    const segments = 6 + Math.floor(Math.random() * 4);
    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= segments; i++) {
      const f = i / segments;
      const jitter = (i === 0 || i === segments) ? 0 : (10 + Math.random() * 14) * (isWorking ? 1.15 : 0.7);
      points.push({
        x: startX + (endX - startX) * f + (Math.random() - 0.5) * jitter * 0.5,
        y: startY + (endY - startY) * f + (Math.random() - 0.5) * jitter
      });
    }
    const mid = points[Math.floor(points.length / 2)];
    bolts.push({
      points,
      life: 0,
      maxLife: isWorking ? (0.09 + Math.random() * 0.14) : (0.07 + Math.random() * 0.09),
      thickness: isWorking ? (1.6 + Math.random() * 1.6) : (1.0 + Math.random() * 0.8),
      flashX: mid.x,
      flashY: mid.y
    });
    ambientFlash = Math.min(1, ambientFlash + (isWorking ? 0.65 + Math.random() * 0.35 : 0.28 + Math.random() * 0.2));
    spawnSparkBurst(mid.x, mid.y, isWorking ? 4 + Math.floor(Math.random() * 4) : 2, isWorking ? 1.0 : 0.55);
  };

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

    // 1. Dunkle Reaktorkammer hinter dem Glas
    ctx.fillStyle = '#030712';
    ctx.fillRect(0, 0, W, H);

    // 2. Ruhiges dunkles Grundglimmen im Leerlauf + Schweiß-Lichtblitz nur im Betrieb
    ambientFlash = Math.max(0, ambientFlash - dt * (isWorking ? 4.2 : 6.0));
    const baseGlow = isWorking
      ? (0.26 + Math.sin(t * 5.2) * 0.03 + ambientFlash * 0.48)
      : (0.04 + Math.sin(t * 1.8) * 0.01);
    const chamberGrad = ctx.createRadialGradient(W * 0.5, H * 0.52, 4, W * 0.5, H * 0.52, W * 0.68);
    chamberGrad.addColorStop(0, `rgba(125, 211, 252, ${Math.min(0.85, baseGlow * 1.15).toFixed(3)})`);
    chamberGrad.addColorStop(0.38, `rgba(37, 99, 235, ${Math.min(0.65, baseGlow * 0.85).toFixed(3)})`);
    chamberGrad.addColorStop(0.78, `rgba(15, 23, 42, 0.35)`);
    chamberGrad.addColorStop(1, 'rgba(3, 7, 18, 0.92)');
    ctx.fillStyle = chamberGrad;
    ctx.fillRect(0, 0, W, H);

    // 3. Schemenhafte Elektroden-/Brenner-Silhouetten links & rechts im Hintergrund
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, H * 0.38, W * 0.16, H * 0.24);
    ctx.fillRect(W * 0.84, H * 0.38, W * 0.16, H * 0.24);

    // 4. Organische Schweißblitze & Lichtbögen nur wenn die Anlage aktiv arbeitet
    if (isWorking) {
      nextBoltCooldown -= dt;
      if (nextBoltCooldown <= 0) {
        spawnArcBolt(true);
        if (Math.random() < 0.45) {
          // Doppel-Zündung wie beim echten Lichtbogen-Schweißen
          nextBoltCooldown = 0.03 + Math.random() * 0.07;
        } else {
          nextBoltCooldown = 0.11 + Math.random() * 0.26;
        }
      }
    } else {
      nextBoltCooldown = 0.06;
    }

    // 5. Aktive Lichtbögen / Blitze mit breitem blauen Bloom zeichnen
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        bolts.splice(i, 1);
        continue;
      }
      const alpha = Math.pow(1 - b.life / b.maxLife, 0.65);

      // Heller Schweiß-Spot am Zündpunkt
      const spotGrad = ctx.createRadialGradient(b.flashX, b.flashY, 1, b.flashX, b.flashY, 44 * alpha + 12);
      spotGrad.addColorStop(0, `rgba(240, 249, 255, ${(0.95 * alpha).toFixed(3)})`);
      spotGrad.addColorStop(0.28, `rgba(56, 189, 248, ${(0.65 * alpha).toFixed(3)})`);
      spotGrad.addColorStop(0.65, `rgba(37, 99, 235, ${(0.25 * alpha).toFixed(3)})`);
      spotGrad.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = spotGrad;
      ctx.beginPath();
      ctx.arc(b.flashX, b.flashY, 44 * alpha + 12, 0, Math.PI * 2);
      ctx.fill();

      // Breiter blauer Blitz-Halo
      ctx.strokeStyle = `rgba(37, 99, 235, ${(0.55 * alpha).toFixed(3)})`;
      ctx.lineWidth = b.thickness * 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      b.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();

      // Cyan-Zwischenschein
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.85 * alpha).toFixed(3)})`;
      ctx.lineWidth = b.thickness * 2.1;
      ctx.stroke();

      // Weiß-blauer Kern
      ctx.strokeStyle = `rgba(240, 249, 255, ${(0.95 * alpha).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.9, b.thickness * 0.85);
      ctx.stroke();
    }

    // 6. Unscharfe Bokeh-Schweißfunken
    for (const s of sparks) {
      if (s.life >= s.maxLife) continue;
      s.life += dt;
      if (s.life >= s.maxLife) continue;
      s.vy += 120 * dt; // sanfte Schwerkraft
      s.vx *= 0.985;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const alpha = Math.max(0, 1 - s.life / s.maxLife);
      const r = s.size * (0.7 + alpha * 0.8);
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.4);
      if (s.hue === 'white') {
        g.addColorStop(0, `rgba(240, 249, 255, ${(0.95 * alpha).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(125, 211, 252, ${(0.5 * alpha).toFixed(3)})`);
        g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      } else if (s.hue === 'cyan') {
        g.addColorStop(0, `rgba(186, 230, 253, ${(0.9 * alpha).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(56, 189, 248, ${(0.45 * alpha).toFixed(3)})`);
        g.addColorStop(1, 'rgba(37, 99, 235, 0)');
      } else {
        g.addColorStop(0, `rgba(147, 197, 253, ${(0.85 * alpha).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(59, 130, 246, ${(0.4 * alpha).toFixed(3)})`);
        g.addColorStop(1, 'rgba(29, 78, 216, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    host._euvLaserRaf = requestAnimationFrame(drawFrame);
  };

  host._euvLaserRaf = requestAnimationFrame(drawFrame);
}
