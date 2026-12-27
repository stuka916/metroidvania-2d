import Phaser from 'phaser';

const BAR_WIDTH = 420;
const BAR_HEIGHT = 12;
const NAME_GAP = 6;
const FILL_COLOR = 0x4fc3f7;
const DRAIN_COLOR = 0xffffff;
const BG_COLOR = 0x0d0d1a;
const BORDER_COLOR = 0xb3e5fc;
const FADE_MS = 300;
// La parte "perdida" de la barra se vacía con retraso, para que se note cuánto quitó el golpe
const DRAIN_DELAY_MS = 250;
const DRAIN_MS = 350;

// Barra de vida de un jefe, fija en la parte inferior de la pantalla. No conoce al jefe:
// la escena la muestra y le pasa la vida (normalmente desde EnemyEvents.HEALTH_CHANGED)
export class BossHealthBar extends Phaser.GameObjects.Container {
  private fill: Phaser.GameObjects.Rectangle;
  private drain: Phaser.GameObjects.Rectangle;

  // (x, y): centro de la barra en pantalla
  constructor(scene: Phaser.Scene, x: number, y: number, name: string, fillColor = FILL_COLOR) {
    super(scene, x, y);
    scene.add.existing(this);

    const left = -BAR_WIDTH / 2;
    const label = scene.add
      .text(left, -BAR_HEIGHT / 2 - NAME_GAP, name.toUpperCase(), {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#e1f5fe',
      })
      .setOrigin(0, 1);
    const bg = scene.add.rectangle(0, 0, BAR_WIDTH, BAR_HEIGHT, BG_COLOR).setStrokeStyle(1, BORDER_COLOR, 0.8);
    // Origen a la izquierda: al escalar en X se vacían de derecha a izquierda
    this.drain = scene.add.rectangle(left, 0, BAR_WIDTH, BAR_HEIGHT, DRAIN_COLOR, 0.7).setOrigin(0, 0.5);
    this.fill = scene.add.rectangle(left, 0, BAR_WIDTH, BAR_HEIGHT, fillColor).setOrigin(0, 0.5);
    this.add([label, bg, this.drain, this.fill]);

    this.setScrollFactor(0).setDepth(100).setAlpha(0).setVisible(false);
  }

  show(): void {
    if (this.visible) return;
    this.setVisible(true);
    this.scene.tweens.add({ targets: this, alpha: 1, duration: FADE_MS });
  }

  hide(): void {
    this.scene.tweens.add({ targets: this, alpha: 0, duration: FADE_MS, onComplete: () => this.setVisible(false) });
  }

  setHealth(health: number, maxHealth: number): void {
    const ratio = Phaser.Math.Clamp(health / maxHealth, 0, 1);
    this.fill.setScale(ratio, 1);
    this.scene.tweens.killTweensOf(this.drain);
    this.scene.tweens.add({ targets: this.drain, scaleX: ratio, delay: DRAIN_DELAY_MS, duration: DRAIN_MS });
  }
}
