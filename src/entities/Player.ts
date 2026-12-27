import Phaser from 'phaser';
import { PLAYER_SHEET, PLAYER_ANIMS } from '../config/assets';
import type { JakeAbility } from '../config/abilities';

// Tamaño del cuerpo de colisión (el frame del spritesheet es mayor; ver applyBodySize)
const BODY_WIDTH = 24;
const BODY_HEIGHT = 40;

const MOVE_SPEED = 220;
const JUMP_VELOCITY = -480;
const DOUBLE_JUMP_VELOCITY = -420;
// Saltos totales antes de tocar el suelo (1 desde el suelo + 1 en el aire)
const MAX_JUMPS = 2;
// Al soltar el salto mientras sube, la velocidad vertical se multiplica por este factor (salto variable)
const JUMP_CUT_FACTOR = 0.45;

const DASH_SPEED = 600;
const DASH_DURATION_MS = 150;
const DASH_COOLDOWN_MS = 600;
const DASH_TINT = 0xfff176;

// Velocidad máxima de caída mientras se desliza por una pared
const WALL_SLIDE_MAX_FALL_SPEED = 90;
const WALL_JUMP_VELOCITY_X = 280;
const WALL_JUMP_VELOCITY_Y = -460;
// Tras un wall jump se ignora el input horizontal un instante; si no, mantener la tecla hacia la pared
// anularía el impulso en el mismo frame y el jugador se quedaría pegado
const WALL_JUMP_INPUT_LOCK_MS = 160;

const ATTACK_WIDTH = 40;
const ATTACK_HEIGHT = 32;
const ATTACK_DURATION_MS = 100;
const ATTACK_COOLDOWN_MS = 300;
const ATTACK_DAMAGE = 1;
const ATTACK_COLOR = 0xffffff;

// Vida máxima inicial; los corazones la suben
export const BASE_MAX_HEALTH = 5;
// Al caer en lava y volver a suelo firme, un instante sin control para no volver a caer por inercia
const RESCUE_INPUT_LOCK_MS = 400;
// Tras recibir daño: invulnerabilidad temporal (iframes) con parpadeo
const INVULNERABLE_MS = 1000;
const BLINK_INTERVAL_MS = 80;
// Retroceso al recibir daño; durante KNOCKBACK_LOCK_MS el jugador no controla el movimiento horizontal
const KNOCKBACK_VELOCITY_X = 260;
const KNOCKBACK_VELOCITY_Y = -260;
const KNOCKBACK_LOCK_MS = 250;
const HURT_TINT = 0xff5252;

// Velocidad de caída mínima para que el aterrizaje cuente como "fuerte" (y levante polvo)
const HARD_LANDING_FALL_SPEED = 250;

// Jake Ala Delta: tras gastar los dos saltos, mantener el salto limita la caída y deja moverse algo más despacio
const GLIDE_MAX_FALL_SPEED = 70;
const GLIDE_MOVE_SPEED = 180;

// Jake Gancho: el brazo de Jake se estira hasta el anclaje (fase "extend") y luego tira de Finn ("pull")
const GRAPPLE_EXTEND_SPEED = 1600; // px/s a los que se estira el brazo
const GRAPPLE_MIN_EXTEND_MS = 60;
const GRAPPLE_PULL_SPEED = 720;
// Distancia al anclaje a la que se considera que ha llegado
const GRAPPLE_ARRIVE_DISTANCE = 18;
// Tope de duración del tirón, por si algo impide llegar
const GRAPPLE_MAX_PULL_MS = 800;
// Si durante este tiempo no se acerca al anclaje (una pared en medio), se suelta en vez de quedarse atascado
const GRAPPLE_STUCK_MS = 90;
// Impulso de salida al soltarse (estilo aguja de Hornet): hacia delante y un poco hacia arriba
const GRAPPLE_EXIT_VELOCITY_X = 200;
const GRAPPLE_EXIT_VELOCITY_Y = -380;
// Durante este tiempo tras soltarse no se lee el input horizontal: si no, soltar las teclas frenaría el impulso en seco
const GRAPPLE_EXIT_INPUT_LOCK_MS = 150;
const GRAPPLE_COOLDOWN_MS = 350;

