import Phaser from 'phaser';

const TEXTURE_KEY = 'heart';
const SIZE = 24;
const BOB_HEIGHT = 4;
const BOB_MS = 700;

// Corazón (punto "heart" en Tiled): al tocarlo sube en uno la vida máxima. name = nombre del objeto en Tiled
export class HeartPickup extends Phaser.GameObjects.Image {
  constructor(scene: Phaser.Scene, x: number, y: number, name: string) {
    HeartPickup.createPlaceholderTexture(scene);
    super(scene, x, y, TEXTURE_KEY);
    scene.add.existing(this);
    this.setName(name);
    scene.tweens.add({ targets: this, y: y - BOB_HEIGHT, duration: BOB_MS, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private static createPlaceholderTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURE_KEY)) return;

    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xe53935);
    g.fillCircle(7, 8, 6);
    g.fillCircle(SIZE - 7, 8, 6);
    g.fillTriangle(1, 11, SIZE - 1, 11, SIZE / 2, SIZE - 1);
    g.fillStyle(0xffcdd2);
    g.fillRect(5, 5, 4, 3);
    g.generateTexture(TEXTURE_KEY, SIZE, SIZE);
    g.destroy();
  }
}
