import Phaser from 'phaser';
import { JAKE_SHEET, JAKE_ANIMS } from '../config/assets';
import type { Player } from './Player';

// Jake se ve, pero no existe para la física: no tiene body, así que nunca altera el hitbox de Finn (24x40)

// Punto de la mochila de Finn (respecto a su centro, mirando a la derecha) de donde sale Jake
const BACKPACK_OFFSET_X = -8;
const BACKPACK_OFFSET_Y = -4;
// El ala delta va por encima de la cabeza de Finn
const GLIDER_OFFSET_Y = -30;

// Brazo elástico del gancho: naranja de Jake con borde oscuro, y un puño en la punta
const ARM_COLOR = 0xffb300;
const ARM_OUTLINE_COLOR = 0x8d5a00;
const ARM_WIDTH = 4;
const FIST_RADIUS = 5;

// Justo por encima de Finn (las entidades usan depth 0) y por debajo de las partículas (10)
const DEPTH = 1;

// Dibuja a Jake ayudando a Finn: el ala delta mientras planea y el brazo estirado mientras usa el gancho.
// Solo lee el estado público del Player; la lógica de las habilidades vive en el Player
export class JakeCompanion {
  private player: Player;
  private glider: Phaser.GameObjects.Sprite;
  private arm: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, player: Player) {
    this.player = player;

    this.glider = scene.add.sprite(player.x, player.y, JAKE_SHEET.key).setDepth(DEPTH).setVisible(false);
    this.arm = scene.add.graphics().setDepth(DEPTH);

    // POST_UPDATE llega después de que la física mueva a Finn: así Jake no va un frame por detrás
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.follow, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.follow, this);
    });
  }

  private follow(): void {
    const player = this.player;
    // Con el jugador ya destruido (fin de escena) no queda nada que seguir
    if (!player.scene) return;

    this.updateGlider(player);
    this.updateArm(player);
  }

  private updateGlider(player: Player): void {
    if (!player.isGliding) {
      if (this.glider.visible) this.glider.setVisible(false).stop();
      return;
    }

    if (!this.glider.visible) this.glider.setVisible(true).play(JAKE_ANIMS.glide);
    this.glider.setPosition(player.x, player.y + GLIDER_OFFSET_Y).setFlipX(player.flipX).setAlpha(player.alpha);
  }

  private updateArm(player: Player): void {
    this.arm.clear();
    const grapple = player.grappleState;
    if (!grapple) return;

    const facing = player.flipX ? -1 : 1;
    const fromX = player.x + BACKPACK_OFFSET_X * facing;
    const fromY = player.y + BACKPACK_OFFSET_Y;
    const tipX = fromX + (grapple.targetX - fromX) * grapple.extension;
    const tipY = fromY + (grapple.targetY - fromY) * grapple.extension;

    this.arm.lineStyle(ARM_WIDTH + 2, ARM_OUTLINE_COLOR);
    this.arm.lineBetween(fromX, fromY, tipX, tipY);
    this.arm.lineStyle(ARM_WIDTH, ARM_COLOR);
    this.arm.lineBetween(fromX, fromY, tipX, tipY);
    this.arm.fillStyle(ARM_OUTLINE_COLOR);
    this.arm.fillCircle(tipX, tipY, FIST_RADIUS + 1);
    this.arm.fillStyle(ARM_COLOR);
    this.arm.fillCircle(tipX, tipY, FIST_RADIUS);
  }
}
