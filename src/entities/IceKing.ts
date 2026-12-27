import Phaser from 'phaser';
import { ICE_KING_SHEET, ICE_KING_ANIMS } from '../config/assets';
import { Enemy } from './Enemy';
import type { ProjectileShot } from './Projectile';

// Cuerpo de colisión centrado en el frame de 64x64 (ver ICE_KING_SHEET)
const BODY_WIDTH = 32;
const BODY_HEIGHT = 44;

const DEFAULT_MAX_HEALTH = 16;
const CONTACT_DAMAGE = 1;
const PARTICLE_COLOR = 0x4fc3f7;
// Casi no retrocede: es un jefe
const KNOCKBACK_SPEED = 40;
// Lo que dura la animación "defeat" (4 frames a 6 fps)
const DEATH_FADE_MS = 700;

// Se despierta cuando el jugador se acerca a esta distancia
const AGGRO_RANGE = 420;
// Vuela dentro de ±LEASH_RANGE de su punto de aparición, intentando quedar a PREFERRED_DISTANCE del jugador
const LEASH_RANGE = 260;
const PREFERRED_DISTANCE = 150;
const FLY_SPEED = 80;
// Flotación: oscila en vertical alrededor de su altura de aparición
const BOB_AMPLITUDE = 12;
const BOB_SPEED = 0.004;
const HOVER_STIFFNESS = 4;

// Aviso (telegraphing) antes de atacar: se queda quieto, levanta los brazos, parpadea en azul
// y crece un orbe de hielo en su mano. Al terminar la carga lanza un abanico de carámbanos
const FIRST_ATTACK_DELAY_MS = 900;
const PHASES = {
  normal: { windupMs: 800, cooldownMs: 1800, shards: 3 },
  // Por debajo de la mitad de vida se enfada: avisa menos y lanza más carámbanos
  enraged: { windupMs: 600, cooldownMs: 1300, shards: 5 },
} as const;
const ENRAGE_HEALTH_RATIO = 0.5;
const SHARD_SPREAD = 0.22; // radianes entre carámbanos
const SHARD_SPEED = 230;
const RECOVER_MS = 350;
const CHARGE_TINT = 0x80d8ff;
const CHARGE_BLINK_MS = 90;
// Posición de la mano levantada (y del orbe) respecto al centro, mirando a la derecha.
// Coincide con la pose "cast" que dibuja scripts/generate-placeholder-assets.mjs
const HAND_OFFSET_X = 18;
const HAND_OFFSET_Y = -16;
const ORB_RADIUS = 7;

// El Rey Hielo no crea proyectiles ni suena: avisa con eventos y la escena decide qué hacer
export const IceKingEvents = {
  AWAKENED: 'ice-king-awakened', // ()
  CHARGE_STARTED: 'ice-king-charge-started', // (x: number, y: number) — posición del orbe
  FIRE: 'ice-king-fire', // (shots: ProjectileShot[])
  ENRAGED: 'ice-king-enraged', // ()
} as const;

export interface IceKingOptions {
  // Lo que persigue y a lo que apunta (normalmente el Player)
  target: { x: number; y: number };
  maxHealth?: number;
}

// Jefe de zona: flota, sigue al jugador a distancia y, tras un aviso claro, le lanza carámbanos
export class IceKing extends Enemy {
  readonly displayName = 'Rey Hielo';

  private readonly target: { x: number; y: number };
  private readonly chargeOrb: Phaser.GameObjects.Arc;
  private orbTween: Phaser.Tweens.Tween | null = null;

