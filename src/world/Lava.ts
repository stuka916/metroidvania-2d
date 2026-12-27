import Phaser from 'phaser';

const TEXTURE_KEY = 'lava';
const TILE_WIDTH = 32;
const TILE_HEIGHT = 32;
const SCROLL_MS = 2400;

// Lava (rectángulo "lava" en Tiled). No tiene body: la escena comprueba si Finn la toca,
// le hace daño y lo devuelve al último suelo firme que pisó
export class Lava extends Phaser.GameObjects.TileSprite {
  // x, y: esquina superior izquierda, como en Tiled
  constructor(scene: Phaser.Scene, x: number, y: number, width: number, height: number) {
    Lava.createPlaceholderTexture(scene);
    super(scene, x, y, width, height, TEXTURE_KEY);
    this.setOrigin(0);
    scene.add.existing(this);

    // Corriente lenta: la textura se desplaza exactamente un ciclo, así el bucle no se nota
    scene.tweens.add({ targets: this, tilePositionX: TILE_WIDTH, duration: SCROLL_MS, repeat: -1 });
  }

  private static createPlaceholderTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURE_KEY)) return;

    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xd84315);
    g.fillRect(0, 0, TILE_WIDTH, TILE_HEIGHT);
    // Cresta brillante con pequeñas olas
    g.fillStyle(0xffca28);
    g.fillRect(0, 0, TILE_WIDTH, 3);
    g.fillStyle(0xff8f00);
    g.fillRect(0, 3, TILE_WIDTH, 3);
    g.fillRect(4, 6, 10, 2);
    // Burbujas
    g.fillRect(20, 12, 6, 4);
    g.fillRect(6, 19, 4, 3);
    g.fillStyle(0xffca28);
    g.fillRect(22, 13, 2, 2);
    g.generateTexture(TEXTURE_KEY, TILE_WIDTH, TILE_HEIGHT);
    g.destroy();
  }
}
