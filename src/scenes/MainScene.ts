import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/constants';
import { TILESET, SFX, isMapKey, type MapKey, type SfxKey } from '../config/assets';
import { SCENES } from '../config/sceneKeys';
import { BASE_MAX_HEALTH, Player, PlayerEvents, type JumpKind } from '../entities/Player';
import { EnemyEvents, type Enemy } from '../entities/Enemy';
import { Dummy } from '../entities/Dummy';
import { Gunter } from '../entities/Gunter';
import { Shooter, ShooterEvents } from '../entities/Shooter';
import { FireSprite } from '../entities/FireSprite';
import { FlameGuard } from '../entities/FlameGuard';
import { IceKing, IceKingEvents } from '../entities/IceKing';
import { Brasalda, BrasaldaEvents } from '../entities/Brasalda';
import { Tanira, TaniraEvents } from '../entities/Tanira';
import { CrackedBlock } from '../world/CrackedBlock';
import type { TrackKey } from '../audio/tracks';
import { Controls, controlLabels, onControlLabels } from '../input/controls';
import { Pad } from '../input/gamepad';
import { Projectile, ProjectilePool, type ProjectileShot } from '../entities/Projectile';
import { Lever } from '../world/Lever';
import { Gate } from '../world/Gate';
import { Door } from '../world/Door';
import { RestPoint } from '../world/RestPoint';
import { Lava } from '../world/Lava';
import { HeartPickup } from '../world/HeartPickup';
import { HealthHud } from '../ui/HealthHud';
import { BossHealthBar } from '../ui/BossHealthBar';
import { SoundFx } from '../audio/SoundFx';
import { Music } from '../audio/Music';
import { ZONES } from '../config/zones';
import { Backdrop } from '../world/Backdrop';
import { Effects } from '../effects/Effects';
import { countHearts, hasWorldFlag, heartFlag, setWorldFlag, isAbilityUnlocked, unlockAbility } from '../state/worldState';
import { addPlayTime } from '../state/playTime';
import { getCheckpoint, setCheckpoint, saveProgress } from '../state/saveGame';
import { JAKE_ABILITIES, JAKE_ABILITY_LIST, parseJakeAbility, type JakeAbility } from '../config/abilities';
import { DEBUG_ENABLED, DEBUG_UNLOCK_ABILITIES_KEY } from '../config/debug';
import { JakeCompanion } from '../entities/JakeCompanion';
import { GrappleAnchor, findGrappleTarget } from '../world/GrappleAnchor';
import { AbilityPickup } from '../world/AbilityPickup';
import { AbilityHud } from '../ui/AbilityHud';

// Qué zona cargar y dónde aparecer. Se pasa al arrancar/reiniciar la escena: scene.start(SCENES.GAME, data)
export interface LevelData {
  map: MapKey;
  // Nombre del objeto "spawn" (o "rest") de Tiled donde aparece el jugador
  spawn: string;
  // Vida con la que entra (al cruzar una puerta se conserva); sin valor = vida completa
  health?: number;
}

// Nombres de las capas tal y como están en Tiled
const GROUND_LAYER = 'ground';
const ENTITIES_LAYER = 'entities';

const DEFAULT_BACKGROUND = '#1d1d2b';
const ZONE_FADE_MS = 300;
const DEATH_FADE_MS = 800;
const HUD_MARGIN = 16;
const HUD_DEPTH = 100;
// Retraso entre golpear la palanca y que se abra la barrera (da tiempo a que se vea la palanca cambiar)
const GATE_OPEN_DELAY_MS = 250;
const WALL_DUST_INTERVAL_MS = 70;
// Azul de la camiseta de Finn: color de sus trozos al morir
const PLAYER_COLOR = 0x4fc3f7;
// Barra del jefe: centrada, cerca del borde inferior de la pantalla
const BOSS_BAR_BOTTOM_MARGIN = 28;
// Altura de los carteles (nombre de zona, avisos del jefe, habilidades)
const BANNER_Y = 110;
// Las habilidades de Jake se listan bajo la vida
const ABILITY_HUD_OFFSET_Y = 28;
// Naranja de Jake: partículas al desbloquear una habilidad
const JAKE_COLOR = 0xffb300;
// Verde de BMO: partículas al descansar
const REST_COLOR = 0x63bda4;
// Rojo de los corazones: partículas al recogerlos
const HEART_COLOR = 0xe53935;
const LAVA_DAMAGE = 1;
const BRASALDA_BAR_COLOR = 0xf59a32;
const TANIRA_BAR_COLOR = 0xc9a6ff;
// Golpe resonante: alcance del daño alrededor de los pies, y distancia a la que rompe bloques agrietados
const SLAM_RADIUS = 78;
const SLAM_DAMAGE = 2;
const CRACKED_COLOR = 0x837b9a;
const LAVA_COLOR = 0xff8f00;
// Para dar un suelo por firme tiene que haber baldosa a esta distancia a ambos lados del centro de Finn
const SAFE_GROUND_MARGIN = 20;
// Tras descansar se ignora W un momento, para no amontonar carteles
const REST_COOLDOWN_MS = 2200;
// Tras coger el corazón final: un momento para celebrarlo antes del final del juego
const ENDING_DELAY_MS = 1800;
const ENDING_FADE_MS = 1200;

// Suavizado de la cámara: 1 = pegada al jugador, valores bajos = más suave (0.1 ≈ alcanza el 10% de la distancia por frame)
const CAMERA_LERP = 0.1;

// Tono de cada tipo de salto (en cents) para distinguirlos de oído con un solo sonido
const JUMP_DETUNE: Record<JumpKind, number> = { ground: 0, wall: 150, air: 300 };

// Lee una propiedad personalizada de Tiled (de un objeto o del mapa). Phaser las deja como array [{ name, value }]
function getTiledProperty<T>(source: { properties?: unknown }, name: string): T | undefined {
  const properties = source.properties as { name: string; value: unknown }[] | undefined;
  if (!Array.isArray(properties)) return undefined;
  return properties.find((property) => property.name === name)?.value as T | undefined;
}

