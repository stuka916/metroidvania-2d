import Phaser from 'phaser';

// Patrulla horizontal alrededor de un punto: da la vuelta al llegar al límite o al chocar con una pared.
// Es un comportamiento reutilizable (Dummy, Gunter...) que no mueve nada: devuelve la velocidad a aplicar
export class Patrol {
  private readonly originX: number;
  private readonly range: number;
  private readonly speed: number;
  private direction: -1 | 1 = 1;

  // range: distancia (px) a cada lado de originX; 0 = se queda quieto
  constructor(originX: number, range: number, speed: number) {
    this.originX = originX;
    this.range = range;
    this.speed = speed;
  }

  get isMoving(): boolean {
    return this.range > 0;
  }

  get facingLeft(): boolean {
    return this.direction === -1;
  }

  // Velocidad X para este frame
  update(x: number, body: Phaser.Physics.Arcade.Body): number {
    if (!this.isMoving) return 0;

    if (x <= this.originX - this.range || body.blocked.left) this.direction = 1;
    else if (x >= this.originX + this.range || body.blocked.right) this.direction = -1;

    return this.direction * this.speed;
  }

  reset(): void {
    this.direction = 1;
  }
}
