/**
 * BurnerFireRenderer.ts
 * Echtzeit-Feuer-Canvas (aufwärts züngelnde Turbulenz + Blackbody-Farbrampe)
 * und SVG-Funken-Simulation für das Brennkammer-Schauglas.
 */

export interface SparkParticle {
  el: SVGLineElement | null;
  isBg: boolean;
  wait: number;
  age: number;
  maxLife: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
}

export interface BurnerFireHost {
  isRefineryModalOpen?: boolean;
  _burnerSparksRaf?: number | null;
  _burnerVisualPressure?: number | null;
  _burnerVisualBar?: number | null;
  _burnerSparksState?: SparkParticle[] | null;
  _burnerFireNoise?: Float32Array;
  _burnerFireLUT?: Uint8Array;
  _burnerFireTime?: number;
  _burnerGust?: number;
  _burnerGustTarget?: number;
  _burnerNextGustIn?: number;
}

export function createFireNoiseGrid(size = 64): Float32Array {
  const grid = new Float32Array(size * size);
  let seed = 0x5f3759df;
  for (let i = 0; i < grid.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    grid[i] = seed / 4294967296;
  }
  return grid;
}

export function createFireColorLUT(): Uint8Array {
  const stops: ReadonlyArray<[number, number, number, number]> = [
    [0.00, 7, 7, 9],
    [0.12, 26, 6, 5],
    [0.25, 128, 20, 8],
    [0.44, 218, 56, 10],
    [0.64, 250, 120, 20],
    [0.82, 253, 210, 48],
    [1.00, 255, 251, 232]
  ];
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let s0 = stops[0];
    let s1 = stops[stops.length - 1];
    for (let k = 0; k < stops.length - 1; k++) {
      if (t >= stops[k][0] && t <= stops[k + 1][0]) {
        s0 = stops[k];
        s1 = stops[k + 1];
        break;
      }
    }
    const f = s1[0] > s0[0] ? (t - s0[0]) / (s1[0] - s0[0]) : 0;
    lut[i * 3] = Math.round(s0[1] + (s1[1] - s0[1]) * f);
    lut[i * 3 + 1] = Math.round(s0[2] + (s1[2] - s0[2]) * f);
    lut[i * 3 + 2] = Math.round(s0[3] + (s1[3] - s0[3]) * f);
  }
  return lut;
}