  private awake = false;
  private enraged = false;
  private nextAttackTime = 0;
  // Momento en que termina la carga del ataque actual; 0 = no está cargando
  private chargeEndsAt = 0;
  private recoverUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, options: IceKingOptions) {
    super(scene, x, y, ICE_KING_SHEET.key, {
      maxHealth: options.maxHealth ?? DEFAULT_MAX_HEALTH,
      contactDamage: CONTACT_DAMAGE,
      particleColor: PARTICLE_COLOR,
      body: { width: BODY_WIDTH, height: BODY_HEIGHT },
      knockbackSpeed: KNOCKBACK_SPEED,
      deathFadeMs: DEATH_FADE_MS,
      respawns: false,
      // Su barra de vida va en el HUD (BossHealthBar)
      showHealthBar: false,
    });
    this.target = options.target;
    // Vuela: sin gravedad. Sigue chocando con el escenario
    this.body.setAllowGravity(false);

    this.chargeOrb = scene.add
      .circle(x, y, ORB_RADIUS, 0xe1f5fe)
      .setStrokeStyle(2, 0x4fc3f7)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setVisible(false);

    this.playAnimation(ICE_KING_ANIMS.float);
  }

  get isAwake(): boolean {
    return this.awake;
  }

  destroy(fromScene?: boolean): void {
    this.orbTween?.stop();
    this.chargeOrb.destroy();
    super.destroy(fromScene);
  }

  protected updateBehavior(time: number): void {
    const dx = this.target.x - this.x;

    if (!this.awake) {
      if (Math.hypot(dx, this.target.y - this.y) > AGGRO_RANGE) {
        this.hover(time, this.spawnX);
        this.playAnimation(ICE_KING_ANIMS.float);
        return;
      }
      this.wakeUp(time);
    }

    this.setFlipX(dx < 0);

    if (this.chargeEndsAt !== 0) {
      this.updateCharge(time);
      return;
    }

    // Mantiene una distancia horizontal con el jugador: si se pone encima, los carámbanos caerían en vertical
    const side = dx >= 0 ? -1 : 1;
    const desiredX = Phaser.Math.Clamp(
      this.target.x + side * PREFERRED_DISTANCE,
      this.spawnX - LEASH_RANGE,
      this.spawnX + LEASH_RANGE,
    );
    this.hover(time, desiredX);

    if (time < this.recoverUntil) {
      this.playAnimation(ICE_KING_ANIMS.attack);
      return;
    }

    this.playAnimation(ICE_KING_ANIMS.float);
    if (time >= this.nextAttackTime) this.startCharge(time);
  }

  // Un golpe no interrumpe su carga (si no, se le podría encadenar sin que llegara a atacar nunca)
  protected onHurt(): void {
    this.playAnimation(ICE_KING_ANIMS.hurt);
    if (!this.awake) this.wakeUp(this.scene.time.now);

    if (!this.enraged && this.healthRatio <= ENRAGE_HEALTH_RATIO) {
      this.enraged = true;
      this.emit(IceKingEvents.ENRAGED);
    }
  }

  protected onDeath(): void {
    this.cancelCharge();
    this.playAnimation(ICE_KING_ANIMS.defeat);
  }

  protected onRespawn(): void {
    this.awake = false;
    this.enraged = false;
    this.recoverUntil = 0;
    this.cancelCharge();
    this.playAnimation(ICE_KING_ANIMS.float);
  }

  private wakeUp(time: number): void {
    this.awake = true;
    this.nextAttackTime = time + FIRST_ATTACK_DELAY_MS;
    this.emit(IceKingEvents.AWAKENED);
  }

  // Se acerca a desiredX y flota alrededor de su altura de aparición
  private hover(time: number, desiredX: number): void {
    const velocityX = Phaser.Math.Clamp((desiredX - this.x) * 2, -FLY_SPEED, FLY_SPEED);
    const desiredY = this.spawnY + Math.sin(time * BOB_SPEED) * BOB_AMPLITUDE;
    this.setVelocity(velocityX, (desiredY - this.y) * HOVER_STIFFNESS);
  }

  private get phase() {
    return this.enraged ? PHASES.enraged : PHASES.normal;
  }

  private handPosition(): { x: number; y: number } {
    const facing = this.flipX ? -1 : 1;
    return { x: this.x + facing * HAND_OFFSET_X, y: this.y + HAND_OFFSET_Y };
  }

  private startCharge(time: number): void {
    const { windupMs } = this.phase;
    this.chargeEndsAt = time + windupMs;
    this.setVelocity(0, 0);
    this.playAnimation(ICE_KING_ANIMS.cast);

    const hand = this.handPosition();
    this.chargeOrb.setPosition(hand.x, hand.y).setScale(0.2).setAlpha(0.6).setVisible(true);
    this.orbTween = this.scene.tweens.add({ targets: this.chargeOrb, scale: 1, alpha: 1, duration: windupMs });

    this.emit(IceKingEvents.CHARGE_STARTED, hand.x, hand.y);
  }

  private updateCharge(time: number): void {
    // Quieto mientras carga: el aviso tiene que leerse bien
    this.setVelocity(0, 0);
    this.playAnimation(ICE_KING_ANIMS.cast);

    const hand = this.handPosition();
    this.chargeOrb.setPosition(hand.x, hand.y);
    // Parpadeo azul (se reaplica cada frame porque el parpadeo blanco de un golpe lo borra)
    if (Math.floor(time / CHARGE_BLINK_MS) % 2 === 0) this.setTint(CHARGE_TINT);
    else this.clearTint();

    if (time >= this.chargeEndsAt) this.fire(time);
  }

  private fire(time: number): void {
    const { shards, cooldownMs } = this.phase;
    const hand = this.handPosition();
    this.cancelCharge();

    // Abanico centrado en la posición ACTUAL del jugador (no predice): se puede esquivar
    const aim = Math.atan2(this.target.y - hand.y, this.target.x - hand.x);
    const shots: ProjectileShot[] = [];
    for (let i = 0; i < shards; i++) {
      const angle = aim + (i - (shards - 1) / 2) * SHARD_SPREAD;
      shots.push({
        x: hand.x,
        y: hand.y,
        velocityX: Math.cos(angle) * SHARD_SPEED,
        velocityY: Math.sin(angle) * SHARD_SPEED,
      });
    }

    this.recoverUntil = time + RECOVER_MS;
    this.nextAttackTime = time + cooldownMs;
    this.playAnimation(ICE_KING_ANIMS.attack);
    this.emit(IceKingEvents.FIRE, shots);
  }

  private cancelCharge(): void {
    this.chargeEndsAt = 0;
    this.orbTween?.stop();
    this.orbTween = null;
    this.chargeOrb.setVisible(false);
    this.clearTint();
  }
}
