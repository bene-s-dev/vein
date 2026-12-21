import Phaser from 'phaser';
import { AssetLoader } from '../assets/AssetLoader.js';

declare global {
  interface Window {
    __veinSetBootProgress?: (percent: number, label: string) => void;
  }
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload(): void {
    window.__veinSetBootProgress?.(82, 'GENERIERE TEXTUREN...');
    // Prozedurale Texturen sofort erzeugen
    AssetLoader.generateTextures(this);
  }

  create(): void {
    window.__veinSetBootProgress?.(96, 'BEREITE STARTSEITE VOR...');
    this.scene.start('MenuScene');
  }
}
