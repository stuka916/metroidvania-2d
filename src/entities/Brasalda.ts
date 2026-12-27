import Phaser from 'phaser';
import { Enemy } from './Enemy';
import type { ProjectileShot } from './Projectile';
import { BRASALDA_GRID, BRASALDA_POSES, paintBrasalda, type BrasaldaPose } from './brasaldaArt';

const PIXEL = 2;
const FRAME = BRASALDA_GRID * PIXEL;
// Cuerpo de colisión: el barril, sin el martillo. Los pies están 2 px por encima del borde del dibujo
const BODY_WIDTH = 56;
const BODY_HEIGHT = 74;
const FEET_MARGIN = 2;

const DEFAULT_MAX_HEALTH = 22;
const PARTICLE_COLOR = 0xffb74d;
const DEATH_FADE_MS = 900;

// Se despierta cuando el jugador ya ha entrado en su sala
const AGGRO_RANGE = 400;
const FIRST_ATTACK_DELAY_MS = 1100;
const WALK_SPEED = 45;
const WALK_STOP_DISTANCE = 70;
const IDLE_FRAME_MS = 260;
const BLINK_MS = 80;

const ENRAGE_HEALTH_RATIO = 0.5;
type Attack = 'slam' | 'erupt' | 'charge';
// Por debajo de la mitad de vida avisa menos, lanza más ascuas, repite la onda y además embiste
const PHASES = {
  normal: { windupMs: 800, walkMs: 900, embers: 3, waves: 1, attacks: ['slam', 'erupt'] },
  enraged: { windupMs: 620, walkMs: 600, embers: 5, waves: 2, attacks: ['charge', 'erupt', 'slam'] },
} as const satisfies Record<string, { windupMs: number; walkMs: number; embers: number; waves: number; attacks: readonly Attack[] }>;

const WAVE_SPEED = 230;
const SECOND_WAVE_DELAY_MS = 550;
const STRIKE_MS = 350;
// Las ascuas caen todas a la vez, repartidas alrededor de donde estaba el jugador
const EMBER_FLIGHT_S = 1.15;
const EMBER_SPACING = 85;
const CHARGE_SPEED = 340;
const CHARGE_MAX_MS = 2200;

// Tras atacar abre la compuerta para enfriarse: los golpes hacen el doble de daño
const VENT_MS = 1300;
const CRASH_VENT_MS = 1900;
const VENT_DAMAGE_MULTIPLIER = 2;

// Como los demás enemigos, no crea proyectiles ni suena: avisa con eventos
export const BrasaldaEvents = {
  AWAKENED: 'brasalda-awakened', // ()
  WINDUP: 'brasalda-windup', // (x: number, y: number)
  WAVES: 'brasalda-waves', // (shots: ProjectileShot[])
  EMBERS: 'brasalda-embers', // (shots: ProjectileShot[])
  CRASHED: 'brasalda-crashed', // (x: number, y: number)
  ENRAGED: 'brasalda-enraged', // ()
} as const;

export interface BrasaldaOptions {
  target: { x: number; y: number };
  maxHealth?: number;
}

type State = 'asleep' | 'walk' | 'windup' | 'strike' | 'charge' | 'vent';

// Jefa del Reino de Fuego: pesada, siempre en el suelo. Cada ataque tiene su aviso y su momento de debilidad
export class Brasalda extends Enemy {
  readonly displayName = 'Brasalda, la Forja Viviente';

  private readonly target: { x: number; y: number };
  private mode: State = 'asleep';
  private modeEndsAt = 0;
  private attack: Attack = 'slam';
  private attackCount = 0;
  private pendingWaves = 0;
  private direction: -1 | 1 = -1;
  private enraged = false;

  constructor(scene: Phaser.Scene, x: number, y: number, options: BrasaldaOptions) {
    Brasalda.createTextures(scene);
    super(scene, x, y, Brasalda.textureKey('idle0'), {
      maxHealth: options.maxHealth ?? DEFAULT_MAX_HEALTH,
      particleColor: PARTICLE_COLOR,
      knockbackSpeed: 0,
      deathFadeMs: DEATH_FADE_MS,
      respawns: false,
      showHealthBar: false,
    });
    // Centrado en horizontal (para poder voltearla) y apoyado en los pies del dibujo
    this.body.setSize(BODY_WIDTH, BODY_HEIGHT, false);
    this.body.setOffset((FRAME - BODY_WIDTH) / 2, FRAME - FEET_MARGIN - BODY_HEIGHT);
    this.target = options.target;
    this.setFlipX(true);
  }

  private static textureKey(pose: BrasaldaPose): string {
    return `brasalda-${pose}`;
  }

  private static createTextures(scene: Phaser.Scene): void {
    for (const pose of Object.keys(BRASALDA_POSES) as BrasaldaPose[]) {
      const key = Brasalda.textureKey(pose);
      if (scene.textures.exists(key)) continue;
      const texture = scene.textures.createCanvas(key, FRAME, FRAME)!;
      const ctx = texture.getContext();
      paintBrasalda(pose).forEach((row, y) =>
        row.forEach((color, x) => {
          if (!color) return;
          ctx.fillStyle = color;
          ctx.fillRect(x * PIXEL, y * PIXEL, PIXEL, PIXEL);
        }),
      );
      texture.refresh();
    }
  }

  get isVenting(): boolean {
    return this.mode === 'vent';
  }

  takeDamage(amount: number, fromX: number): void {
    super.takeDamage(this.isVenting ? amount * VENT_DAMAGE_MULTIPLIER : amount, fromX);
  }