// Golpe resonante: S + ataque en el aire. Cae recto; al aterrizar golpea alrededor y rompe suelos agrietados
const SLAM_SPEED = 720;
const SLAM_TINT = 0xd1b3ff;

// Eventos que emite el Player para que la escena / HUD reaccionen sin que el Player los conozca
export const PlayerEvents = {
  HEALTH_CHANGED: 'player-health-changed', // (health: number, maxHealth: number)
  JUMPED: 'player-jumped', // (kind: JumpKind)
  LANDED: 'player-landed',
  DASHED: 'player-dashed',
  ATTACKED: 'player-attacked',
  DAMAGED: 'player-damaged',
  DIED: 'player-died',
  SLAM_STARTED: 'player-slam-started',
  SLAM_LANDED: 'player-slam-landed',
  GLIDE_STARTED: 'player-glide-started',
  GLIDE_ENDED: 'player-glide-ended',
  GRAPPLE_FIRED: 'player-grapple-fired', // (targetX: number, targetY: number)
  GRAPPLE_ATTACHED: 'player-grapple-attached', // (targetX: number, targetY: number)
  GRAPPLE_RELEASED: 'player-grapple-released', // (withExitBoost: boolean)
} as const;

export type JumpKind = 'ground' | 'air' | 'wall';

// Cualquier cosa con posición sirve como anclaje: el Player no sabe de Tiled ni de cómo se dibuja
export interface GrappleTarget {
  readonly x: number;
  readonly y: number;
}

// Estado del gancho para quien lo dibuja: hacia dónde va y cuánto se ha estirado (0..1; 1 = enganchado)
export interface GrappleState {
  targetX: number;
  targetY: number;
  extension: number;
}

interface ActiveGrapple {
  target: GrappleTarget;
  phase: 'extend' | 'pull';
  startTime: number;
  extendMs: number;
  pullStartTime: number;
  // Detección de atascos: la menor distancia alcanzada y desde cuándo no mejora
  closestDistance: number;
  noProgressSince: number;
}

type Direction = -1 | 1;

interface PlayerKeys {
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  jump: Phaser.Input.Keyboard.Key;
  dash: Phaser.Input.Keyboard.Key;
  attack: Phaser.Input.Keyboard.Key;
  grapple: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
}

