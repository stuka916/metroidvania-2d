import Phaser from 'phaser';

const PIP_SIZE = 16;
const PIP_GAP = 6;
const LABEL_GAP = 10;
const FULL_COLOR = 0xe53935;
const EMPTY_COLOR = 0x2b2b3d;
const BORDER_COLOR = 0xffffff;

// Vida del jugador en pantalla: una casilla por punto de vida + contador "3/5"
export class HealthHud extends Phaser.GameObjects.Container {
  private pips: Phaser.GameObjects.Rectangle[] = [];
  private counter: Phaser.GameObjects.Text;
  private readonly pipsX: number;

  constructor(scene: Phaser.Scene, x: number, y: number, maxHealth: number) {
    super(scene, x, y);
    scene.add.existing(this);

    const textStyle = { fontFamily: 'monospace', fontSize: '16px', color: '#ffffff' };
    const label = scene.add.text(0, 0, 'VIDA', textStyle);
    this.add(label);

    this.pipsX = label.width + LABEL_GAP;
    this.counter = scene.add.text(0, 0, '', textStyle);
    this.add(this.counter);

    // El contenedor entero queda fijo en pantalla (sus hijos heredan el scrollFactor) y por encima del nivel
    this.setHealth(maxHealth, maxHealth);
    this.setScrollFactor(0).setDepth(100);
  }

  setHealth(health: number, maxHealth: number): void {
    this.addPips(maxHealth);
    this.pips.forEach((pip, i) => pip.setFillStyle(i < health ? FULL_COLOR : EMPTY_COLOR));
    this.counter.setText(`${health}/${this.pips.length}`);
  }

  // Crea las casillas que falten (la vida máxima solo crece) y coloca el contador detrás
  private addPips(maxHealth: number): void {
    while (this.pips.length < maxHealth) {
      const x = this.pipsX + this.pips.length * (PIP_SIZE + PIP_GAP);
      const pip = this.scene.add
        .rectangle(x, 1, PIP_SIZE, PIP_SIZE, FULL_COLOR)
        .setOrigin(0, 0)
        .setStrokeStyle(1, BORDER_COLOR, 0.6)
        .setScrollFactor(0);
      this.pips.push(pip);
      this.add(pip);
    }
    this.counter.setX(this.pipsX + this.pips.length * (PIP_SIZE + PIP_GAP) - PIP_GAP + LABEL_GAP);
  }
}
