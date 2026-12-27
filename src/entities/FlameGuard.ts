import Phaser from 'phaser';
import { Enemy } from './Enemy';
import { Patrol } from './behaviors/Patrol';

const TEXTURES = ['flame-guard-0', 'flame-guard-1'] as const;
const WIDTH = 36;
const HEIGHT = 40;
const BODY_WIDTH = 26;
const BODY_HEIGHT = 40;
const STEP_MS = 180;

const DEFAULT_MAX_HEALTH = 4;
const PARTICLE_COLOR = 0xbf360c;
// Armadura pesada: apenas retrocede
const KNOCKBACK_SPEED = 60;

const PATROL_SPEED = 45;
const DETECTION_RANGE = 180;
// Solo embiste si el jugador está más o menos a su altura
const DETECTION_HEIGHT = 44;
// Aviso antes de embestir: se planta y se enciende
const WINDUP_MS = 550;
const BLINK_MS = 90;
const CHARGE_TINT = 0xffcc80;
const CHARGE_SPEED = 330;
const CHARGE_MS = 750;
// Después se queda agotado: es el momento de golpearle
const TIRED_MS = 1000;
const TIRED_TINT = 0x90a4ae;
// Distancia por delante a la que mira si se acaba el suelo
const EDGE_LOOKAHEAD = 20;

export interface FlameGuardOptions {
  // Lo que vigila (normalmente el Player)
  target: { x: number; y: number };
  // Si hay suelo en ese punto: la escena conoce el mapa, el enemigo no
  hasGroundAt: (x: number, y: number) => boolean;
  patrolRange?: number;
  maxHealth?: number;
}

type State = 'patrol' | 'windup' | 'charge' | 'tired';

// Guardia de fuego: patrulla y, al ver al jugador a su altura, avisa y embiste en línea recta sin caerse de los bordes
export class FlameGuard extends Enemy {
  private readonly options: FlameGuardOptions;
  private readonly patrol: Patrol;
  private mode: State = 'patrol';
  private modeEndsAt = 0;
  private direction: -1 | 1 = 1;

  constructor(scene: Phaser.Scene, x: number, y: number, options: FlameGuardOptions) {
    FlameGuard.createPlaceholderTextures(scene);
    super(scene, x, y, TEXTURES[0], {
      maxHealth: options.maxHealth ?? DEFAULT_MAX_HEALTH,
      particleColor: PARTICLE_COLOR,
      body: { width: BODY_WIDTH, height: BODY_HEIGHT },
      knockbackSpeed: KNOCKBACK_SPEED,
      // Vuelve a aparecer al regresar a la zona, no a los dos segundos
      respawns: false,
    });
    this.options = options;
    this.patrol = new Patrol(x, options.patrolRange ?? 0, PATROL_SPEED);
  }

  private static createPlaceholderTextures(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURES[0])) return;

    TEXTURES.forEach((key, frame) => {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      const tip = frame === 0 ? 14 : 20;
      // Cabeza de llama con ojos (mira a la derecha)
      g.fillStyle(0xd84315).fillTriangle(tip, 0, 9, 13, 26, 13).fillRect(9, 9, 17, 9);
      g.fillStyle(0xffa000).fillTriangle(tip, 5, 12, 14, 24, 14).fillRect(11, 11, 13, 7);
      g.fillStyle(0x3e2723).fillRect(16, 12, 3, 4).fillRect(22, 12, 3, 4);
      // Armadura con remaches
      g.fillStyle(0x7b3f2e).fillRect(6, 17, 23, 16);
      g.fillStyle(0xc27a5a).fillRect(8, 19, 19, 12);
      g.fillStyle(0xffa000).fillRect(16, 22, 4, 6);
      // Hombreras con púa hacia delante
      g.fillStyle(0x7b3f2e).fillRect(3, 16, 8, 7).fillRect(25, 16, 8, 7).fillTriangle(32, 16, 36, 19, 32, 23);
      // Piernas: alternan el paso
      const lift = frame === 0 ? 0 : 2;
      g.fillRect(9, 33, 6, 7 - lift).fillRect(20, 33, 6, 5 + lift);
      g.generateTexture(key, WIDTH, HEIGHT);
      g.destroy();
    });
  }

  protected updateBehavior(time: number): void {
    const dx = this.options.target.x - this.x;
    const dy = this.options.target.y - this.y;

    switch (this.mode) {
      case 'patrol':
        this.setVelocityX(this.patrol.update(this.x, this.body));
        if (this.patrol.isMoving) this.setFlipX(this.patrol.facingLeft);
        this.animateSteps(time, STEP_MS);
        if (Math.abs(dx) <= DETECTION_RANGE && Math.abs(dy) <= DETECTION_HEIGHT) {
          this.direction = dx < 0 ? -1 : 1;
          this.setFlipX(dx < 0);
          this.setMode('windup', time + WINDUP_MS);
        }
        break;

      case 'windup':
        this.setVelocityX(0);
        if (Math.floor(time / BLINK_MS) % 2 === 0) this.setTint(CHARGE_TINT);
        else this.setTintFill(0xffffff);
        if (time < this.modeEndsAt) break;
        this.clearTint();
        this.setMode('charge', time + CHARGE_MS);
        break;

      case 'charge': {
        const aheadX = this.x + this.direction * (BODY_WIDTH / 2 + EDGE_LOOKAHEAD);
        const hitWall = this.direction === -1 ? this.body.blocked.left : this.body.blocked.right;
        if (time >= this.modeEndsAt || hitWall || !this.options.hasGroundAt(aheadX, this.body.bottom + 4)) {
          this.setVelocityX(0);
          this.setMode('tired', time + TIRED_MS);
          break;
        }
        this.setVelocityX(this.direction * CHARGE_SPEED);
        this.animateSteps(time, STEP_MS / 3);
        break;
      }

      case 'tired':
        this.setVelocityX(0);
        // Se reaplica cada frame: el parpadeo blanco de un golpe lo borra
        this.setTint(TIRED_TINT);
        if (time < this.modeEndsAt) break;
        this.clearTint();
        this.setMode('patrol', 0);
        break;
    }
  }

  private animateSteps(time: number, stepMs: number): void {
    this.setTexture(TEXTURES[Math.floor(time / stepMs) % 2]);
  }

  private setMode(mode: State, endsAt: number): void {
    this.mode = mode;
    this.modeEndsAt = endsAt;
  }
}