export function sampleFireNoise(noiseGrid: Float32Array, u: number, v: number): number {
  const fu = Math.floor(u);
  const fv = Math.floor(v);
  const x0 = fu & 63;
  const y0 = fv & 63;
  const x1 = (x0 + 1) & 63;
  const y1 = (y0 + 1) & 63;
  let tx = u - fu;
  let ty = v - fv;
  tx = tx * tx * (3 - 2 * tx);
  ty = ty * ty * (3 - 2 * ty);
  const r0 = y0 << 6;
  const r1 = y1 << 6;
  const a = noiseGrid[r0 + x0];
  const b = noiseGrid[r0 + x1];
  const c = noiseGrid[r1 + x0];
  const d = noiseGrid[r1 + x1];
  return (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
}

export function getBurnerFireTop(visP: number): number {
  const clamped = Math.max(0, visP);
  const ignite = Math.min(1, clamped / 0.14);
  const fhFrac = ignite * (0.36 + clamped * 0.46);
  return Math.max(20, Math.min(54, 64 - fhFrac * 48));
}

export function startBurnerFireLoop(
  host: BurnerFireHost,
  container: ParentNode | null | undefined,
  drawImmediate = false
): void {
  if (host._burnerSparksRaf) {
    cancelAnimationFrame(host._burnerSparksRaf);
    host._burnerSparksRaf = null;
  }
  const layer = container?.querySelector<SVGGElement>('#skf-sparks-layer') ?? null;
  const fireCanvas = container?.querySelector<HTMLCanvasElement>('#skf-fire-canvas') ?? null;
  if (!layer && !fireCanvas) return;

  const targetPressure = layer ? Math.max(0, Math.min(1, parseFloat(layer.getAttribute('data-pressure') || '0') || 0)) : 0;
  const targetBar = layer ? Math.max(0, parseFloat(layer.getAttribute('data-bar') || '0') || 0) : 0;

  if (typeof host._burnerVisualPressure !== 'number') {
    host._burnerVisualPressure = targetPressure;
    host._burnerVisualBar = targetBar;
  }

  if (targetPressure <= 0.005 && host._burnerVisualPressure <= 0.005) {
    host._burnerVisualPressure = 0;
    host._burnerVisualBar = 0;
    host._burnerSparksState = [];
    if (fireCanvas) {
      const ctx = fireCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#070709';
        ctx.fillRect(0, 0, fireCanvas.width, fireCanvas.height);
      }
    }
    return;
  }

  if (!host._burnerFireNoise) host._burnerFireNoise = createFireNoiseGrid(64);
  if (!host._burnerFireLUT) host._burnerFireLUT = createFireColorLUT();

  const noiseGrid = host._burnerFireNoise;
  const fireLUT = host._burnerFireLUT;
  const sampleNoise = (u: number, v: number) => sampleFireNoise(noiseGrid, u, v);

  const fireCtx = fireCanvas ? fireCanvas.getContext('2d', { alpha: false }) : null;
  const fw = fireCanvas ? fireCanvas.width : 0;
  const fh = fireCanvas ? fireCanvas.height : 0;
  const fireImg = fireCtx ? fireCtx.createImageData(fw, fh) : null;
  const fireData = fireImg ? fireImg.data : null;
  if (fireData) {
    for (let i = 3; i < fireData.length; i += 4) fireData[i] = 255;
  }

  const svgNs = 'http://www.w3.org/2000/svg';
  const maxPool = 30;

  const resetParticle = (p: SparkParticle, initial = false) => {
    const visP = Math.max(0, host._burnerVisualPressure || 0);
    const visBar = Math.max(0, host._burnerVisualBar || 0);
    const currentFireTop = getBurnerFireTop(visP);
    p.wait = initial
      ? Math.random() * 0.65
      : (0.04 + Math.random() * Math.max(0.12, 0.55 - visP * 0.32));
    p.age = 0;
    p.maxLife = p.isBg
      ? (0.34 + Math.random() * 0.42)
      : (0.28 + Math.random() * 0.44);
    p.x = 12 + Math.random() * 56;
    p.y = currentFireTop + 2 - Math.random() * 7;
    const spread = p.isBg ? 0.72 : 1.0;
    p.vx = (Math.random() - 0.5) * (54 + visBar * 7) * spread;
    p.vy = -(34 + Math.random() * (42 + visBar * 6)) * (p.isBg ? 0.8 : 1.0);
    p.size = p.isBg
      ? (0.35 + Math.random() * 0.25)
      : (0.48 + Math.random() * 0.32);
    if (p.el) p.el.setAttribute('opacity', '0');
  };

  const applySparkDom = (p: SparkParticle) => {
    if (!p.el) return;
    if (p.wait > 0 || p.age <= 0 || p.age >= p.maxLife) {
      p.el.setAttribute('opacity', '0');
      return;
    }
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const maxLen = p.isBg ? 1.5 : 2.3;
    const trailLen = Math.min(maxLen, Math.max(0.7, speed * 0.018));
    const tx = p.x - (p.vx / speed) * trailLen;
    const ty = p.y - (p.vy / speed) * trailLen;

    const t = p.age / p.maxLife;
    const baseAlpha = t < 0.1 ? (t / 0.1) : (t > 0.86 ? Math.max(0, (1 - t) / 0.14) * 0.25 : Math.pow(1 - t, 1.5));
    const finalAlpha = baseAlpha * (p.isBg ? 0.55 : 0.94);
    const strokeColor = t < 0.14 ? '#ffb84d' : t < 0.52 ? '#ff7a18' : t < 0.8 ? '#ea4c0e' : '#9e1b0a';
    const strokeW = Math.max(0.3, (1 - t * 0.6) * p.size);

    p.el.setAttribute('x1', p.x.toFixed(1));
    p.el.setAttribute('y1', p.y.toFixed(1));
    p.el.setAttribute('x2', tx.toFixed(1));
    p.el.setAttribute('y2', ty.toFixed(1));
    p.el.setAttribute('stroke-width', strokeW.toFixed(2));
    p.el.setAttribute('stroke', strokeColor);
    p.el.setAttribute('opacity', finalAlpha.toFixed(2));
  };

  let particles: SparkParticle[] = Array.isArray(host._burnerSparksState) && host._burnerSparksState.length === maxPool
    ? host._burnerSparksState
    : [];

  if (layer) {
    if (particles.length === 0) {
      for (let i = 0; i < maxPool; i++) {
        const isBg = i < Math.floor(maxPool * 0.4);
        const el = document.createElementNS(svgNs, 'line');
        el.setAttribute('stroke-linecap', 'round');
        el.setAttribute('opacity', '0');
        layer.appendChild(el);
        const p: SparkParticle = { el, isBg, wait: 0, age: 0, maxLife: 0.45, x: 40, y: 42, vx: 0, vy: -45, size: 0.6 };
        resetParticle(p, true);
        particles.push(p);
      }
      host._burnerSparksState = particles;
    } else {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const el = document.createElementNS(svgNs, 'line');
        el.setAttribute('stroke-linecap', 'round');
        layer.appendChild(el);
        p.el = el;
        applySparkDom(p);
      }
    }
  }

  if (typeof host._burnerFireTime !== 'number') host._burnerFireTime = Math.random() * 50;
  if (typeof host._burnerGust !== 'number') host._burnerGust = 0;
  if (typeof host._burnerGustTarget !== 'number') host._burnerGustTarget = 0;
  if (typeof host._burnerNextGustIn !== 'number') host._burnerNextGustIn = 0.1;

  let lastTs = performance.now();
  const halfW = fw * 0.5;
  const halfH = fh * 0.5;
  const radSq = (halfW + 1.5) * (halfW + 1.5);

  const drawFireFrame = (visP: number, fireT: number, gust: number) => {
    if (!fireCtx || !fireImg || !fireData) return;
    if (visP <= 0.005) {
      fireCtx.fillStyle = '#070709';
      fireCtx.fillRect(0, 0, fw, fh);
      return;
    }

    const ignite = Math.min(1, visP / 0.14);
    const flameHeight = Math.max(0.06, ignite * (0.36 + visP * 0.46));
    const heatBoost = ignite * (0.78 + visP * 0.28);
    const scrollSpeed = 2.9 + visP * 2.5;
    const baseFloorMult = ignite * (0.48 + visP * 0.22);

    const scrollY = fireT * scrollSpeed;
    const flicker = 0.94 + sampleNoise(fireT * 8.5, 2.7) * 0.16;
    const windLean = gust * 0.09;

    for (let py = 0; py < fh; py++) {
      const dy = py - halfH;
      const dy2 = dy * dy;
      const ny = (fh - 1 - py) / (fh - 1);
      const baseHeat = (1.06 - ny / flameHeight) * heatBoost;
      const baseFloor = Math.max(0, 1 - ny * 4.4) * baseFloorMult;
      const rowOff = py * fw;

      for (let px = 0; px < fw; px++) {
        const dx = px - halfW;
        const idx = (rowOff + px) << 2;
        if (dx * dx + dy2 > radSq) {
          fireData[idx] = 7;
          fireData[idx + 1] = 7;
          fireData[idx + 2] = 9;
          continue;
        }

        const nx = px / (fw - 1);
        const warpX = (sampleNoise(nx * 3.1 + 1.4, ny * 2.0 - scrollY * 0.85) - 0.5) * (0.14 + ny * 0.26);
        const warpY = (sampleNoise(nx * 5.2 + 7.1, ny * 2.8 - scrollY * 1.15) - 0.5) * 0.16;
        const wx = nx + warpX - windLean * ny;
        const wy = ny + warpY;

        const n1 = sampleNoise(wx * 4.8, wy * 1.85 - scrollY * 0.95);
        const n2 = sampleNoise(wx * 9.6 + 3.7, wy * 3.9 - scrollY * 1.65);
        const n3 = sampleNoise(wx * 17.5 - 2.3, wy * 7.6 - scrollY * 2.35);
        const turb = n1 * 0.52 + n2 * 0.32 + n3 * 0.16;

        let temp = baseHeat + (turb - 0.45) * (0.78 + ny * 0.62) * flicker;
        if (temp < baseFloor) temp = baseFloor;

        const lutIdx = (temp <= 0 ? 0 : temp >= 1 ? 255 : (temp * 255) | 0) * 3;
        fireData[idx] = fireLUT[lutIdx];
        fireData[idx + 1] = fireLUT[lutIdx + 1];
        fireData[idx + 2] = fireLUT[lutIdx + 2];
      }
    }
    fireCtx.putImageData(fireImg, 0, 0);
  };

  if (drawImmediate) {
    drawFireFrame(host._burnerVisualPressure, host._burnerFireTime, host._burnerGust);
  }

  const tick = (now: number) => {
    if (!host.isRefineryModalOpen || (layer && !layer.isConnected) || (fireCanvas && !fireCanvas.isConnected)) {
      host._burnerSparksRaf = null;
      return;
    }
    // Auf ~30 FPS drosseln (reicht für knackiges Feuerflackern, halbiert/viertelt GPU-Last auf 60/120Hz)
    if (now - lastTs < 32) {
      host._burnerSparksRaf = requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    host._burnerFireTime = (host._burnerFireTime ?? 0) + dt;

    const ease = 1 - Math.exp(-dt * 4.2);
    const curP = host._burnerVisualPressure ?? 0;
    const pDiff = targetPressure - curP;
    host._burnerVisualPressure = Math.abs(pDiff) < 0.002 ? targetPressure : curP + pDiff * ease;

    const curB = host._burnerVisualBar ?? 0;
    const bDiff = targetBar - curB;
    host._burnerVisualBar = Math.abs(bDiff) < 0.02 ? targetBar : curB + bDiff * ease;

    const visP = host._burnerVisualPressure;
    const visBar = host._burnerVisualBar;

    host._burnerNextGustIn = (host._burnerNextGustIn ?? 0.1) - dt;
    if (host._burnerNextGustIn <= 0) {
      host._burnerGustTarget = (Math.random() - 0.5) * 2.0;
      host._burnerNextGustIn = 0.1 + Math.random() * 0.28;
    }
    host._burnerGust = (host._burnerGust ?? 0) + ((host._burnerGustTarget ?? 0) - (host._burnerGust ?? 0)) * Math.min(1, dt * 10);
    const gust = host._burnerGust;

    drawFireFrame(visP, host._burnerFireTime, gust);

    const vxDamp = Math.pow(0.28, dt);
    const vyDamp = Math.pow(0.78, dt);
    const activeLimit = visP <= 0.05 ? 0 : Math.min(maxPool, Math.round(14 + visP * 16));
    let anySparkAlive = false;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const allowed = i < activeLimit;
      if (p.wait > 0) {
        if (!allowed) continue;
        p.wait -= dt;
        continue;
      }
      p.age += dt;
      if (p.age >= p.maxLife || p.y < 8 || p.x < 6 || p.x > 74) {
        if (allowed) {
          resetParticle(p, false);
        } else {
          p.wait = 0.25;
          p.age = 0;
          if (p.el) p.el.setAttribute('opacity', '0');
        }
        continue;
      }

      anySparkAlive = true;
      const kickScale = p.isBg ? 0.65 : 1.0;
      p.vx = (p.vx + gust * dt * 115 * kickScale + (Math.random() - 0.5) * 340 * dt * kickScale) * vxDamp;
      p.vy = (p.vy - (68 + visBar * 7) * dt * (p.isBg ? 0.8 : 1.0)) * vyDamp;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      applySparkDom(p);
    }

    if (targetPressure <= 0.005 && visP <= 0.005 && !anySparkAlive) {
      host._burnerSparksRaf = null;
      return;
    }

    host._burnerSparksRaf = requestAnimationFrame(tick);
  };

  host._burnerSparksRaf = requestAnimationFrame(tick);
}
