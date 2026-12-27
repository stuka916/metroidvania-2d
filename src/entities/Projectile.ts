import Phaser from 'phaser';

const LIFETIME_MS = 2500;
const POOL_SIZE = 40;

// Un disparo ya calculado: lo emiten los enemigos y la escena lo convierte en proyectil
export interface ProjectileShot {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
}

interface ProjectileKindConfig {
  texture: string;
  // Lado del body cuadrado (el body de Arcade no rota, así que se mantiene cuadrado y centrado)
  bodySize: number;
  damage: number;
  // Gira la textura hacia donde viaja (formas alargadas, como el carámbano)
  alignToVelocity: boolean;
  // Color de las partículas al chocar
  impactColor: number;
  draw: (g: Phaser.GameObjects.Graphics) => { width: number; height: number };
}

// Tipos de proyectil: comparten pool, física y ciclo de vida; solo cambian aspecto y daño
const PROJECTILE_KINDS = {
  // Bola de energía de las torretas
  orb: {
    texture: 'projectile',
    bodySize: 10,
    damage: 1,
    alignToVelocity: false,
    impactColor: 0xff7043,
    draw: (g) => {
      g.fillStyle(0xff7043);
      g.fillCircle(5, 5, 5);
      g.fillStyle(0xffe0b2);
      g.fillCircle(5, 5, 2.5);
      return { width: 10, height: 10 };
    },
  },
  // Carámbano del Rey Hielo (dibujado apuntando a la derecha)
  ice: {
    texture: 'projectile-ice',
    bodySize: 8,
    damage: 1,
    alignToVelocity: true,
    impactColor: 0xb3e5fc,
    draw: (g) => {
      g.fillStyle(0x4fc3f7);
      g.fillTriangle(0, 1, 16, 4, 0, 7);
      g.fillStyle(0xe1f5fe);
      g.fillTriangle(2, 3, 12, 4, 2, 5);
      return { width: 16, height: 8 };
    },
  },
} as const satisfies Record<string, ProjectileKindConfig>;

export type ProjectileKind = keyof typeof PROJECTILE_KINDS;

export class Projectile extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  private currentKind: ProjectileKind = 'orb';
  private expiresAt = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    Projectile.createPlaceholderTextures(scene);
    super(scene, x, y, PROJECTILE_KINDS.orb.texture);
  }

  private static createPlaceholderTextures(scene: Phaser.Scene): void {
    for (const kind of Object.values(PROJECTILE_KINDS)) {
      if (scene.textures.exists(kind.texture)) continue;

      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      const { width, height } = kind.draw(g);
      g.generateTexture(kind.texture, width, height);
      g.destroy();
    }
  }

  get kind(): ProjectileKind {
    return this.currentKind;
  }

  get damage(): number {
    return PROJECTILE_KINDS[this.currentKind].damage;
  }

  get impactColor(): number {
    return PROJECTILE_KINDS[this.currentKind].impactColor;
  }

  fire(shot: ProjectileShot, kind: ProjectileKind, time: number): void {
    const config = PROJECTILE_KINDS[kind];
    this.currentKind = kind;

    // Del pool puede salir un proyectil que antes fue de otro tipo: se reajustan textura y body
    this.setTexture(config.texture);
    this.body.setSize(config.bodySize, config.bodySize, true);
    this.setRotation(config.alignToVelocity ? Math.atan2(shot.velocityY, shot.velocityX) : 0);

    // enableBody(reset, x, y, activar, mostrar): reutiliza un proyectil que estaba "apagado" en el pool
    this.enableBody(true, shot.x, shot.y, true, true);
    this.body.setAllowGravity(false);
    this.setVelocity(shot.velocityX, shot.velocityY);
    this.expiresAt = time + LIFETIME_MS;
  }

  // Lo llama el grupo cada frame (runChildUpdate) mientras está activo
  update(time: number): void {
    if (time >= this.expiresAt) this.deactivate();
  }

  // En vez de destruirlo, se apaga y vuelve al pool para reutilizarlo en el siguiente disparo
  deactivate(): void {
    this.disableBody(true, true);
  }
}

// Pool de proyectiles: crear y destruir objetos en cada disparo es caro, así que se reciclan
export class ProjectilePool extends Phaser.Physics.Arcade.Group {
  constructor(scene: Phaser.Scene) {
    super(scene.physics.world, scene, {
      classType: Projectile,
      maxSize: POOL_SIZE,
      allowGravity: false,
      runChildUpdate: true,
    });
    // Registrar el grupo en la escena para que se ejecute su preUpdate (y con él runChildUpdate)
    scene.add.existing(this);
  }

  fire(x: number, y: number, velocityX: number, velocityY: number, kind: ProjectileKind = 'orb'): void {
    // get() devuelve un proyectil inactivo o crea uno nuevo; null si el pool está lleno
    const projectile = this.get(x, y) as Projectile | null;
    projectile?.fire({ x, y, velocityX, velocityY }, kind, this.scene.time.now);
  }

  fireMany(shots: readonly ProjectileShot[], kind: ProjectileKind): void {
    for (const shot of shots) this.fire(shot.x, shot.y, shot.velocityX, shot.velocityY, kind);
  }
}