export class MainScene extends Phaser.Scene {
  private level!: LevelData;
  private groundLayer!: Phaser.Tilemaps.TilemapLayer;
  private player!: Player;
  private enemies: Enemy[] = [];
  private levers: Lever[] = [];
  private gates: Gate[] = [];
  private doors: Door[] = [];
  private crackedBlocks: CrackedBlock[] = [];
  // Entre coger el corazón final y la pantalla de final no se cruzan puertas
  private isEnding = false;
  // Barreras ligadas a un jefe: "arena" encierra durante el combate, "reward" se abre al ganarlo
  private bossGates: { gate: Gate; boss: string; role: string }[] = [];
  // Puertas cerradas y el flag del mundo que las abre
  private lockedDoors = new Map<Door, string>();
  private restPoints: RestPoint[] = [];
  private lavas: Lava[] = [];
  private hearts: HeartPickup[] = [];
  // Corazón que termina el juego (propiedad "ending" en Tiled)
  private endingHeart: string | null = null;
  // Último suelo firme pisado: a donde vuelve Finn si cae en lava
  private safePosition = { x: 0, y: 0 };
  private grappleAnchors: GrappleAnchor[] = [];
  private abilityPickups: AbilityPickup[] = [];
  private projectiles!: ProjectilePool;
  private healthHud!: HealthHud;
  private abilityHud!: AbilityHud;
  // Se crea al despertar a un jefe; null si no hay ninguno activo
  private bossBar: BossHealthBar | null = null;
  private sfx!: SoundFx;
  private effects!: Effects;

  private controls!: Controls<'pause' | 'interact'>;
  // Solo existe en `npm run dev` (config/debug.ts)
  private debugUnlockKey: Phaser.Input.Keyboard.Key | null = null;
  // Durante un fundido (muerte o cambio de zona) se ignoran la pausa y las puertas
  private isTransitioning = false;
  private nextWallDustTime = 0;
  private nextRestTime = 0;

  constructor() {
    super({ key: SCENES.GAME });
  }

  // init se ejecuta antes de create() y recibe los datos de scene.start / scene.restart
  init(data: Partial<LevelData>): void {
    this.level = { map: data.map ?? 'level1', spawn: data.spawn ?? 'start', health: data.health };
  }

  create(): void {
    // scene.restart() vuelve a llamar a create() sobre la MISMA instancia de la escena:
    // hay que reiniciar a mano el estado que no se crea aquí, o se acumularían objetos destruidos
    this.enemies = [];
    this.levers = [];
    this.gates = [];
    this.doors = [];
    this.bossGates = [];
    this.crackedBlocks = [];
    this.isEnding = false;
    this.lockedDoors.clear();
    this.restPoints = [];
    this.lavas = [];
    this.hearts = [];
    this.endingHeart = null;
    this.grappleAnchors = [];
    this.abilityPickups = [];
    this.bossBar = null;
    this.isTransitioning = false;
    this.nextWallDustTime = 0;
    this.nextRestTime = 0;

    this.cameras.main.fadeIn(ZONE_FADE_MS);

    this.sfx = new SoundFx(this);
    this.effects = new Effects(this);

    const zone = ZONES[this.level.map];
    new Backdrop(this, zone.backdrop);
    Music.play(this, zone.music);
    // Al salir de la pausa vuelve a su volumen
    this.events.on(Phaser.Scenes.Events.RESUME, this.restoreMusic, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.RESUME, this.restoreMusic, this));

    const map = this.createMap();
    this.projectiles = new ProjectilePool(this);
    this.spawnEntities(map);

