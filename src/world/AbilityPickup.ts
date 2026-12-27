import Phaser from 'phaser';
import { JAKE_SHEET, JAKE_ANIMS } from '../config/assets';
import type { JakeAbility } from '../config/abilities';

const ICON_SIZE = 28;
const BOB_HEIGHT = 4;
const BOB_MS = 700;

// Desbloquea una habilidad de Jake al tocarlo (objeto "ability" en Tiled, con la propiedad "ability").
// Un objeto punto es un pickup visible (la cabeza de Jake flotando); un rectángulo es una zona
// invisible que la desbloquea al entrar, útil para desbloqueos "de historia"
export class AbilityPickup {
  readonly ability: JakeAbility;
  private area: Phaser.Geom.Rectangle;
  private icon: Phaser.GameObjects.Sprite | null = null;

  constructor(scene: Phaser.Scene, ability: JakeAbility, area: Phaser.Geom.Rectangle, visible: boolean) {
    this.ability = ability;
    this.area = area;
    if (!visible) return;

    this.icon = scene.add.sprite(area.centerX, area.centerY, JAKE_SHEET.key).play(JAKE_ANIMS.icon);
    scene.tweens.add({
      targets: this.icon,
      y: area.centerY - BOB_HEIGHT,
      duration: BOB_MS,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  // Pickup visible centrado en (x, y)
  static at(scene: Phaser.Scene, ability: JakeAbility, x: number, y: number): AbilityPickup {
    const area = new Phaser.Geom.Rectangle(x - ICON_SIZE / 2, y - ICON_SIZE / 2, ICON_SIZE, ICON_SIZE);
    return new AbilityPickup(scene, ability, area, true);
  }

  get x(): number {
    return this.area.centerX;
  }

  get y(): number {
    return this.area.centerY;
  }

  overlaps(bounds: Phaser.Geom.Rectangle): boolean {
    return Phaser.Geom.Intersects.RectangleToRectangle(this.area, bounds);
  }

  destroy(): void {
    this.icon?.destroy();
    this.icon = null;
  }
}
