import Phaser from 'phaser';
import { Enemy } from './Enemy';
import type { ProjectileShot } from './Projectile';
import { TANIRA_GRID, TANIRA_POSES, paintTanira, type TaniraPose } from './taniraArt';
import { TRACKS } from '../audio/tracks';

const PIXEL = 2;
const FRAME = TANIRA_GRID * PIXEL;
const BODY_WIDTH = 60;
const BODY_HEIGHT = 80;

const DEFAULT_MAX_HEALTH = 30;
const PARTICLE_COLOR = 0xd9a557;
const DEATH_FADE_MS = 900;
const AGGRO_RANGE = 430;

// Todo ocurre al compás de su música (pista "bell"): los avisos y los ataques duran pulsos enteros
export const BEAT_MS = 60000 / TRACKS.bell.bpm;

const HOVER_SPEED = 90;
const AIM_SPEED = 260;
const DROP_SPEED = 640;
const RISE_SPEED = 170;
// Flota dentro de ±LEASH px de su sitio, para no salirse de la sala
const LEASH = 250;

const ENRAGE_HEALTH_RATIO = 0.5;
type Attack = 'toll' | 'drop';
const PHASES = {
  normal: { hoverBeats: 3, rings: 2, notes: 8, aimBeats: 3, drops: 1 },
  enraged: { hoverBeats: 2, rings: 3, notes: 10, aimBeats: 2, drops: 2 },
} as const;
const ATTACKS: readonly Attack[] = ['toll', 'drop'];

const NOTE_SPEED = 150;
const WAVE_SPEED = 220;
// Tras caer se queda aturdida en el suelo: es cuando se la alcanza y recibe el doble
const STUN_BEATS = 5;
const STUN_DAMAGE_MULTIPLIER = 2;
const BLINK_MS = 70;

export const TaniraEvents = {
  AWAKENED: 'tanira-awakened', // ()
  TOLL: 'tanira-toll', // (shots: ProjectileShot[])
  LOCKED: 'tanira-locked', // (x: number, y: number) — deja de moverse: va a caer
  LANDED: 'tanira-landed', // (shots: ProjectileShot[])
  ENRAGED: 'tanira-enraged', // ()
} as const;

export interface TaniraOptions {
  target: { x: number; y: number };
  maxHealth?: number;
}

type State = 'asleep' | 'hover' | 'toll' | 'aim' | 'lock' | 'drop' | 'stunned' | 'rise';

// Jefa de la Torre del Silencio: flota fuera de alcance, lanza anillos de notas y se deja caer sobre Finn
export class Tanira extends Enemy {
  readonly displayName = 'Tañira, la Campana Hueca';

  private readonly target: { x: number; y: number };
  private mode: State = 'asleep';
  private modeEndsAt = 0;
  private attackCount = 0;
  private ringsLeft = 0;
  private dropsLeft = 0;
  private enraged = false;

  constructor(scene: Phaser.Scene, x: number, y: number, options: TaniraOptions) {
    Tanira.createTextures(scene);
    super(scene, x, y, Tanira.textureKey('left'), {
      maxHealth: options.maxHealth ?? DEFAULT_MAX_HEALTH,
      particleColor: PARTICLE_COLOR,
      body: { width: BODY_WIDTH, height: BODY_HEIGHT },
      knockbackSpeed: 0,
      deathFadeMs: DEATH_FADE_MS,
      respawns: false,
      showHealthBar: false,
    });
    this.target = options.target;
    this.body.setAllowGravity(false);
  }

  private static textureKey(pose: TaniraPose): string {
    return `tanira-${pose}`;
  }

  private static createTextures(scene: Phaser.Scene): void {
    for (const pose of Object.keys(TANIRA_POSES) as TaniraPose[]) {
      const key = Tanira.textureKey(pose);
      if (scene.textures.exists(key)) continue;
      const texture = scene.textures.createCanvas(key, FRAME, FRAME)!;
      const ctx = texture.getContext();
      paintTanira(pose).forEach((row, y) =>
        row.forEach((color, x) => {
          if (!color) return;
          ctx.fillStyle = color;
          ctx.fillRect(x * PIXEL, y * PIXEL, PIXEL, PIXEL);
        }),
      );
      texture.refresh();
    }
  }

  get isStunned(): boolean {
    return this.mode === 'stunned';
  }

  takeDamage(amount: number, fromX: number): void {
    super.takeDamage(this.isStunned ? amount * STUN_DAMAGE_MULTIPLIER : amount, fromX);
  }

