import type Phaser from "phaser";
import { registerTileTextures } from "./tileTextures.js";
import { registerDrillerTextures } from "./drillerTextures.js";
import { registerBuildingTextures } from "./buildingTextures.js";
import { registerMarsAndEasterTextures } from "./marsAndEasterTextures.js";

export type TextureDrawFn = (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
export type CreateTextureFn = (key: string, width: number, height: number, drawFn: TextureDrawFn) => void;

export interface DrillerPaintPalette {
  main: string;
  front: string;
  light: string;
  dark: string;
  seam: string;
}

export type DrawPlayerRightFn = (
  ctx: CanvasRenderingContext2D,
  drillF?: number,
  tier?: number,
  trackF?: number,
  paintPalette?: DrillerPaintPalette | null
) => void;

export interface AssetLoaderHost {
  _drawPlayerRightHD: DrawPlayerRightFn | null;
}

interface PhaserWebGLTextureLike {
  wrapS: number;
  wrapT: number;
  flipY: boolean;
  minFilter: number;
  magFilter: number;
  format: number;
  update: (
    source: HTMLCanvasElement,
    width: number,
    height: number,
    flipY: boolean,
    wrapS: number,
    wrapT: number,
    minFilter: number,
    magFilter: number,
    format: number
  ) => void;
}

/**
 * AssetLoader.ts
 * Schlanker Orchestrator für alle prozeduralen VEIN-Texturen.
 */
export class AssetLoader {
  static _drawPlayerRightHD: DrawPlayerRightFn | null = null;

  static renderDrillerPreviewDataUrl(tier: number = 1, paintId: string = "default", scale: number = 10): string {
    if (typeof document === "undefined" || !AssetLoader._drawPlayerRightHD) return "";
    const palettes: Record<string, DrillerPaintPalette | null> = {
      default: null,
      green:   { main: "#059669", front: "#10B981", light: "#6EE7B7", dark: "#064E3B", seam: "#065F46" },
      blue:    { main: "#1D4ED8", front: "#2563EB", light: "#93C5FD", dark: "#1E3A8A", seam: "#1E40AF" },
      pink:    { main: "#DB2777", front: "#EC4899", light: "#F9A8D4", dark: "#831843", seam: "#9D174D" },
      black:   { main: "#1E293B", front: "#334155", light: "#64748B", dark: "#0F172A", seam: "#0F172A" }
    };
    const palette = palettes[paintId] || null;
    const clampedTier = Math.max(1, Math.min(10, Number(tier) || 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(48 * scale);
    canvas.height = Math.round(32 * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.imageSmoothingEnabled = true;
    ctx.scale(scale, scale);
    AssetLoader._drawPlayerRightHD(ctx, 0, clampedTier, 0, palette);
    return canvas.toDataURL("image/png");
  }

  static generateTextures(scene: Phaser.Scene): void {
    const TILE_SIZE = 32;

    const createTexture: CreateTextureFn = (key, width, height, drawFn) => {
      if (scene.textures.exists(key)) {
        scene.textures.remove(key);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error(`Canvas-2D-Kontext für Textur "${key}" nicht verfügbar.`);
      }
      ctx.imageSmoothingEnabled = false;
      drawFn(ctx, width, height);
      const tex = scene.textures.addCanvas(key, canvas);

      // Power-of-Two Canvas-Texturen (z. B. 32x32) legt Phaser in WebGL standardmäßig mit gl.REPEAT an.
      // Bei Subpixel-Kamera-Scrolling (roundPixels: false) kann dadurch am unteren Rand (v >= 1.0)
      // die oberste Pixelzeile (y = 0, z. B. grünes Gras bei tile_surface) als 1px-Linie einbluten.
      const renderer = scene.sys?.game?.renderer as { gl?: WebGLRenderingContext } | undefined;
      const gl = renderer?.gl;
      const glTex = (tex?.source?.[0] as { glTexture?: PhaserWebGLTextureLike } | undefined)?.glTexture;
      if (gl && glTex && (glTex.wrapS !== gl.CLAMP_TO_EDGE || glTex.wrapT !== gl.CLAMP_TO_EDGE)) {
        glTex.update(
          canvas,
          width,
          height,
          glTex.flipY,
          gl.CLAMP_TO_EDGE,
          gl.CLAMP_TO_EDGE,
          glTex.minFilter,
          glTex.magFilter,
          glTex.format
        );
      }
    };

    registerTileTextures(createTexture, TILE_SIZE, AssetLoader, scene);
    registerDrillerTextures(createTexture, TILE_SIZE, AssetLoader, scene);
    registerBuildingTextures(createTexture, TILE_SIZE, AssetLoader, scene);
    registerMarsAndEasterTextures(createTexture, TILE_SIZE, AssetLoader, scene);
  }
}
