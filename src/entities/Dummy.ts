import Phaser from 'phaser';
import { Enemy } from './Enemy';
import { Patrol } from './behaviors/Patrol';

const TEXTURE_KEY = 'dummy';
const WIDTH = 28;
const HEIGHT = 36;
const BODY_COLOR = 0xab47bc;

const DEFAULT_MAX_HEALTH = 5;
const PATROL_SPEED = 60;

export interface DummyOptions {
  maxHealth?: number;
  // Distancia (px) que patrulla a cada lado de su punto de aparición; 0 = se queda quieto
  patrolRange?: number;
}

// Muñeco de práctica sin spritesheet (textura generada en tiempo de ejecución)
export class Dummy extends Enemy {
  private readonly patrol: Patrol;

  constructor(scene: Phaser.Scene, x: number, y: number, options: DummyOptions = {}) {
    Dummy.createPlaceholderTexture(scene);
    super(scene, x, y, TEXTURE_KEY, { maxHealth: options.maxHealth ?? DEFAULT_MAX_HEALTH, particleColor: BODY_COLOR });
    this.patrol = new Patrol(x, options.patrolRange ?? 0, PATROL_SPEED);
  }

  private static createPlaceholderTexture(scene: Phaser.Scene): void {
    if (scene.textures.exists(TEXTURE_KEY)) return;

    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(BODY_COLOR);
    g.fillRect(0, 0, WIDTH, HEIGHT);
    g.fillStyle(0x000000);
    g.fillRect(6, 10, 4, 4);
    g.fillRect(WIDTH - 10, 10, 4, 4);
    g.generateTexture(TEXTURE_KEY, WIDTH, HEIGHT);
    g.destroy();
  }

  protected updateBehavior(): void {
    this.setVelocityX(this.patrol.update(this.x, this.body));
    if (this.patrol.isMoving) this.setFlipX(this.patrol.facingLeft);
  }

  protected onRespawn(): void {
    this.patrol.reset();
  }
}