// Finn el Humano. Su aspecto sale de PLAYER_SHEET / PLAYER_ANIMATIONS (config/assets.ts)
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly attackDamage = ATTACK_DAMAGE;

  private keys: PlayerKeys;

  private currentMaxHealth: number;
  private currentHealth: number;
  private invulnerableUntil = 0;
  private hurtUntil = 0;
  private isDead = false;

  private jumpsRemaining = MAX_JUMPS;
  private wasOnGround = false;
  // Velocidad de caída del último frame en el aire (al aterrizar la velocidad ya vale 0)
  private fallSpeed = 0;
  // Un solo dash por cada vez que está en el aire; se recarga al tocar el suelo o una pared
  private hasAirDash = true;
  private isDashing = false;
  private dashEndTime = 0;
  private nextDashTime = 0;

  // Pared en contacto estando en el aire: -1 izquierda, 1 derecha, 0 ninguna
  private wallDirection: -1 | 0 | 1 = 0;
  private isWallSliding = false;
  private horizontalInputLockedUntil = 0;

  private attackHitbox: Phaser.GameObjects.Rectangle;
  private isAttacking = false;
  private attackEndTime = 0;
  private nextAttackTime = 0;
  private attackDirection: Direction = 1;
  // Objetivos ya golpeados en el ataque actual: cada golpe hace daño una sola vez
  private hitTargets = new Set<Phaser.GameObjects.GameObject>();

  // Habilidades de Jake desbloqueadas. Las decide la escena (a partir del estado del mundo):
  // el Player solo sabe si puede usarlas
  private abilities = new Set<JakeAbility>();
  private gliding = false;
  private isSlamming = false;
  // Anclaje al que apuntaría el gancho ahora mismo; lo elige la escena, que conoce el mapa
  private grappleTarget: GrappleTarget | null = null;
  private grapple: ActiveGrapple | null = null;
  private nextGrappleTime = 0;

  // health: vida inicial (al cambiar de zona se conserva la que tenía; por defecto, la máxima)
  constructor(scene: Phaser.Scene, x: number, y: number, health?: number, maxHealth = BASE_MAX_HEALTH) {
    super(scene, x, y, PLAYER_SHEET.key);
    this.currentMaxHealth = maxHealth;
    this.currentHealth = Phaser.Math.Clamp(health ?? maxHealth, 1, maxHealth);

    // Registrar el sprite en la escena (render + update) y en el motor de físicas
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.applyBodySize();
    this.setCollideWorldBounds(true);
    this.play(PLAYER_ANIMS.idle);

    // Zona de impacto visible: solo se muestra mientras dura el ataque
    this.attackHitbox = scene.add
      .rectangle(0, 0, ATTACK_WIDTH, ATTACK_HEIGHT, ATTACK_COLOR, 0.45)
      .setVisible(false);

    const keyboard = scene.input.keyboard!;
    const { A, D, S, SPACE, SHIFT, J, K } = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      left: keyboard.addKey(A),
      right: keyboard.addKey(D),
      jump: keyboard.addKey(SPACE),
      dash: keyboard.addKey(SHIFT),
      attack: keyboard.addKey(J),
      grapple: keyboard.addKey(K),
      down: keyboard.addKey(S),
    };
  }

  // El body no mide lo que el frame: se ajusta al personaje y se centra en el frame.
  // Centrado, su centro coincide con (x, y) del sprite, así que spawns, hitbox de ataque y efectos
  // siguen usando x/y igual que antes; y como el margen es simétrico, setFlipX no desplaza el body
  private applyBodySize(): void {
    this.body.setSize(BODY_WIDTH, BODY_HEIGHT, false);
    this.body.setOffset((this.width - BODY_WIDTH) / 2, (this.height - BODY_HEIGHT) / 2);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (!this.isDead) this.updateControls(time);
    this.updateAnimation(time);
  }

  private updateControls(time: number): void {
    // Leer las pulsaciones una vez por frame, siempre: JustDown/JustUp se "consumen" al consultarlos,
    // así una pulsación hecha durante el dash no se dispara de golpe cuando termina
    const jumpPressed = Phaser.Input.Keyboard.JustDown(this.keys.jump);
    const jumpReleased = Phaser.Input.Keyboard.JustUp(this.keys.jump);
    const dashPressed = Phaser.Input.Keyboard.JustDown(this.keys.dash);
    const attackPressed = Phaser.Input.Keyboard.JustDown(this.keys.attack);
    const grapplePressed = Phaser.Input.Keyboard.JustDown(this.keys.grapple);

    this.updateGroundState();
    this.updateAttack(time);
    this.updateDamageFeedback(time);

    if (this.grapple) {
      // Mientras Jake tira de Finn, el gancho manda: solo se puede soltar saltando
      this.updateGrapple(time, jumpPressed);
      return;
    }

    if (this.isSlamming) {
      this.updateSlam();
      return;
    }

    if (this.isDashing) {
      // Durante el dash el jugador no controla nada: el dash manda sobre el movimiento y el salto
      if (time >= this.dashEndTime) this.endDash();
      return;
    }

    if (attackPressed && this.keys.down.isDown && this.hasAbility('slam') && !this.isOnGround() && time >= this.hurtUntil) {
      this.startSlam();
      return;
    }

    if (grapplePressed && this.canGrapple(time)) {
      this.startGrapple(time);
      return;
    }

    if (dashPressed && this.canDash(time)) {
      this.startDash(time);
      return;
    }

    if (time >= this.horizontalInputLockedUntil) this.handleHorizontalMovement();
    this.updateWallSlide();
    this.handleJump(time, jumpPressed, jumpReleased);
    this.updateGlide(time);

    if (attackPressed && time >= this.nextAttackTime) this.startAttack(time);
  }

  // Zona de impacto actual en coordenadas del mundo, o null si no está atacando
  getAttackHitbox(): Phaser.Geom.Rectangle | null {
    if (!this.isAttacking) return null;

    const centerX = this.x + this.attackDirection * (BODY_WIDTH / 2 + ATTACK_WIDTH / 2);
    return new Phaser.Geom.Rectangle(
      centerX - ATTACK_WIDTH / 2,
      this.y - ATTACK_HEIGHT / 2,
      ATTACK_WIDTH,
      ATTACK_HEIGHT,
    );
  }

  // Devuelve true si el objetivo aún no había sido golpeado en este ataque (y lo marca como golpeado)
  registerHit(target: Phaser.GameObjects.GameObject): boolean {
    if (this.hitTargets.has(target)) return false;
    this.hitTargets.add(target);
    return true;
  }

  get health(): number {
    return this.currentHealth;
  }

  // Lado de la pared por la que se está deslizando (-1 izquierda, 1 derecha) o 0 si no se desliza
  get wallSlideDirection(): -1 | 0 | 1 {
    return this.isWallSliding ? this.wallDirection : 0;
  }

  // ── Habilidades de Jake (API para la escena) ──

  unlockAbility(ability: JakeAbility): void {
    this.abilities.add(ability);
  }

  hasAbility(ability: JakeAbility): boolean {
    return this.abilities.has(ability);
  }

  get isGliding(): boolean {
    return this.gliding;
  }

  get isGrappling(): boolean {
    return this.grapple !== null;
  }

  // Si ahora mismo podría lanzar el gancho (sin contar si hay anclaje): para resaltar el objetivo
  get canAimGrapple(): boolean {
    return this.hasAbility('grapple') && !this.isDead && this.active && !this.grapple && !this.isDashing;
  }

  setGrappleTarget(target: GrappleTarget | null): void {
    this.grappleTarget = target;
  }

  get grappleState(): GrappleState | null {
    const grapple = this.grapple;
    if (!grapple) return null;

    const extension =
      grapple.phase === 'pull' ? 1 : Math.min(1, (this.scene.time.now - grapple.startTime) / grapple.extendMs);
    return { targetX: grapple.target.x, targetY: grapple.target.y, extension };
  }

  get maxHealth(): number {
    return this.currentMaxHealth;
  }

  // Corazón: un punto más de vida máxima, y la vida se rellena
  increaseMaxHealth(): void {
    if (this.isDead) return;
    this.currentMaxHealth++;
    this.restoreHealth();
  }

  // Devuelve a Finn a suelo firme (p. ej. tras caer en lava), cortando cualquier movimiento en curso
  rescueTo(x: number, y: number): void {
    const time = this.scene.time.now;
    if (this.isDashing) this.endDash();
    this.endSlam();
    this.isWallSliding = false;
    this.endGlide();
    this.cancelGrapple(time);
    this.body.reset(x, y);
    this.fallSpeed = 0;
    this.horizontalInputLockedUntil = time + RESCUE_INPUT_LOCK_MS;
  }

  // Recupera toda la vida (puntos de descanso)
  restoreHealth(): void {
    if (this.isDead) return;
    this.currentHealth = this.maxHealth;
    this.emit(PlayerEvents.HEALTH_CHANGED, this.currentHealth, this.maxHealth);
  }

  // fromX: posición X de quien hace daño, para empujar al jugador en sentido contrario
  takeDamage(amount: number, fromX: number): void {
    const time = this.scene.time.now;
    // !active: congelado por la escena (p. ej. cruzando una puerta)
    if (this.isDead || !this.active || time < this.invulnerableUntil) return;

    this.currentHealth = Math.max(0, this.currentHealth - amount);
    this.emit(PlayerEvents.HEALTH_CHANGED, this.currentHealth, this.maxHealth);

    if (this.currentHealth === 0) {
      this.die();
      return;
    }

    this.emit(PlayerEvents.DAMAGED);

    // El golpe interrumpe dash, wall slide, planeo y gancho: el retroceso manda sobre cualquier otro movimiento
    if (this.isDashing) this.endDash();
    this.endSlam();
    this.isWallSliding = false;
    this.endGlide();
    this.cancelGrapple(time);

    const away = this.x >= fromX ? 1 : -1;
    this.setVelocity(away * KNOCKBACK_VELOCITY_X, KNOCKBACK_VELOCITY_Y);
    this.setTint(HURT_TINT);

    this.invulnerableUntil = time + INVULNERABLE_MS;
    this.hurtUntil = time + KNOCKBACK_LOCK_MS;
    this.horizontalInputLockedUntil = Math.max(this.horizontalInputLockedUntil, this.hurtUntil);
  }

  destroy(fromScene?: boolean): void {
    this.attackHitbox.destroy();
    super.destroy(fromScene);
  }

  private isOnGround(): boolean {
    return this.body.blocked.down || this.body.touching.down;
  }

  private updateGroundState(): void {
    const onGround = this.isOnGround();
    if (onGround && !this.wasOnGround && this.fallSpeed >= HARD_LANDING_FALL_SPEED) {
      this.emit(PlayerEvents.LANDED);
    }
    this.fallSpeed = onGround ? 0 : this.body.velocity.y;
    this.wasOnGround = onGround;

    if (onGround && this.body.velocity.y >= 0) {
      // En el suelo (y no en el frame en que acaba de despegar): se recargan saltos y dash aéreo
      this.jumpsRemaining = MAX_JUMPS;
      this.hasAirDash = true;
    } else if (!this.isOnGround() && this.jumpsRemaining === MAX_JUMPS) {
      // Se cayó de un borde sin saltar: pierde el salto "de suelo" y solo le queda el del aire
      this.jumpsRemaining = MAX_JUMPS - 1;
    }
  }

  private handleHorizontalMovement(): void {
    const { left, right } = this.keys;
    const speed = this.gliding ? GLIDE_MOVE_SPEED : MOVE_SPEED;

    if (left.isDown && !right.isDown) {
      this.setVelocityX(-speed);
      this.setFlipX(true);
    } else if (right.isDown && !left.isDown) {
      this.setVelocityX(speed);
      this.setFlipX(false);
    } else {
      this.setVelocityX(0);
    }
  }

  private getWallDirection(): -1 | 0 | 1 {
    if (this.isOnGround()) return 0;
    // blocked = bordes del mundo / tiles, touching = otros cuerpos (nuestras paredes estáticas)
    if (this.body.blocked.left || this.body.touching.left) return -1;
    if (this.body.blocked.right || this.body.touching.right) return 1;
    return 0;
  }

  private updateWallSlide(): void {
    this.wallDirection = this.getWallDirection();

    const pressingIntoWall =
      (this.wallDirection === -1 && this.keys.left.isDown) ||
      (this.wallDirection === 1 && this.keys.right.isDown);

    // Solo se desliza al caer: si aún sube pegado a la pared, el salto sigue su curso
    this.isWallSliding = pressingIntoWall && this.body.velocity.y > 0;
    if (!this.isWallSliding) return;

    this.setVelocityY(Math.min(this.body.velocity.y, WALL_SLIDE_MAX_FALL_SPEED));
    // Mira hacia fuera de la pared: así el dash y el ataque salen hacia el lado libre
    this.setFlipX(this.wallDirection === 1);
    // Agarrarse a una pared recarga el salto aéreo y el dash
    this.jumpsRemaining = MAX_JUMPS - 1;
    this.hasAirDash = true;
  }

  private handleJump(time: number, jumpPressed: boolean, jumpReleased: boolean): void {
    if (jumpPressed) {
      // El wall jump tiene prioridad sobre el doble salto cuando hay una pared al lado
      if (this.wallDirection !== 0) {
        this.wallJump(time, this.wallDirection);
      } else if (this.jumpsRemaining > 0) {
        const isGroundJump = this.jumpsRemaining === MAX_JUMPS;
        this.setVelocityY(isGroundJump ? JUMP_VELOCITY : DOUBLE_JUMP_VELOCITY);
        this.jumpsRemaining--;
        this.emit(PlayerEvents.JUMPED, isGroundJump ? 'ground' : 'air');
      }
    }

    // Salto variable: si sueltas la tecla mientras subes, el salto se corta
    if (jumpReleased && this.body.velocity.y < 0) {
      this.setVelocityY(this.body.velocity.y * JUMP_CUT_FACTOR);
    }
  }

  private wallJump(time: number, wallDirection: Direction): void {
    const away = -wallDirection;
    this.setVelocity(away * WALL_JUMP_VELOCITY_X, WALL_JUMP_VELOCITY_Y);
    this.setFlipX(away === -1);
    this.isWallSliding = false;
    this.horizontalInputLockedUntil = time + WALL_JUMP_INPUT_LOCK_MS;
    // Tras saltar de la pared aún queda el salto aéreo
    this.jumpsRemaining = MAX_JUMPS - 1;
    this.emit(PlayerEvents.JUMPED, 'wall');
  }

  private canDash(time: number): boolean {
    if (time < this.nextDashTime || time < this.hurtUntil) return false;
    return this.isOnGround() || this.hasAirDash;
  }

  private startDash(time: number): void {
    this.endGlide();
    this.isDashing = true;
    this.isWallSliding = false;
    this.dashEndTime = time + DASH_DURATION_MS;
    this.nextDashTime = time + DASH_DURATION_MS + DASH_COOLDOWN_MS;
    if (!this.isOnGround()) this.hasAirDash = false;

    const direction = this.flipX ? -1 : 1;
    this.body.setAllowGravity(false);
    this.setVelocity(DASH_SPEED * direction, 0);
    this.setTint(DASH_TINT);
    this.emit(PlayerEvents.DASHED);
  }

  private endDash(): void {
    this.isDashing = false;
    this.body.setAllowGravity(true);
    // Sin inercia del dash: el jugador recupera el control limpio y empieza a caer desde 0
    this.setVelocity(0, 0);
    this.clearTint();
  }

  private startAttack(time: number): void {
    this.isAttacking = true;
    this.attackEndTime = time + ATTACK_DURATION_MS;
    this.nextAttackTime = time + ATTACK_COOLDOWN_MS;
    // La dirección se fija al empezar: girarse a mitad del golpe no mueve la zona de impacto
    this.attackDirection = this.flipX ? -1 : 1;
    this.hitTargets.clear();
    this.attackHitbox.setVisible(true);
    this.updateAttack(time);
    this.emit(PlayerEvents.ATTACKED);
  }

  private updateAttack(time: number): void {
    if (!this.isAttacking) return;

    if (time >= this.attackEndTime) {
      this.isAttacking = false;
      this.attackHitbox.setVisible(false);
      return;
    }

    // La zona de impacto acompaña al jugador mientras dura el ataque
    const hitbox = this.getAttackHitbox()!;
    this.attackHitbox.setPosition(hitbox.centerX, hitbox.centerY);
  }

  // ───────────────────────────── Golpe resonante ─────────────────────────────

  private startSlam(): void {
    this.endGlide();
    this.isWallSliding = false;
    this.isSlamming = true;
    this.setVelocity(0, SLAM_SPEED);
    this.setTint(SLAM_TINT);
    this.emit(PlayerEvents.SLAM_STARTED);
  }

  private updateSlam(): void {
    if (!this.isOnGround()) {
      this.setVelocity(0, SLAM_SPEED);
      return;
    }
    this.endSlam();
    this.emit(PlayerEvents.SLAM_LANDED);
  }

  private endSlam(): void {
    if (!this.isSlamming) return;
    this.isSlamming = false;
    this.clearTint();
  }

  // ───────────────────────────── Jake Ala Delta ─────────────────────────────

  // Se planea en el aire, sin saltos restantes y manteniendo el salto. Empieza al caer (no mientras
  // aún sube por el doble salto) y se corta en cuanto deja de cumplirse cualquiera de las condiciones
  private updateGlide(time: number): void {
    const canGlide =
      this.hasAbility('glider') &&
      !this.isOnGround() &&
      this.jumpsRemaining === 0 &&
      !this.isWallSliding &&
      this.keys.jump.isDown &&
      time >= this.hurtUntil;

    if (!this.gliding) {
      if (!canGlide || this.body.velocity.y <= 0) return;
      this.gliding = true;
      this.emit(PlayerEvents.GLIDE_STARTED);
    } else if (!canGlide) {
      this.endGlide();
      return;
    }

    this.setVelocityY(Math.min(this.body.velocity.y, GLIDE_MAX_FALL_SPEED));
  }

  private endGlide(): void {
    if (!this.gliding) return;
    this.gliding = false;
    this.emit(PlayerEvents.GLIDE_ENDED);
  }

  // ───────────────────────────── Jake Gancho ─────────────────────────────

  private canGrapple(time: number): boolean {
    return this.canAimGrapple && this.grappleTarget !== null && time >= this.nextGrappleTime && time >= this.hurtUntil;
  }

  private startGrapple(time: number): void {
    const target = this.grappleTarget!;
    const distance = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);

    this.endGlide();
    this.isWallSliding = false;
    this.grapple = {
      target,
      phase: 'extend',
      startTime: time,
      extendMs: Math.max(GRAPPLE_MIN_EXTEND_MS, (distance / GRAPPLE_EXTEND_SPEED) * 1000),
      pullStartTime: 0,
      closestDistance: distance,
      noProgressSince: time,
    };

    // Mientras el brazo se estira, Finn se queda suspendido: sin gravedad y quieto
    this.body.setAllowGravity(false);
    this.setVelocity(0, 0);
    if (Math.abs(target.x - this.x) > 1) this.setFlipX(target.x < this.x);
    this.emit(PlayerEvents.GRAPPLE_FIRED, target.x, target.y);
  }

  private updateGrapple(time: number, jumpPressed: boolean): void {
    const grapple = this.grapple!;

    if (grapple.phase === 'extend') {
      if (time - grapple.startTime < grapple.extendMs) return;
      grapple.phase = 'pull';
      grapple.pullStartTime = time;
      grapple.noProgressSince = time;
      this.emit(PlayerEvents.GRAPPLE_ATTACHED, grapple.target.x, grapple.target.y);
    }

    // Saltar durante el tirón suelta el gancho antes de llegar, con el mismo impulso de salida
    if (jumpPressed) {
      this.releaseGrapple(time, true);
      return;
    }

    const dx = grapple.target.x - this.x;
    const dy = grapple.target.y - this.y;
    const distance = Math.hypot(dx, dy);

    if (distance <= GRAPPLE_ARRIVE_DISTANCE || time - grapple.pullStartTime >= GRAPPLE_MAX_PULL_MS) {
      this.releaseGrapple(time, true);
      return;
    }

    // Las colisiones siguen activas durante el tirón: si una pared no le deja acercarse, se suelta
    if (distance < grapple.closestDistance - 1) {
      grapple.closestDistance = distance;
      grapple.noProgressSince = time;
    } else if (time - grapple.noProgressSince >= GRAPPLE_STUCK_MS) {
      this.releaseGrapple(time, false);
      return;
    }

    this.setVelocity((dx / distance) * GRAPPLE_PULL_SPEED, (dy / distance) * GRAPPLE_PULL_SPEED);
  }

  // withExitBoost: al llegar o al soltarse saltando sale despedido; si se atasca, solo recupera la gravedad
  private releaseGrapple(time: number, withExitBoost: boolean): void {
    const grapple = this.grapple;
    if (!grapple) return;

    this.grapple = null;
    this.body.setAllowGravity(true);
    this.nextGrappleTime = time + GRAPPLE_COOLDOWN_MS;

    if (withExitBoost) {
      const dx = grapple.target.x - this.x;
      // Hacia el lado al que iba; si el tirón era casi vertical, hacia donde mira
      const direction = Math.abs(dx) > 8 ? Math.sign(dx) : this.flipX ? -1 : 1;
      this.setVelocity(direction * GRAPPLE_EXIT_VELOCITY_X, GRAPPLE_EXIT_VELOCITY_Y);
      this.horizontalInputLockedUntil = Math.max(this.horizontalInputLockedUntil, time + GRAPPLE_EXIT_INPUT_LOCK_MS);
      // Engancharse recarga el salto aéreo y el dash, como agarrarse a una pared
      this.jumpsRemaining = Math.max(this.jumpsRemaining, MAX_JUMPS - 1);
      this.hasAirDash = true;
    } else {
      this.setVelocity(0, 0);
    }

    this.emit(PlayerEvents.GRAPPLE_RELEASED, withExitBoost);
  }

  // Corta el gancho sin impulso (golpe, muerte): el retroceso o la caída mandan
  private cancelGrapple(time: number): void {
    if (!this.grapple) return;
    this.grapple = null;
    this.body.setAllowGravity(true);
    this.nextGrappleTime = time + GRAPPLE_COOLDOWN_MS;
    this.emit(PlayerEvents.GRAPPLE_RELEASED, false);
  }

  // Solo lee el estado, no lo cambia: las animaciones nunca alteran la física ni el control
  private updateAnimation(time: number): void {
    const key = this.pickAnimation(time);
    // Comparar con la animación actual (y no usar play(key, true)): una animación sin bucle que ya
    // terminó deja de estar "playing" y play(key, true) la reiniciaría cada frame
    if (this.anims.currentAnim?.key !== key) this.play(key);
  }

  private pickAnimation(time: number): string {
    if (this.isDead || time < this.hurtUntil) return PLAYER_ANIMS.hurt;
    if (this.isDashing) return PLAYER_ANIMS.dash;
    if (this.isSlamming) return PLAYER_ANIMS.fall;
    // Con el gancho, Finn va estirado como en el salto; planeando cuelga del ala como al caer
    if (this.grapple) return PLAYER_ANIMS.jump;
    if (this.isAttacking) return PLAYER_ANIMS.attack;
    if (!this.isOnGround()) return this.body.velocity.y < 0 ? PLAYER_ANIMS.jump : PLAYER_ANIMS.fall;
    return this.body.velocity.x !== 0 ? PLAYER_ANIMS.run : PLAYER_ANIMS.idle;
  }

  private updateDamageFeedback(time: number): void {
    // Parpadeo mientras dura la invulnerabilidad
    if (time < this.invulnerableUntil) {
      this.setAlpha(Math.floor(time / BLINK_INTERVAL_MS) % 2 === 0 ? 0.3 : 1);
    } else {
      this.setAlpha(1);
    }

    if (this.hurtUntil !== 0 && time >= this.hurtUntil) {
      this.hurtUntil = 0;
      this.clearTint();
    }
  }

  private die(): void {
    this.isDead = true;
    this.isWallSliding = false;
    this.endGlide();
    this.cancelGrapple(this.scene.time.now);
    if (this.isDashing) this.endDash();
    this.endSlam();
    this.isAttacking = false;
    this.attackHitbox.setVisible(false);
    this.setVelocityX(0);
    this.setAlpha(1);
    this.setTint(HURT_TINT);
    this.emit(PlayerEvents.DIED);
  }
}
