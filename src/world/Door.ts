import Phaser from 'phaser';
import type { MapKey } from '../config/assets';
import { controlLabels, onControlLabels } from '../input/controls';

const TEXTURE_KEY = 'door';
const WIDTH = 40;
const HEIGHT = 64;
const LOCKED_TINT = 0x777788;
const LOCKED_TEXT = 'Cerrada · vence al jefe';

// Puerta que lleva a otra zona: al pulsar W (o arriba en el mando) delante de ella se carga targetMap
// y el jugador aparece en el spawn targetSpawn de ese mapa
export class Door extends Phaser.GameObjects.Image {
  readonly targetMap: MapKey;
  readonly targetSpawn: string;

  private prompt: Phaser.GameObjects.Text;
  private locked = false;

  // x, y: centro de la puerta
  constructor(scene: Phaser.Scene, x: number, y: number, targetMap: MapKey, targetSpawn: string) {
    Door.createPlaceholderTexture(scene);
    super(scene, x, y, TEXTURE_KEY);
    scene.add.existing(this);

    this.targetMap = targetMap;
    this.targetSpawn = targetSpawn;

    // Indicador con la tecla o el botón, que flota sobre la puerta cuando el jugador está delante
    this.prompt = scene.add
      .text(x, y - HEIGHT / 2 - 14, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#1d1d2b',
        backgroundColor: '#ffeb3b',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    scene.tweens.add({ targets: this.prompt, y: this.prompt.y - 4, duration: 400, yoyo: true, repeat: -1 });
    onControlLabels(this, () => this.updatePrompt());
  }

  private static createPlaceholderTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURE_KEY)) return;

    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x3e2723);
    g.fillRect(0, 0, WIDTH, HEIGHT); // marco
    g.fillStyle(0x6d4c41);
    g.fillRect(4, 4, WIDTH - 8, HEIGHT - 4); // hoja
    g.fillStyle(0x4e342e);
    for (let y = 14; y < HEIGHT; y += 14) g.fillRect(4, y, WIDTH - 8, 2);
    g.fillStyle(0xffca28);
    g.fillCircle(WIDTH - 11, HEIGHT / 2 + 4, 3); // pomo
    g.generateTexture(TEXTURE_KEY, WIDTH, HEIGHT);
    g.destroy();
  }

  get isLocked(): boolean {
    return this.locked;
  }

  // Cerrada: se ve apagada, no se puede cruzar y el cartel explica por qué
  setLocked(locked: boolean): void {
    this.locked = locked;
    if (locked) this.setTint(LOCKED_TINT);
    else this.clearTint();

    this.updatePrompt();
  }

  private updatePrompt(): void {
    this.prompt.setText(this.locked ? LOCKED_TEXT : controlLabels().interact);
    // Que el cartel no se salga del mapa
    const { left, right } = this.scene.physics.world.bounds;
    const margin = this.prompt.width / 2 + 4;
    this.prompt.setX(Phaser.Math.Clamp(this.x, left + margin, right - margin));
  }

  setPromptVisible(visible: boolean): void {
    this.prompt.setVisible(visible);
  }

  destroy(fromScene?: boolean): void {
    this.prompt.destroy();
    super.destroy(fromScene);
  }
}