  protected updateBehavior(time: number): void {
    const phase = this.enraged ? PHASES.enraged : PHASES.normal;
    const swing: TaniraPose = Math.floor(time / BEAT_MS) % 2 === 0 ? 'left' : 'right';

    switch (this.mode) {
      case 'asleep':
        this.setVelocity(0, 0);
        if (Math.hypot(this.target.x - this.x, this.target.y - this.y) <= AGGRO_RANGE) this.wakeUp(time);
        break;

      case 'hover':
        this.pose(swing);
        this.moveTo(this.target.x, HOVER_SPEED);
        if (time < this.modeEndsAt) break;
        if (ATTACKS[this.attackCount++ % ATTACKS.length] === 'toll') {
          this.ringsLeft = phase.rings;
          this.setMode('toll', time + BEAT_MS);
        } else {
          this.dropsLeft = phase.drops;
          this.setMode('aim', time + BEAT_MS * phase.aimBeats);
        }
        break;

      case 'toll':
        // Un pulso de aviso y luego un anillo por pulso, cada uno girado para que los huecos cambien
        this.setVelocity(0, 0);
        this.pose('toll');
        this.blink(time);
        if (time < this.modeEndsAt) break;
        this.clearTint();
        this.emit(TaniraEvents.TOLL, this.ring(phase.notes, this.ringsLeft % 2 === 0 ? 0 : 0.5));
        this.ringsLeft--;
        if (this.ringsLeft > 0) this.modeEndsAt += BEAT_MS;
        else this.setMode('hover', time + BEAT_MS * phase.hoverBeats);
        break;

      case 'aim':
        this.pose(swing);
        this.moveTo(this.target.x, AIM_SPEED);
        if (time < this.modeEndsAt) break;
        this.setMode('lock', time + BEAT_MS);
        this.emit(TaniraEvents.LOCKED, this.x, this.y);
        break;

      case 'lock':
        this.setVelocity(0, 0);
        this.pose('drop');
        this.blink(time);
        if (time < this.modeEndsAt) break;
        this.clearTint();
        this.setMode('drop', 0);
        break;

      case 'drop':
        this.setVelocity(0, DROP_SPEED);
        // Sin tiempo límite: siempre acaba en el suelo, aunque el juego vaya lento
        if (!this.body.blocked.down) break;
        this.setVelocity(0, 0);
        this.emit(TaniraEvents.LANDED, this.waves());
        this.dropsLeft--;
        // En la segunda fase rebota una vez antes de quedar aturdida
        if (this.dropsLeft > 0) this.setMode('rise', 0);
        else this.setMode('stunned', time + BEAT_MS * STUN_BEATS);
        break;

      case 'stunned':
        this.setVelocity(0, 0);
        this.pose('stunned');
        if (time >= this.modeEndsAt) this.setMode('rise', 0);
        break;

      case 'rise':
        this.pose(swing);
        this.setVelocity(0, -RISE_SPEED * (this.dropsLeft > 0 ? 2 : 1));
        if (this.y > this.spawnY && !this.body.blocked.up) break;
        if (this.dropsLeft > 0) this.setMode('aim', time + BEAT_MS);
        else this.setMode('hover', time + BEAT_MS * phase.hoverBeats);
        break;
    }
  }

  protected onHurt(): void {
    if (this.mode === 'asleep') this.wakeUp(this.scene.time.now);
    if (!this.enraged && this.healthRatio <= ENRAGE_HEALTH_RATIO) {
      this.enraged = true;
      this.emit(TaniraEvents.ENRAGED);
    }
  }

  protected onDeath(): void {
    this.pose('stunned');
  }

  private wakeUp(time: number): void {
    this.setMode('hover', time + BEAT_MS * 4);
    this.emit(TaniraEvents.AWAKENED);
  }

  // Se desplaza hacia targetX sin salirse de su zona y recupera su altura
  private moveTo(targetX: number, speed: number): void {
    const x = Phaser.Math.Clamp(targetX, this.spawnX - LEASH, this.spawnX + LEASH);
    this.setVelocity(Phaser.Math.Clamp((x - this.x) * 4, -speed, speed), (this.spawnY - this.y) * 4);
  }

  private ring(notes: number, offset: number): ProjectileShot[] {
    return Array.from({ length: notes }, (_, i) => {
      const angle = ((i + offset) / notes) * Math.PI * 2;
      return { x: this.x, y: this.y, velocityX: Math.cos(angle) * NOTE_SPEED, velocityY: Math.sin(angle) * NOTE_SPEED };
    });
  }

  private waves(): ProjectileShot[] {
    return [-1, 1].map((side) => ({ x: this.x + side * 40, y: this.body.bottom - 12, velocityX: side * WAVE_SPEED, velocityY: 0 }));
  }

  private blink(time: number): void {
    if (Math.floor(time / BLINK_MS) % 2 === 0) this.setTint(0xe6d0ff);
    else this.clearTint();
  }

  private pose(pose: TaniraPose): void {
    const key = Tanira.textureKey(pose);
    if (this.texture.key !== key) this.setTexture(key);
  }

  private setMode(mode: State, endsAt: number): void {
    this.mode = mode;
    this.modeEndsAt = endsAt;
  }
}
