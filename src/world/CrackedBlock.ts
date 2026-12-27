import Phaser from 'phaser';

const TEXTURE_KEY = 'cracked-block';
const TILE = 32;

// Suelo agrietado (rectángulo "cracked" en Tiled): solo se rompe con el Golpe resonante. name = nombre en Tiled
export class CrackedBlock extends Phaser.GameObjects.TileSprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  // x, y: centro
  constructor(scene: Phaser.Scene, x: number, y: number, width: number, height: number, name: string) {
    CrackedBlock.createTexture(scene);
    super(scene, x, y, width, height, TEXTURE_KEY);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setName(name);
  }

  private static createTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURE_KEY)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x6b6480).fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x837b9a).fillRect(0, 0, TILE, 4);
    g.fillStyle(0x3a3450);
    // Grieta en zigzag con dos ramas
    for (const [x, y, w, h] of [[14, 0, 3, 7], [11, 6, 5, 3], [9, 8, 3, 7], [11, 14, 8, 3], [18, 16, 3, 8], [15, 23, 5, 3], [14, 25, 3, 7], [2, 11, 8, 2], [20, 18, 8, 2], [26, 12, 2, 7]]) {
      g.fillRect(x, y, w, h);
    }
    g.generateTexture(TEXTURE_KEY, TILE, TILE);
    g.destroy();
  }
}