  protected updateBehavior(time: number): void {
    const dx = this.target.x - this.x;

    switch (this.mode) {
      case 'asleep':
        this.setVelocityX(0);
        if (Math.hypot(dx, this.target.y - this.y) <= AGGRO_RANGE) this.wakeUp(time);
        break;

      case 'walk':
        this.face(dx);
        this.setVelocityX(Math.abs(dx) > WALK_STOP_DISTANCE ? this.direction * WALK_SPEED : 0);
        this.pose(Math.floor(time / IDLE_FRAME_MS) % 2 === 0 ? 'idle0' : 'idle1');
        if (time >= this.modeEndsAt) this.startWindup(time);
        break;

      case 'windup':
        this.setVelocityX(0);
        this.pose(this.attack === 'slam' ? 'raise' : this.attack === 'erupt' ? 'stoke' : 'ram');
        if (Math.floor(time / BLINK_MS) % 2 === 0) this.setTint(0xffcc80);
        else this.clearTint();
        if (time < this.modeEndsAt) break;
        this.clearTint();
        this.strike(time);
        break;

      case 'strike':
        this.setVelocityX(0);
        if (time < this.modeEndsAt) break;
        if (this.pendingWaves > 0) {
          this.emitWaves();
          this.setMode('strike', time + STRIKE_MS);
        } else {
          this.vent(time, VENT_MS);
        }
        break;

      case 'charge': {
        const hitWall = this.direction === -1 ? this.body.blocked.left : this.body.blocked.right;
        if (hitWall || time >= this.modeEndsAt) {
          if (hitWall) this.emit(BrasaldaEvents.CRASHED, this.x + this.direction * (BODY_WIDTH / 2), this.y);
          this.vent(time, hitWall ? CRASH_VENT_MS : VENT_MS);
          break;
        }
        this.setVelocityX(this.direction * CHARGE_SPEED);
        break;
      }

      case 'vent':
        this.setVelocityX(0);
        this.pose('vent');
        if (time >= this.modeEndsAt) this.setMode('walk', time + this.phase.walkMs);
        break;
    }
  }

  protected onHurt(): void {
    if (this.mode === 'asleep') this.wakeUp(this.scene.time.now);
    if (!this.enraged && this.healthRatio <= ENRAGE_HEALTH_RATIO) {
      this.enraged = true;
      this.attackCount = 0; // la fase nueva empieza por su ataque nuevo
      this.emit(BrasaldaEvents.ENRAGED);
    }
  }

  protected onDeath(): void {
    this.pose('vent');
  }

  private get phase() {
    return this.enraged ? PHASES.enraged : PHASES.normal;
  }

  private wakeUp(time: number): void {
    this.setMode('walk', time + FIRST_ATTACK_DELAY_MS);
    this.emit(BrasaldaEvents.AWAKENED);
  }

  private startWindup(time: number): void {
    const { attacks, windupMs } = this.phase;
    this.attack = attacks[this.attackCount % attacks.length];
    this.attackCount++;
    this.setMode('windup', time + windupMs);
    this.emit(BrasaldaEvents.WINDUP, this.x, this.y);
  }

  private strike(time: number): void {
    switch (this.attack) {
      case 'slam':
        this.pose('slam');
        this.pendingWaves = this.phase.waves;
        this.emitWaves();
        this.setMode('strike', time + (this.pendingWaves > 0 ? SECOND_WAVE_DELAY_MS : STRIKE_MS));
        break;
      case 'erupt':
        this.emit(BrasaldaEvents.EMBERS, this.aimEmbers());
        this.setMode('strike', time + STRIKE_MS);
        break;
      case 'charge':
        this.setMode('charge', time + CHARGE_MAX_MS);
        break;
    }
  }

  // Una onda a ras de suelo hacia cada lado: se esquiva saltando
  private emitWaves(): void {
    this.pendingWaves--;
    const y = this.body.bottom - 12;
    this.emit(
      BrasaldaEvents.WAVES,
      [-1, 1].map((side): ProjectileShot => ({ x: this.x + side * 40, y, velocityX: side * WAVE_SPEED, velocityY: 0 })),
    );
  }

  // Tiro parabólico: velocidad necesaria para caer en cada punto pasados EMBER_FLIGHT_S segundos
  private aimEmbers(): ProjectileShot[] {
    const { embers } = this.phase;
    const x = this.x - this.direction * 30; // boca de la chimenea
    const y = this.body.bottom - 74;
    const gravity = this.scene.physics.world.gravity.y;
    const velocityY = (this.body.bottom - y - (gravity * EMBER_FLIGHT_S ** 2) / 2) / EMBER_FLIGHT_S;
    return Array.from({ length: embers }, (_, i) => {
      const landingX = this.target.x + (i - (embers - 1) / 2) * EMBER_SPACING;
      return { x, y, velocityX: (landingX - x) / EMBER_FLIGHT_S, velocityY };
    });
  }

  private vent(time: number, durationMs: number): void {
    this.setVelocityX(0);
    this.setMode('vent', time + durationMs);
  }

  private face(dx: number): void {
    this.direction = dx < 0 ? -1 : 1;
    this.setFlipX(dx < 0);
  }

  private pose(pose: BrasaldaPose): void {
    const key = Brasalda.textureKey(pose);
    if (this.texture.key !== key) this.setTexture(key);
  }

  private setMode(mode: State, endsAt: number): void {
    this.mode = mode;
    this.modeEndsAt = endsAt;
  }
}
