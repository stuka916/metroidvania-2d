import Phaser from 'phaser';
import { Enemy } from './Enemy';

const TEXTURES = ['fire-sprite-0', 'fire-sprite-1'] as const;
const WIDTH = 24;
const HEIGHT = 28;
const BODY_WIDTH = 18;
const BODY_HEIGHT = 20;
const FLICKER_MS = 130;

const DEFAULT_MAX_HEALTH = 2;
const PARTICLE_COLOR = 0xff8f00;

const DETECTION_RANGE = 230;
// Aviso antes del picado: se para y parpadea en blanco
const WINDUP_MS = 500;
const BLINK_MS = 80;
const DIVE_SPEED = 300;
const DIVE_MAX_MS = 900;
const RETURN_SPEED = 120;
const HOME_DISTANCE = 8;
const COOLDOWN_MS = 1100;
// Flotación alrededor de su punto de aparición
const BOB_AMPLITUDE = 10;
const BOB_SPEED = 0.004;
const HOVER_STIFFNESS = 4;

export interface FireSpriteOptions {
  // Lo que vigila (normalmente el Player)
  target: { x: number; y: number };
  maxHealth?: number;
}

type State = 'hover' | 'windup' | 'dive' | 'return';

// Llama voladora: flota en su sitio, avisa y se lanza en picado hacia donde estaba el jugador
export class FireSprite extends Enemy {
  private readonly target: { x: number; y: number };
  private mode: State = 'hover';
  private modeEndsAt = 0;
  private nextDiveTime = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, options: FireSpriteOptions) {
    FireSprite.createPlaceholderTextures(scene);
    super(scene, x, y, TEXTURES[0], {
      maxHealth: options.maxHealth ?? DEFAULT_MAX_HEALTH,
      particleColor: PARTICLE_COLOR,
      body: { width: BODY_WIDTH, height: BODY_HEIGHT },
      // Vuelve a aparecer al regresar a la zona, no a los dos segundos
      respawns: false,
    });
    this.target = options.target;
    this.body.setAllowGravity(false);
  }

  private static createPlaceholderTextures(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURES[0])) return;

    TEXTURES.forEach((key, frame) => {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      // Tres capas de llama, de fuera adentro; la punta se mueve de un frame a otro
      const tip = frame === 0 ? 9 : 15;
      g.fillStyle(0xd84315).fillTriangle(tip, 0, 2, 16, 22, 16).fillEllipse(12, 18, 22, 20);
      g.fillStyle(0xff8f00).fillTriangle(tip, 6, 5, 17, 19, 17).fillEllipse(12, 19, 17, 15);
      g.fillStyle(0xffe082).fillEllipse(12, 21, 11, 9);
      // Ojos enfadados y boca
      g.fillStyle(0x3e2723).fillRect(7, 15, 3, 4).fillRect(14, 15, 3, 4).fillRect(6, 13, 3, 2).fillRect(15, 13, 3, 2);
      g.fillRect(10, 22, 4, 2);
      g.generateTexture(key, WIDTH, HEIGHT);
      g.destroy();
    });
  }

  protected updateBehavior(time: number): void {
    this.setTexture(TEXTURES[Math.floor(time / FLICKER_MS) % 2]);
    const dx = this.target.x - this.x;
    const dy = this.target.y - this.y;

    switch (this.mode) {
      case 'hover':
        this.setVelocity(
          (this.spawnX - this.x) * HOVER_STIFFNESS,
          (this.spawnY + Math.sin(time * BOB_SPEED) * BOB_AMPLITUDE - this.y) * HOVER_STIFFNESS,
        );
        this.setFlipX(dx < 0);
        if (time >= this.nextDiveTime && Math.hypot(dx, dy) <= DETECTION_RANGE) this.setMode('windup', time + WINDUP_MS);
        break;

      case 'windup':
        this.setVelocity(0, 0);
        this.setFlipX(dx < 0);
        if (Math.floor(time / BLINK_MS) % 2 === 0) this.setTintFill(0xffffff);
        else this.clearTint();
        if (time < this.modeEndsAt) break;

        this.clearTint();
        // Va a donde está el jugador AHORA: moverse a tiempo basta para esquivarlo
        this.scene.physics.velocityFromRotation(Math.atan2(dy, dx), DIVE_SPEED, this.body.velocity);
        this.setMode('dive', time + Math.min(DIVE_MAX_MS, ((Math.hypot(dx, dy) + 40) / DIVE_SPEED) * 1000));
        break;

      case 'dive':
        if (time >= this.modeEndsAt || !this.body.blocked.none) this.setMode('return', 0);
        break;

      case 'return': {
        const homeX = this.spawnX - this.x;
        const homeY = this.spawnY - this.y;
        if (Math.hypot(homeX, homeY) <= HOME_DISTANCE) {
          this.nextDiveTime = time + COOLDOWN_MS;
          this.setMode('hover', 0);
        } else {
          this.scene.physics.velocityFromRotation(Math.atan2(homeY, homeX), RETURN_SPEED, this.body.velocity);
        }
        break;
      }
    }
  }

  // Un golpe corta el picado: vuelve a su sitio
  protected onHurt(): void {
    this.setMode('return', 0);
    this.setVelocityY(0);
  }

  private setMode(mode: State, endsAt: number): void {
    this.mode = mode;
    this.modeEndsAt = endsAt;
    // Al volver atraviesa el escenario (y no hace daño): si no, podría quedarse atascada tras una plataforma
    this.body.checkCollision.none = mode === 'return';
  }
}