    this.setupCollisions();
    this.setupPlayerEvents();
    this.setupInput();
    this.setupCamera(map);
    this.createHud(map);
  }

  update(time: number, delta: number): void {
    addPlayTime(this.registry, delta);
    if (this.isTransitioning) return;

    if (this.controls.justDown('pause')) {
      this.openPause();
      return;
    }

    this.resolvePlayerAttack();
    this.updateInteractions(time);
    this.updateWallDust(time);
    this.updateGrappleTarget();
    this.updateAbilityPickups();
    this.updateHearts();
    this.updateLava();
    this.updateDebugKeys();
  }

  // ───────────────────────────── Mapa y entidades ─────────────────────────────

  private createMap(): Phaser.Tilemaps.Tilemap {
    const map = this.make.tilemap({ key: this.level.map });

    // Une el tileset definido en Tiled (por su nombre) con la textura cargada en PreloadScene
    const tileset = map.addTilesetImage(TILESET.tiledName, TILESET.key);
    if (!tileset) throw new Error(`Tileset "${TILESET.tiledName}" no encontrado en el mapa`);

    const groundLayer = map.createLayer(GROUND_LAYER, tileset, 0, 0);
    if (!groundLayer) throw new Error(`Capa "${GROUND_LAYER}" no encontrada en el mapa`);

    // Colisionan las baldosas que en Tiled tienen la propiedad personalizada collides = true
    groundLayer.setCollisionByProperty({ collides: true });
    this.groundLayer = groundLayer;

    // Tinte opcional de las baldosas (propiedad del mapa), para dar otro ambiente con el mismo tileset
    const tileTint = getTiledProperty<string>(map, 'tileTint');
    if (tileTint) groundLayer.setTint(Phaser.Display.Color.HexStringToColor(tileTint).color);

    // El tamaño del mundo lo marca el mapa
    this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    this.cameras.main.setBackgroundColor(getTiledProperty<string>(map, 'backgroundColor') ?? DEFAULT_BACKGROUND);
    return map;
  }

  // Crea jugador, enemigos y objetos del nivel a partir de la capa "entities" de Tiled
  private spawnEntities(map: Phaser.Tilemaps.Tilemap): void {
    const objects = map.getObjectLayer(ENTITIES_LAYER)?.objects ?? [];

    // El jugador va primero: los enemigos que le disparan necesitan una referencia a él
    const spawns = objects.filter((object) => object.type === 'spawn');
    const spawn =
      // También se puede aparecer en un punto de descanso (al morir o al continuar la partida)
      objects.find((object) => (object.type === 'spawn' || object.type === 'rest') && object.name === this.level.spawn) ?? spawns.find((object) => object.name === 'start') ?? spawns[0];
    if (!spawn) throw new Error(`El mapa "${this.level.map}" no tiene ningún objeto de tipo "spawn"`);
    const maxHealth = BASE_MAX_HEALTH + countHearts(this.registry);
    this.player = new Player(this, spawn.x ?? 0, spawn.y ?? 0, this.level.health, maxHealth);
    this.safePosition = { x: this.player.x, y: this.player.y };
    // Las habilidades ya conseguidas (estado del mundo) se le pasan al Player, que no lee el registry
    for (const ability of JAKE_ABILITY_LIST) {
      if (isAbilityUnlocked(this.registry, ability)) this.player.unlockAbility(ability);
    }
    new JakeCompanion(this, this.player);

    for (const object of objects) {
      const x = object.x ?? 0;
      const y = object.y ?? 0;

      switch (object.type) {
        case 'spawn':
          break;
        case 'dummy':
          this.enemies.push(new Dummy(this, x, y, { patrolRange: getTiledProperty<number>(object, 'patrolRange') }));
          break;
        case 'gunter':
          this.enemies.push(
            new Gunter(this, x, y, {
              patrolRange: getTiledProperty<number>(object, 'patrolRange'),
              maxHealth: getTiledProperty<number>(object, 'maxHealth'),
            }),
          );
          break;
        case 'shooter':
          this.enemies.push(this.createShooter(x, y));
          break;
        case 'fire-sprite':
          this.enemies.push(new FireSprite(this, x, y, { target: this.player, maxHealth: getTiledProperty<number>(object, 'maxHealth') }));
          break;
        case 'flame-guard':
          this.enemies.push(
            new FlameGuard(this, x, y, {
              target: this.player,
              hasGroundAt: (groundX, groundY) => this.groundLayer.getTileAtWorldXY(groundX, groundY)?.collides ?? false,
              patrolRange: getTiledProperty<number>(object, 'patrolRange'),
              maxHealth: getTiledProperty<number>(object, 'maxHealth'),
            }),
          );
          break;
        case 'ice-king':
          this.createIceKing(object);
          break;
        case 'brasalda':
          this.createBrasalda(object);
          break;
        case 'tanira':
          this.createTanira(object);
          break;
        case 'cracked':
          this.createCrackedBlock(object);
          break;
        case 'lever':
          this.createLever(object);
          break;
        case 'gate':
          this.createGate(object);
          break;
        case 'door':
          this.createDoor(object);
          break;
        case 'lava':
          this.lavas.push(new Lava(this, x, y, object.width ?? 32, object.height ?? 32));
          break;
        case 'heart':
          // Ya recogido en esta partida: no vuelve a aparecer
          if (!hasWorldFlag(this.registry, heartFlag(this.level.map, object.name))) {
            this.hearts.push(new HeartPickup(this, x, y, object.name));
            if (getTiledProperty<boolean>(object, 'ending')) this.endingHeart = object.name;
          }
          break;
        case 'rest':
          this.restPoints.push(new RestPoint(this, x, y, object.name));
          break;
        // Se aceptan las dos grafías, por comodidad al escribirlo en Tiled
        case 'grapple-anchor':
        case 'grapple_anchor':
          this.grappleAnchors.push(new GrappleAnchor(this, x, y));
          break;
        case 'ability':
          this.createAbilityPickup(object);
          break;
        default:
          console.warn(`Tipo de objeto desconocido en Tiled: "${object.type}" (${object.name})`);
      }
    }
  }

  private createShooter(x: number, y: number): Shooter {
    const shooter = new Shooter(this, x, y, { target: this.player });
    shooter.on(ShooterEvents.FIRE, (fireX: number, fireY: number, velocityX: number, velocityY: number) => {
      this.projectiles.fire(fireX, fireY, velocityX, velocityY);
      this.sfx.play(SFX.SHOOT, { x: fireX, volume: 0.7 });
    });
    return shooter;
  }

  // Flag del estado del mundo para un jefe derrotado: no vuelve a aparecer al regresar a la zona
  private bossFlag(bossName: string): string {
    return `boss-defeated:${this.level.map}:${bossName}`;
  }

  private createIceKing(object: Phaser.Types.Tilemaps.TiledObject): void {
    if (hasWorldFlag(this.registry, this.bossFlag(object.name))) return;

    const boss = new IceKing(this, object.x ?? 0, object.y ?? 0, {
      target: this.player,
      maxHealth: getTiledProperty<number>(object, 'maxHealth'),
    });
    this.enemies.push(boss);

    boss.once(IceKingEvents.AWAKENED, () => {
      this.bossBar = new BossHealthBar(this, GAME_WIDTH / 2, GAME_HEIGHT - BOSS_BAR_BOTTOM_MARGIN, boss.displayName);
      this.bossBar.setHealth(boss.healthRatio, 1);
      this.bossBar.show();
      Music.play(this, 'boss');
    });

    boss.on(EnemyEvents.HEALTH_CHANGED, (health: number, maxHealth: number) => this.bossBar?.setHealth(health, maxHealth));

    boss.on(IceKingEvents.CHARGE_STARTED, (x: number, y: number) => {
      this.sfx.play(SFX.ICE_CHARGE, { x });
      this.effects.sparks(x, y, 6);
    });

    boss.on(IceKingEvents.FIRE, (shots: ProjectileShot[]) => {
      this.projectiles.fireMany(shots, 'ice');
      this.sfx.play(SFX.ICE_SHOT, { x: boss.x });
    });

    boss.on(IceKingEvents.ENRAGED, () => {
      this.effects.burst(boss.x, boss.y, boss.particleColor, 16);
      this.cameras.main.shake(250, 0.006);
      this.showBanner('¡El Rey Hielo se enfada!', 20);
    });

    boss.once(EnemyEvents.DIED, () => {
      setWorldFlag(this.registry, this.bossFlag(object.name));
      saveProgress(this.registry);
      this.sfx.play(SFX.DEATH, { x: boss.x });
      this.cameras.main.shake(400, 0.01);
      this.bossBar?.hide();
      Music.play(this, ZONES[this.level.map].music);
      this.showBanner(`¡${boss.displayName} derrotado!`);
      this.unlockDoors();
    });
  }

  private createBrasalda(object: Phaser.Types.Tilemaps.TiledObject): void {
    if (hasWorldFlag(this.registry, this.bossFlag(object.name))) return;

    const boss = new Brasalda(this, object.x ?? 0, object.y ?? 0, {
      target: this.player,
      maxHealth: getTiledProperty<number>(object, 'maxHealth'),
    });
    this.enemies.push(boss);

    boss.once(BrasaldaEvents.AWAKENED, () => this.startArenaFight(boss, object.name, BRASALDA_BAR_COLOR, 'boss'));
    boss.once(EnemyEvents.DIED, () => this.finishArenaFight(boss, object.name, '¡Has apagado a Brasalda!'));
    boss.on(BrasaldaEvents.WINDUP, (x: number) => this.sfx.play(SFX.ICE_CHARGE, { x, detune: -900 }));

    boss.on(BrasaldaEvents.WAVES, (shots: ProjectileShot[]) => {
      this.projectiles.fireMany(shots, 'wave');
      this.effects.dust(boss.x, boss.body.bottom, 12);
      this.cameras.main.shake(160, 0.006);
      this.sfx.play(SFX.HIT, { x: boss.x, detune: -900 });
    });

    boss.on(BrasaldaEvents.EMBERS, (shots: ProjectileShot[]) => {
      this.projectiles.fireMany(shots, 'ember');
      this.sfx.play(SFX.SHOOT, { x: boss.x, detune: -700 });
    });

    boss.on(BrasaldaEvents.CRASHED, (x: number, y: number) => {
      this.effects.burst(x, y, boss.particleColor, 14);
      this.cameras.main.shake(300, 0.01);
      this.sfx.play(SFX.GATE, { x, detune: -400 });
    });

    boss.on(BrasaldaEvents.ENRAGED, () => {
      this.effects.burst(boss.x, boss.y, boss.particleColor, 20);
      this.cameras.main.shake(250, 0.006);
      this.showBanner('¡La forja está al rojo vivo!', 20);
    });

  }

  private createTanira(object: Phaser.Types.Tilemaps.TiledObject): void {
    if (hasWorldFlag(this.registry, this.bossFlag(object.name))) return;

    const boss = new Tanira(this, object.x ?? 0, object.y ?? 0, {
      target: this.player,
      maxHealth: getTiledProperty<number>(object, 'maxHealth'),
    });
    this.enemies.push(boss);

    boss.once(TaniraEvents.AWAKENED, () => this.startArenaFight(boss, object.name, TANIRA_BAR_COLOR, 'bell'));
    boss.once(EnemyEvents.DIED, () => this.finishArenaFight(boss, object.name, '¡Tañira guarda silencio!'));

    boss.on(TaniraEvents.TOLL, (shots: ProjectileShot[]) => {
      this.projectiles.fireMany(shots, 'note');
      this.sfx.play(SFX.ABILITY, { x: boss.x, detune: -1200, volume: 0.6 });
    });
    boss.on(TaniraEvents.LOCKED, (x: number) => this.sfx.play(SFX.SWITCH, { x, detune: -600 }));
    boss.on(TaniraEvents.LANDED, (shots: ProjectileShot[]) => {
      this.projectiles.fireMany(shots, 'echo');
      this.effects.dust(boss.x, boss.body.bottom, 14);
      this.cameras.main.shake(220, 0.009);
      this.sfx.play(SFX.GATE, { x: boss.x, detune: -500 });
    });
    boss.on(TaniraEvents.ENRAGED, () => {
      this.effects.burst(boss.x, boss.y, boss.particleColor, 20);
      this.showBanner('¡La campana se agrieta!', 20);
    });
  }

  // Jefes con sala propia: barra de vida, música y barreras al empezar y al ganar
  private startArenaFight(boss: Enemy & { displayName: string }, name: string, barColor: number, track: TrackKey): void {
    this.bossBar = new BossHealthBar(this, GAME_WIDTH / 2, GAME_HEIGHT - BOSS_BAR_BOTTOM_MARGIN, boss.displayName, barColor);
    this.bossBar.setHealth(boss.healthRatio, 1);
    this.bossBar.show();
    boss.on(EnemyEvents.HEALTH_CHANGED, (health: number, maxHealth: number) => this.bossBar?.setHealth(health, maxHealth));
    Music.play(this, track);
    for (const { gate, role } of this.gatesOfBoss(name)) if (role === 'arena') gate.close();
    this.sfx.play(SFX.GATE, { x: boss.x });
  }

  private finishArenaFight(boss: Enemy, name: string, message: string): void {
    setWorldFlag(this.registry, this.bossFlag(name));
    saveProgress(this.registry);
    this.sfx.play(SFX.DEATH, { x: boss.x });
    this.effects.burst(boss.x, boss.y, boss.particleColor, 40);
    this.cameras.main.shake(400, 0.01);
    this.bossBar?.hide();
    Music.play(this, ZONES[this.level.map].music);
    this.showBanner(message);
    // Lo que ya había lanzado no debe herir a Finn después de ganar
    for (const shot of this.projectiles.getMatching('active', true) as Projectile[]) this.projectileImpact(shot);
    for (const { gate } of this.gatesOfBoss(name)) gate.open();
    this.unlockDoors();
  }

  // Suelo agrietado: roto una vez, roto para siempre
  private crackedFlag(name: string): string {
    return `cracked:${this.level.map}:${name}`;
  }

  private createCrackedBlock(object: Phaser.Types.Tilemaps.TiledObject): void {
    if (hasWorldFlag(this.registry, this.crackedFlag(object.name))) return;
    const width = object.width ?? 32;
    const height = object.height ?? 32;
    this.crackedBlocks.push(new CrackedBlock(this, (object.x ?? 0) + width / 2, (object.y ?? 0) + height / 2, width, height, object.name));
  }

  private resolveSlam(): void {
    const { x } = this.player;
    const feetY = this.player.body.bottom;
    this.effects.dust(x, feetY, 14);
    this.cameras.main.shake(140, 0.006);
    this.sfx.play(SFX.ABILITY, { x, detune: -900, volume: 0.7 });

    for (const enemy of this.enemies) {
      if (!enemy.isAlive || Phaser.Math.Distance.Between(x, feetY, enemy.x, enemy.body.bottom) > SLAM_RADIUS) continue;
      enemy.takeDamage(SLAM_DAMAGE, x);
      if (!enemy.isAlive) this.effects.burst(enemy.x, enemy.y, enemy.particleColor);
    }

    // Solo se rompe el bloque que tiene justo bajo los pies
    const under = new Phaser.Geom.Rectangle(this.player.body.x, feetY - 2, this.player.body.width, 8);
    for (const block of [...this.crackedBlocks]) {
      if (!Phaser.Geom.Intersects.RectangleToRectangle(under, block.getBounds())) continue;
      this.crackedBlocks.splice(this.crackedBlocks.indexOf(block), 1);
      setWorldFlag(this.registry, this.crackedFlag(block.name));
      saveProgress(this.registry);
      this.effects.burst(block.x, block.y, CRACKED_COLOR, 24);
      this.sfx.play(SFX.HIT, { x: block.x, detune: -800 });
      block.destroy();
    }
  }

  private gatesOfBoss(boss: string) {
    return this.bossGates.filter((entry) => entry.boss === boss);
  }

  // Impacto de un proyectil (contra el escenario o el jugador): chispas, y trozos de hielo si es un carámbano
  private projectileImpact(shot: Projectile): void {
    this.effects.sparks(shot.x, shot.y, 4);
    if (shot.kind === 'ice') this.effects.burst(shot.x, shot.y, shot.impactColor, 6);
    shot.deactivate();
  }

  // Flag del estado del mundo para una barrera de esta zona (los nombres solo son únicos dentro de un mapa)
  private gateFlag(gateName: string): string {
    return `gate-open:${this.level.map}:${gateName}`;
  }

  private createLever(object: Phaser.Types.Tilemaps.TiledObject): void {
    const target = getTiledProperty<string>(object, 'target');
    if (!target) {
      console.warn(`La palanca "${object.name}" no tiene la propiedad "target"`);
      return;
    }
    const activated = hasWorldFlag(this.registry, this.gateFlag(target));
    this.levers.push(new Lever(this, object.x ?? 0, object.y ?? 0, target, activated));
  }

  // Los rectángulos de Tiled tienen (x, y) en la esquina superior izquierda; las clases esperan el centro
  private createGate(object: Phaser.Types.Tilemaps.TiledObject): void {
    const width = object.width ?? 32;
    const height = object.height ?? 32;
    const gate = new Gate(this, (object.x ?? 0) + width / 2, (object.y ?? 0) + height / 2, width, height);
    gate.setName(object.name);

    // Si se abrió en una visita anterior a esta zona, aparece ya abierta
    if (hasWorldFlag(this.registry, this.gateFlag(object.name))) gate.open(false);
    this.gates.push(gate);

    // boss + role (opcionales): la barrera depende de un jefe de esta zona en vez de una palanca
    const boss = getTiledProperty<string>(object, 'boss');
    if (!boss) return;
    const role = getTiledProperty<string>(object, 'role') ?? 'arena';
    this.bossGates.push({ gate, boss, role });
    if (role === 'arena' || hasWorldFlag(this.registry, this.bossFlag(boss))) gate.open(false);
  }

  private createDoor(object: Phaser.Types.Tilemaps.TiledObject): void {
    const targetMap = getTiledProperty<string>(object, 'targetMap');
    const targetSpawn = getTiledProperty<string>(object, 'targetSpawn');
    if (!targetMap || !isMapKey(targetMap) || !targetSpawn) {
      console.warn(`La puerta "${object.name}" tiene un destino no válido: ${targetMap} / ${targetSpawn}`);
      return;
    }

    const width = object.width ?? 40;
    const height = object.height ?? 64;
    const door = new Door(this, (object.x ?? 0) + width / 2, (object.y ?? 0) + height / 2, targetMap, targetSpawn);
    // requiresBoss (opcional): nombre del jefe de esta zona que hay que derrotar para abrirla
    const boss = getTiledProperty<string>(object, 'requiresBoss');
    if (boss && !hasWorldFlag(this.registry, this.bossFlag(boss))) {
      door.setLocked(true);
      this.lockedDoors.set(door, this.bossFlag(boss));
    }
    this.doors.push(door);
  }

  // Abre las puertas cuyo flag ya se ha cumplido (tras derrotar a un jefe)
  private unlockDoors(): void {
    for (const [door, flag] of this.lockedDoors) {
      if (!hasWorldFlag(this.registry, flag)) continue;
      door.setLocked(false);
      this.lockedDoors.delete(door);
      this.sfx.play(SFX.GATE, { x: door.x });
      this.showBanner('Se ha abierto una puerta', 16, BANNER_Y + 36);
    }
  }

  // Punto = pickup visible centrado en (x, y); rectángulo = zona invisible (en Tiled, esquina superior izquierda)
  private createAbilityPickup(object: Phaser.Types.Tilemaps.TiledObject): void {
    const ability = parseJakeAbility(getTiledProperty<string>(object, 'ability'));
    if (!ability) {
      console.warn(`El pickup "${object.name}" tiene una habilidad no válida en la propiedad "ability"`);
      return;
    }
    // Ya conseguida en esta partida: no vuelve a aparecer
    if (isAbilityUnlocked(this.registry, ability)) return;

    const x = object.x ?? 0;
    const y = object.y ?? 0;
    const width = object.width ?? 0;
    const height = object.height ?? 0;
    const pickup =
      width > 0 && height > 0
        ? new AbilityPickup(this, ability, new Phaser.Geom.Rectangle(x, y, width, height), false)
        : AbilityPickup.at(this, ability, x, y);
    this.abilityPickups.push(pickup);
  }

  // ───────────────────────────── Colisiones y eventos ─────────────────────────────

  private setupCollisions(): void {
    // Las barreras cerradas bloquean igual que el escenario
    this.physics.add.collider(this.player, [this.groundLayer, ...this.gates, ...this.crackedBlocks]);
    this.physics.add.collider(this.enemies, [this.groundLayer, ...this.gates, ...this.crackedBlocks]);

    // Los proyectiles desaparecen (con unas chispas) al chocar con el escenario
    this.physics.add.collider(this.projectiles, [this.groundLayer, ...this.gates, ...this.crackedBlocks], (a, b) => {
      // Contra una barrera, Phaser pasa los objetos en orden inverso (barrera, proyectil)
      this.projectileImpact((a instanceof Projectile ? a : b) as Projectile);
    });

    // overlap (no collider): detecta el contacto sin que los cuerpos se empujen entre sí
    this.physics.add.overlap(this.player, this.enemies, (_player, enemy) => {
      const target = enemy as Enemy;
      // takeDamage ignora el golpe si el jugador está en sus iframes, así que puede llamarse cada frame
      if (target.isAlive) this.player.takeDamage(target.contactDamage, target.x);
    });

    this.physics.add.overlap(this.player, this.projectiles, (_player, projectile) => {
      const shot = projectile as Projectile;
      this.projectileImpact(shot);
      this.player.takeDamage(shot.damage, shot.x);
    });
  }

  // Sonido y partículas del jugador salen de sus eventos: el Player no sabe que existen
  private setupPlayerEvents(): void {
    const player = this.player;
    const playAtPlayer = (key: SfxKey, detune = 0) => this.sfx.play(key, { x: player.x, detune });
    // Pies = borde inferior del body (el frame del sprite tiene margen por debajo)
    const feetY = () => player.body.bottom;
    const facing = () => (player.flipX ? -1 : 1);

    player.on(PlayerEvents.HEALTH_CHANGED, (health: number, maxHealth: number) => this.healthHud.setHealth(health, maxHealth));

    player.on(PlayerEvents.JUMPED, (kind: JumpKind) => {
      playAtPlayer(SFX.JUMP, JUMP_DETUNE[kind]);
      if (kind === 'wall') {
        // Tras el wall jump mira hacia fuera, así que la pared queda a su espalda
        this.effects.dust(player.x - facing() * 12, player.y + 8, 6);
      } else {
        this.effects.dust(player.x, feetY(), kind === 'ground' ? 6 : 4);
      }
    });

    player.on(PlayerEvents.LANDED, () => this.effects.dust(player.x, feetY(), 8));

    player.on(PlayerEvents.DASHED, () => {
      playAtPlayer(SFX.DASH);
      // El polvo sale por detrás, en el punto de partida del dash
      this.effects.dust(player.x - facing() * 10, feetY() - 4, 10);
    });

    player.on(PlayerEvents.SLAM_STARTED, () => playAtPlayer(SFX.DASH, -400));
    player.on(PlayerEvents.SLAM_LANDED, () => {
      this.resolveSlam();
      Pad.rumble(0.6, 140);
    });

    player.on(PlayerEvents.ATTACKED, () => playAtPlayer(SFX.ATTACK));

    player.on(PlayerEvents.DAMAGED, () => {
      Pad.rumble(0.8, 200);
      playAtPlayer(SFX.HURT);
      this.effects.sparks(player.x, player.y, 8);
      this.cameras.main.shake(120, 0.006);
    });

    player.on(PlayerEvents.GLIDE_STARTED, () => {
      playAtPlayer(SFX.GLIDE);
      // Jake se despliega desde la mochila: una bocanada de aire bajo el ala
      this.effects.dust(player.x, player.y - 20, 6);
    });

    player.on(PlayerEvents.GRAPPLE_FIRED, () => playAtPlayer(SFX.GRAPPLE));

    player.on(PlayerEvents.GRAPPLE_ATTACHED, (x: number, y: number) => {
      // Tono más grave al enganchar: el mismo sonido sirve para lanzar y para tirar
      this.sfx.play(SFX.GRAPPLE, { x, detune: -500, volume: 0.6 });
      this.effects.sparks(x, y, 6);
      this.cameras.main.shake(60, 0.002);
    });

    player.on(PlayerEvents.GRAPPLE_RELEASED, (withExitBoost: boolean) => {
      if (withExitBoost) this.effects.dust(player.x, player.y, 6);
    });

    player.once(PlayerEvents.DIED, () => {
      playAtPlayer(SFX.DEATH);
      this.effects.burst(player.x, player.y, PLAYER_COLOR, 32);
      this.handlePlayerDeath();
    });
  }

  private setupInput(): void {
    this.controls = new Controls(this, ['pause', 'interact']);
    this.debugUnlockKey = DEBUG_ENABLED ? this.input.keyboard!.addKey(DEBUG_UNLOCK_ABILITIES_KEY) : null;
  }

  // ───────────────────────────── Lógica por frame ─────────────────────────────

  // Comprueba si la zona de impacto del jugador toca a algún enemigo o palanca
  private resolvePlayerAttack(): void {
    const hitbox = this.player.getAttackHitbox();
    if (!hitbox) return;

    for (const enemy of this.enemies) {
      if (!enemy.isAlive) continue;
      if (!Phaser.Geom.Intersects.RectangleToRectangle(hitbox, enemy.getBounds())) continue;
      // registerHit evita que un mismo golpe haga daño en varios frames seguidos
      if (!this.player.registerHit(enemy)) continue;

      enemy.takeDamage(this.player.attackDamage, this.player.x);
      this.sfx.play(SFX.HIT, { x: enemy.x });
      // Chispas en el punto de contacto, entre el centro del golpe y el del enemigo
      this.effects.sparks((hitbox.centerX + enemy.x) / 2, enemy.y);

      if (!enemy.isAlive) {
        this.effects.burst(enemy.x, enemy.y, enemy.particleColor);
        this.cameras.main.shake(100, 0.004);
      }
    }

    for (const lever of this.levers) {
      if (!lever.isActivated && Phaser.Geom.Intersects.RectangleToRectangle(hitbox, lever.getBounds())) {
        this.activateLever(lever);
      }
    }
  }

  private activateLever(lever: Lever): void {
    if (!lever.activate()) return;

    this.sfx.play(SFX.SWITCH, { x: lever.x });
    this.effects.sparks(lever.x, lever.y, 8);
    // Se guarda en el estado del mundo: la barrera seguirá abierta al volver a esta zona
    setWorldFlag(this.registry, this.gateFlag(lever.target));
    saveProgress(this.registry);

    const targets = this.gates.filter((gate) => gate.name === lever.target);
    if (targets.length === 0) console.warn(`La palanca apunta a "${lever.target}", que no existe en este mapa`);

    this.time.delayedCall(GATE_OPEN_DELAY_MS, () => {
      for (const gate of targets) {
        gate.open();
        this.sfx.play(SFX.GATE, { x: gate.x });
        this.cameras.main.shake(400, 0.004);
      }
    });
  }

  // Puertas y puntos de descanso: se usan con W (o arriba en el mando) al estar delante
  private updateInteractions(time: number): void {
    // Se lee siempre, aunque no haya puerta: si no, una W pulsada lejos de la puerta
    // quedaría "pendiente" y se dispararía al llegar a ella
    const interactPressed = this.controls.justDown('interact');
    // Body y no getBounds(): el frame del sprite es más grande que el personaje
    const { x, y, width, height } = this.player.body;
    const playerBounds = new Phaser.Geom.Rectangle(x, y, width, height);

    for (const door of this.doors) {
      const inFront = Phaser.Geom.Intersects.RectangleToRectangle(playerBounds, door.getBounds());
      door.setPromptVisible(inFront);
      if (inFront && interactPressed && !door.isLocked && !this.isEnding) {
        this.enterDoor(door);
        return;
      }
    }

    for (const restPoint of this.restPoints) {
      const inFront = Phaser.Geom.Intersects.RectangleToRectangle(playerBounds, restPoint.getBounds());
      const canRest = inFront && this.player.health > 0 && time >= this.nextRestTime;
      restPoint.setPromptVisible(canRest);
      if (canRest && interactPressed) this.rest(restPoint, time);
    }
  }

  // Cura, guarda la partida y fija dónde se reaparece al morir
  private rest(restPoint: RestPoint, time: number): void {
    this.nextRestTime = time + REST_COOLDOWN_MS;
    restPoint.setPromptVisible(false);

    this.player.restoreHealth();
    setCheckpoint(this.registry, { map: this.level.map, spawn: restPoint.name });
    const saved = saveProgress(this.registry);

    this.sfx.play(SFX.ABILITY, { x: restPoint.x, detune: -300, volume: 0.6 });
    this.effects.burst(restPoint.x, restPoint.y, REST_COLOR, 14);
    this.showBanner(saved ? 'Partida guardada' : 'No se ha podido guardar en este navegador', 20, BANNER_Y + 36);
  }

  // Polvo continuo mientras se desliza por una pared (a intervalos para no saturar)
  private updateWallDust(time: number): void {
    const side = this.player.wallSlideDirection;
    if (side === 0 || time < this.nextWallDustTime) return;

    this.effects.dust(this.player.x + side * 12, this.player.y + 8, 2);
    this.nextWallDustTime = time + WALL_DUST_INTERVAL_MS;
  }

  // El escenario elige el anclaje del gancho (conoce el mapa); el Player solo recibe el objetivo
  private updateGrappleTarget(): void {
    const player = this.player;
    const target = player.canAimGrapple
      ? findGrappleTarget(this.grappleAnchors, player.x, player.y, player.flipX ? -1 : 1, (line) =>
          this.groundLayer.getTilesWithinShape(line, { isColliding: true }).length > 0,
        )
      : null;

    // Mientras tira, el gancho ya tiene su anclaje: se deja de resaltar el resto
    for (const anchor of this.grappleAnchors) anchor.setHighlighted(anchor === target);
    player.setGrappleTarget(target);
  }

  private updateAbilityPickups(): void {
    if (this.abilityPickups.length === 0) return;

    const { x, y, width, height } = this.player.body;
    const playerBounds = new Phaser.Geom.Rectangle(x, y, width, height);

    for (const pickup of [...this.abilityPickups]) {
      if (!pickup.overlaps(playerBounds)) continue;
      this.abilityPickups.splice(this.abilityPickups.indexOf(pickup), 1);
      pickup.destroy();
      this.grantAbility(pickup.ability, pickup.x, pickup.y);
    }
  }

  private updateHearts(): void {
    const { x, y, width, height } = this.player.body;
    const playerBounds = new Phaser.Geom.Rectangle(x, y, width, height);

    for (const heart of [...this.hearts]) {
      if (!Phaser.Geom.Intersects.RectangleToRectangle(playerBounds, heart.getBounds())) continue;

      this.hearts.splice(this.hearts.indexOf(heart), 1);
      setWorldFlag(this.registry, heartFlag(this.level.map, heart.name));
      saveProgress(this.registry);
      this.player.increaseMaxHealth();
      this.sfx.play(SFX.ABILITY, { x: heart.x });
      this.effects.burst(heart.x, heart.y, HEART_COLOR, 20);
      this.showBanner('¡Vida máxima +1!');
      if (heart.name !== this.endingHeart) {
        heart.destroy();
        continue;
      }
      this.isEnding = true;
      this.time.delayedCall(ENDING_DELAY_MS, () => this.finishGame());
      heart.destroy();
    }
  }

  // La lava quita vida y devuelve a Finn al último suelo firme: caer cuesta, pero no obliga a repetir la zona
  private updateLava(): void {
    if (this.lavas.length === 0 || this.player.health === 0) return;

    const { x, y, width, height } = this.player.body;
    const playerBounds = new Phaser.Geom.Rectangle(x, y, width, height);
    if (this.lavas.some((lava) => Phaser.Geom.Intersects.RectangleToRectangle(playerBounds, lava.getBounds()))) {
      this.effects.burst(this.player.x, this.player.body.bottom, LAVA_COLOR, 16);
      this.player.takeDamage(LAVA_DAMAGE, this.player.x);
      if (this.player.health > 0) this.player.rescueTo(this.safePosition.x, this.safePosition.y);
      return;
    }

    if (!this.player.body.blocked.down) return;
    const feetY = this.player.body.bottom + 4;
    const isFirm = [-SAFE_GROUND_MARGIN, SAFE_GROUND_MARGIN].every(
      (offset) => this.groundLayer.getTileAtWorldXY(this.player.x + offset, feetY)?.collides,
    );
    if (isFirm) this.safePosition = { x: this.player.x, y: this.player.y };
  }

  // Desbloquea una habilidad: estado del mundo (persistente), Player, HUD y anuncio
  private grantAbility(ability: JakeAbility, x: number, y: number): void {
    this.player.unlockAbility(ability);
    if (!unlockAbility(this.registry, ability)) return;
    saveProgress(this.registry);

    this.abilityHud.setAbilities((a) => this.player.hasAbility(a));
    this.sfx.play(SFX.ABILITY, { x });
    this.effects.burst(x, y, JAKE_COLOR, 20);
    this.effects.sparks(x, y, 12);

    const { name, hint } = JAKE_ABILITIES[ability];
    this.showBanner(`¡${name}!`);
    this.showBanner(hint(controlLabels()), 16, BANNER_Y + 36);
  }

  private updateDebugKeys(): void {
    if (!this.debugUnlockKey || !Phaser.Input.Keyboard.JustDown(this.debugUnlockKey)) return;

    for (const ability of JAKE_ABILITY_LIST) this.grantAbility(ability, this.player.x, this.player.y - 30);
    // Los pickups de habilidades ya desbloqueadas sobran
    for (const pickup of this.abilityPickups) pickup.destroy();
    this.abilityPickups = [];
  }

  // ───────────────────────────── Transiciones ─────────────────────────────

  private openPause(): void {
    // launch arranca PauseScene en paralelo (encima); pause congela esta escena: física, update y temporizadores
    this.scene.launch(SCENES.PAUSE, this.level);
    this.scene.pause();
    Music.setDucked(true);
  }

  private restoreMusic(): void {
    Music.setDucked(false);
  }

  private enterDoor(door: Door): void {
    this.isTransitioning = true;
    door.setPromptVisible(false);
    // Jugador congelado durante el fundido: sin control y sin recibir daño
    this.player.setVelocity(0, 0).setActive(false);
    this.sfx.play(SFX.DOOR, { x: door.x });

    const next: LevelData = { map: door.targetMap, spawn: door.targetSpawn, health: this.player.health };
    this.cameras.main.fadeOut(ZONE_FADE_MS, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(next));
  }

  private finishGame(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    this.player.setVelocity(0, 0).setActive(false);
    this.cameras.main.fadeOut(ENDING_FADE_MS, 255, 243, 214);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start(SCENES.ENDING));
  }

  private handlePlayerDeath(): void {
    this.isTransitioning = true;
    // Reaparece en el último punto de descanso (o al principio, si no ha usado ninguno) con la vida completa
    const retry: LevelData = getCheckpoint(this.registry);
    this.cameras.main.fadeOut(DEATH_FADE_MS, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart(retry));
  }

  // ───────────────────────────── Cámara y HUD ─────────────────────────────

  private setupCamera(map: Phaser.Tilemaps.Tilemap): void {
    const camera = this.cameras.main;
    // La cámara no muestra nada fuera del mapa: se detiene en sus bordes
    camera.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
    // roundPixels = true evita el "temblor" de sprites pixel art con posiciones decimales
    camera.startFollow(this.player, true, CAMERA_LERP, CAMERA_LERP);
  }

  private createHud(map: Phaser.Tilemaps.Tilemap): void {
    this.healthHud = new HealthHud(this, HUD_MARGIN, HUD_MARGIN, this.player.maxHealth);
    this.healthHud.setHealth(this.player.health, this.player.maxHealth);

    this.abilityHud = new AbilityHud(this, HUD_MARGIN, HUD_MARGIN + ABILITY_HUD_OFFSET_Y);
    this.abilityHud.setAbilities((ability) => this.player.hasAbility(ability));

    const pauseHint = this.add
      .text(GAME_WIDTH - HUD_MARGIN, HUD_MARGIN, '', { fontFamily: 'monospace', fontSize: '14px', color: '#9e9eb8' })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);
    onControlLabels(pauseHint, ({ pause }) => pauseHint.setText(`${pause} · pausa`));

    const zoneName = getTiledProperty<string>(map, 'zoneName');
    if (zoneName) this.showBanner(zoneName);
  }

  // Cartel que aparece y se desvanece: nombre de la zona al entrar, avisos del jefe...
  private showBanner(text: string, fontSize = 26, y = BANNER_Y): void {
    const banner = this.add
      .text(GAME_WIDTH / 2, y, text, { fontFamily: 'monospace', fontSize: `${fontSize}px`, color: '#ffffff' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH)
      .setAlpha(0);

    this.tweens.add({
      targets: banner,
      alpha: 1,
      duration: 400,
      hold: 1400,
      yoyo: true,
      onComplete: () => banner.destroy(),
    });
  }
}
