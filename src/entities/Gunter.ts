import Phaser from 'phaser';
import { GUNTER_SHEET, GUNTER_ANIMS } from '../config/assets';
import { Enemy } from './Enemy';
import { Patrol } from './behaviors/Patrol';

// Cuerpo de colisión del pingüino, centrado en el frame de 32x32 (ver GUNTER_SHEET)
const BODY_WIDTH = 20;
const BODY_HEIGHT = 24;

const DEFAULT_MAX_HEALTH = 4;
// Anda como un pingüino: más despacio que el muñeco de práctica
const PATROL_SPEED = 50;
// Retroceso algo mayor que el por defecto: pesa poco
const KNOCKBACK_SPEED = 200;
// Lo que dura la animación "fall" (4 frames a 10 fps)
const DEATH_FADE_MS = 400;
// Color de los trozos al caer: el negro azulado de su plumaje
const PARTICLE_COLOR = 0x37474f;

export interface GunterOptions {
  maxHealth?: number;
  // Distancia (px) que patrulla a cada lado de su punto de aparición; 0 = se queda quieto
  patrolRange?: number;
}

// Gunter: enemigo base. Patrulla, se tambalea al recibir un golpe y se cae al ser derrotado
export class Gunter extends Enemy {
  private readonly patrol: Patrol;

  constructor(scene: Phaser.Scene, x: number, y: number, options: GunterOptions = {}) {
    super(scene, x, y, GUNTER_SHEET.key, {
      maxHealth: options.maxHealth ?? DEFAULT_MAX_HEALTH,
      particleColor: PARTICLE_COLOR,
      body: { width: BODY_WIDTH, height: BODY_HEIGHT },
      knockbackSpeed: KNOCKBACK_SPEED,
      deathFadeMs: DEATH_FADE_MS,
    });
    this.patrol = new Patrol(x, options.patrolRange ?? 0, PATROL_SPEED);
    this.playAnimation(GUNTER_ANIMS.idle);
  }

  protected updateBehavior(): void {
    this.setVelocityX(this.patrol.update(this.x, this.body));

    if (this.patrol.isMoving) {
      this.setFlipX(this.patrol.facingLeft);
      this.playAnimation(GUNTER_ANIMS.walk);
    } else {
      this.playAnimation(GUNTER_ANIMS.idle);
    }
  }

  protected onHurt(): void {
    this.playAnimation(GUNTER_ANIMS.hurt);
  }

  protected onDeath(): void {
    this.playAnimation(GUNTER_ANIMS.fall);
  }

  protected onRespawn(): void {
    this.patrol.reset();
    this.setFlipX(false);
    this.playAnimation(GUNTER_ANIMS.idle);
  }
}
