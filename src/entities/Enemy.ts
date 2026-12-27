import Phaser from 'phaser';

// Al recibir un golpe: retroceso y parpadeo blanco durante HURT_MS (el comportamiento se pausa)
const DEFAULT_KNOCKBACK_SPEED = 160;
const HURT_MS = 150;
const DEFAULT_DEATH_FADE_MS = 250;
const RESPAWN_DELAY_MS = 2000;

const HEALTH_BAR_WIDTH = 32;
const HEALTH_BAR_HEIGHT = 4;

// Eventos comunes a todos los enemigos, para que la escena / HUD reaccionen sin que el enemigo los conozca
export const EnemyEvents = {
  HEALTH_CHANGED: 'enemy-health-changed', // (health: number, maxHealth: number)
  DIED: 'enemy-died', // (enemy: Enemy)
} as const;

export interface EnemyConfig {
  maxHealth: number;
  contactDamage?: number;
  // Color de los trozos que suelta al ser destruido
  particleColor: number;
  // Cuerpo de colisión centrado en el frame (como el del Player). Sin valor = tamaño de la textura
  body?: { width: number; height: number };
  // Velocidad del retroceso al recibir un golpe (los jefes apenas se mueven)
  knockbackSpeed?: number;
  // Duración del desvanecimiento al morir (deja tiempo a la animación de caída)
  deathFadeMs?: number;
  // Los enemigos de prueba reaparecen; los jefes no
  respawns?: boolean;
  // Barra de vida pequeña sobre la cabeza; los jefes usan la del HUD
  showHealthBar?: boolean;
}

// Base común de los enemigos: vida, daño recibido, barra de vida, muerte y reaparición.
// Cada subclase solo define su comportamiento en updateBehavior()
export abstract class Enemy extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  // Daño que recibe el jugador al tocarlo
  readonly contactDamage: number;
  readonly particleColor: number;

  protected readonly maxHealth: number;
  protected readonly spawnX: number;
  protected readonly spawnY: number;
  protected health: number;

  private readonly knockbackSpeed: number;
  private readonly deathFadeMs: number;
  private readonly respawns: boolean;
  private hurtUntil = 0;
  private healthBar: { bg: Phaser.GameObjects.Rectangle; fill: Phaser.GameObjects.Rectangle } | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, config: EnemyConfig) {
    super(scene, x, y, texture);

    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setCollideWorldBounds(true);

    if (config.body) {
      // Centrado en el frame: su centro coincide con (x, y), así que los spawns de Tiled siguen valiendo
      // y como el margen es simétrico, setFlipX no desplaza el body
      const { width, height } = config.body;
      this.body.setSize(width, height, false);
      this.body.setOffset((this.width - width) / 2, (this.height - height) / 2);
    }

    this.maxHealth = config.maxHealth;
    this.health = config.maxHealth;
    this.contactDamage = config.contactDamage ?? 1;
    this.particleColor = config.particleColor;
    this.knockbackSpeed = config.knockbackSpeed ?? DEFAULT_KNOCKBACK_SPEED;
    this.deathFadeMs = config.deathFadeMs ?? DEFAULT_DEATH_FADE_MS;
    this.respawns = config.respawns ?? true;
    this.spawnX = x;
    this.spawnY = y;

    if (config.showHealthBar ?? true) {
      this.healthBar = {
        bg: scene.add.rectangle(0, 0, HEALTH_BAR_WIDTH, HEALTH_BAR_HEIGHT, 0x000000, 0.6),
        // Origen a la izquierda: al escalar en X la barra se vacía de derecha a izquierda
        fill: scene.add.rectangle(0, 0, HEALTH_BAR_WIDTH, HEALTH_BAR_HEIGHT, 0xe53935).setOrigin(0, 0.5),
      };
    }
  }

  get isAlive(): boolean {
    return this.health > 0;
  }

  get healthRatio(): number {
    return this.health / this.maxHealth;
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    // Muriendo: solo se reproduce la animación de muerte mientras se desvanece
    if (!this.isAlive) return;

    if (this.hurtUntil !== 0) {
      if (time < this.hurtUntil) {
        this.updateHealthBar();
        return;
      }
      this.hurtUntil = 0;
      this.clearTint();
    }

    this.updateBehavior(time);
    this.updateHealthBar();
  }

  takeDamage(amount: number, fromX: number): void {
    if (!this.isAlive) return;

    this.health = Math.max(0, this.health - amount);
    this.showDamageNumber(amount);
    this.emit(EnemyEvents.HEALTH_CHANGED, this.health, this.maxHealth);

    if (!this.isAlive) {
      this.die();
      return;
    }

    this.onHurt();

    // Retroceso alejándose de quien golpea
    const pushDirection = this.x >= fromX ? 1 : -1;
    this.setVelocityX(pushDirection * this.knockbackSpeed);
    this.setTintFill(0xffffff);
    this.hurtUntil = this.scene.time.now + HURT_MS;
  }

  destroy(fromScene?: boolean): void {
    this.healthBar?.bg.destroy();
    this.healthBar?.fill.destroy();
    super.destroy(fromScene);
  }

  // Comportamiento propio de cada enemigo; no se llama mientras está aturdido por un golpe
  protected abstract updateBehavior(time: number): void;

  // Ganchos opcionales para las subclases
  protected onHurt(): void {}
  protected onDeath(): void {}
  protected onRespawn(): void {}

  // Cambia de animación solo si es otra: play() reiniciaría cada frame una animación sin bucle ya terminada
  protected playAnimation(key: string): void {
    if (this.anims.currentAnim?.key !== key) this.play(key);
  }

  private updateHealthBar(): void {
    if (!this.healthBar) return;
    const y = this.y - this.body.height / 2 - 8;
    this.healthBar.bg.setPosition(this.x, y);
    this.healthBar.fill.setPosition(this.x - HEALTH_BAR_WIDTH / 2, y);
    this.healthBar.fill.setScale(this.healthRatio, 1);
  }

  private setHealthBarVisible(visible: boolean): void {
    this.healthBar?.bg.setVisible(visible);
    this.healthBar?.fill.setVisible(visible);
  }

  private showDamageNumber(amount: number): void {
    const text = this.scene.add
      .text(this.x, this.y - this.body.height / 2, `-${amount}`, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#ffeb3b',
      })
      .setOrigin(0.5);

    this.scene.tweens.add({
      targets: text,
      y: text.y - 24,
      alpha: 0,
      duration: 500,
      onComplete: () => text.destroy(),
    });
  }

  private die(): void {
    // Sin cuerpo activo ya no colisiona ni puede recibir más golpes
    this.body.enable = false;
    this.setVelocity(0, 0);
    this.clearTint();
    this.setHealthBarVisible(false);
    this.onDeath();
    this.emit(EnemyEvents.DIED, this);

    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: this.deathFadeMs,
      onComplete: () => {
        // disableBody(desactivar, ocultar): deja de llamarse preUpdate hasta reaparecer
        this.disableBody(true, true);
        if (this.respawns) this.scene.time.delayedCall(RESPAWN_DELAY_MS, () => this.respawn());
      },
    });
  }

  // Enemigos de prueba: reaparecen para poder seguir practicando
  private respawn(): void {
    this.health = this.maxHealth;
    this.hurtUntil = 0;
    this.setAlpha(1);
    this.clearTint();
    this.enableBody(true, this.spawnX, this.spawnY, true, true);
    this.setHealthBarVisible(true);
    this.emit(EnemyEvents.HEALTH_CHANGED, this.health, this.maxHealth);
    this.onRespawn();
  }
}
