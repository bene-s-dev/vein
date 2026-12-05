import Phaser from 'phaser';
import { AssetLoader } from '../assets/AssetLoader.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    window.__veinSetBootProgress?.(82, 'GENERIERE TEXTUREN...');
    // Prozedurale Texturen sofort erzeugen
    AssetLoader.generateTextures(this);
  }

  create() {
    window.__veinSetBootProgress?.(96, 'BEREITE STARTSEITE VOR...');
    this.scene.start('MenuScene');
  }
}
