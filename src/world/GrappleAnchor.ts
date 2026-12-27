import Phaser from 'phaser';

const TEXTURE_KEY = 'grapple-anchor';
const SIZE = 16;
const RING_COLOR = 0xb0bec5;
const RING_DARK_COLOR = 0x455a64;
const HIGHLIGHT_TINT = 0xffeb3b;
const HIGHLIGHT_SCALE = 1.35;
const PULSE_MS = 280;

// Distancia máxima (desde el centro de Finn) a la que el gancho alcanza un anclaje
export const GRAPPLE_RANGE = 260;
// Margen para anclajes "casi encima" aunque queden un poco por detrás de hacia donde mira
const BEHIND_TOLERANCE = 24;

// Punto de anclaje del gancho de Jake (objeto "grapple-anchor" en Tiled). Cuando es el objetivo
// del gancho se ilumina y late, para que se vea claramente qué pasará al pulsar K
export class GrappleAnchor extends Phaser.GameObjects.Image {
  private highlighted = false;
  private pulse: Phaser.Tweens.Tween | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    GrappleAnchor.createPlaceholderTexture(scene);
    super(scene, x, y, TEXTURE_KEY);
    scene.add.existing(this);
  }

  private static createPlaceholderTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURE_KEY)) return;

    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    const center = SIZE / 2;
    // Argolla metálica: anillo claro con borde oscuro y un brillo
    g.fillStyle(RING_DARK_COLOR);
    g.fillCircle(center, center, center);
    g.fillStyle(RING_COLOR);
    g.fillCircle(center, center, center - 1);
    g.fillStyle(RING_DARK_COLOR);
    g.fillCircle(center, center, center - 5);
    g.fillStyle(0xffffff);
    g.fillRect(center - 4, 3, 2, 2);
    g.generateTexture(TEXTURE_KEY, SIZE, SIZE);
    g.destroy();
  }

  setHighlighted(highlighted: boolean): void {
    if (highlighted === this.highlighted) return;
    this.highlighted = highlighted;

    this.pulse?.stop();
    this.pulse = null;

    if (highlighted) {
      this.setTint(HIGHLIGHT_TINT);
      this.pulse = this.scene.tweens.add({
        targets: this,
        scale: HIGHLIGHT_SCALE,
        duration: PULSE_MS,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else {
      this.clearTint().setScale(1);
    }
  }
}

// Elige el anclaje al que apuntaría el gancho: el más cercano dentro del alcance, hacia donde mira Finn
// (o casi encima) y con línea de visión libre. isBlocked dice si el escenario corta el segmento
export function findGrappleTarget(
  anchors: readonly GrappleAnchor[],
  fromX: number,
  fromY: number,
  facing: -1 | 1,
  isBlocked: (line: Phaser.Geom.Line) => boolean,
): GrappleAnchor | null {
  let best: GrappleAnchor | null = null;
  let bestDistance = GRAPPLE_RANGE;

  for (const anchor of anchors) {
    const distance = Phaser.Math.Distance.Between(fromX, fromY, anchor.x, anchor.y);
    if (distance > bestDistance) continue;
    if ((anchor.x - fromX) * facing < -BEHIND_TOLERANCE) continue;
    if (isBlocked(new Phaser.Geom.Line(fromX, fromY, anchor.x, anchor.y))) continue;

    best = anchor;
    bestDistance = distance;
  }

  return best;
}
