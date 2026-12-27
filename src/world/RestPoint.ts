import Phaser from 'phaser';
import { onControlLabels } from '../input/controls';

const TEXTURE_KEY = 'rest-point';
const WIDTH = 30;
// Igual que el body del jugador: así el punto de Tiled sirve también para que aparezca justo ahí
const HEIGHT = 40;

// Punto de descanso (BMO): al pulsar W (o arriba en el mando) delante de él, Finn se cura, se guarda la partida
// y pasa a ser donde reaparece al morir. name = nombre del objeto en Tiled
export class RestPoint extends Phaser.GameObjects.Image {
  private prompt: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, name: string) {
    RestPoint.createPlaceholderTexture(scene);
    super(scene, x, y, TEXTURE_KEY);
    scene.add.existing(this);
    // Detrás de Finn, que aparece justo delante
    this.setName(name).setDepth(-1);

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
    onControlLabels(this, ({ interact }) => {
      this.prompt.setText(`${interact} · descansar`);
      // Que el cartel no se salga del mapa por la izquierda
      this.prompt.x = Math.max(x, this.prompt.width / 2 + 4);
    });

    scene.tweens.add({ targets: this.prompt, y: this.prompt.y - 4, duration: 400, yoyo: true, repeat: -1 });
  }

  private static createPlaceholderTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURE_KEY)) return;

    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    // Brazos y piernas
    g.fillStyle(0x3b8f83);
    g.fillRect(0, 18, 3, 11);
    g.fillRect(WIDTH - 3, 18, 3, 11);
    g.fillRect(8, 34, 3, 6);
    g.fillRect(WIDTH - 11, 34, 3, 6);
    // Carcasa
    g.fillRect(3, 0, WIDTH - 6, 35);
    g.fillStyle(0x63bda4);
    g.fillRect(4, 1, WIDTH - 8, 33);
    // Pantalla con la cara
    g.fillStyle(0xc8f2d4);
    g.fillRect(6, 4, WIDTH - 12, 14);
    g.fillStyle(0x1d1d2b);
    g.fillRect(10, 8, 2, 3);
    g.fillRect(WIDTH - 12, 8, 2, 3);
    g.fillRect(13, 13, 4, 1);
    // Ranura y botones
    g.fillRect(7, 21, 9, 2);
    g.fillStyle(0xffca28);
    g.fillRect(8, 26, 6, 2);
    g.fillRect(10, 24, 2, 6);
    g.fillStyle(0xe53935);
    g.fillCircle(21, 28, 2.5);
    g.fillStyle(0x1e88e5);
    g.fillRect(19, 21, 3, 3);
    g.generateTexture(TEXTURE_KEY, WIDTH, HEIGHT);
    g.destroy();
  }

  setPromptVisible(visible: boolean): void {
    this.prompt.setVisible(visible);
  }

  destroy(fromScene?: boolean): void {
    this.prompt.destroy();
    super.destroy(fromScene);
  }
}
