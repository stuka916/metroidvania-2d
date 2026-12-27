import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/constants';
import { MAPS } from '../config/assets';
import { JAKE_ABILITY_LIST } from '../config/abilities';
import { SCENES } from '../config/sceneKeys';
import { paintBrasalda } from '../entities/brasaldaArt';
import { getCheckpoint } from '../state/saveGame';
import { getPlayTime } from '../state/playTime';
import { countHearts, isAbilityUnlocked } from '../state/worldState';
import { Music } from '../audio/Music';
import { Menu } from '../ui/Menu';

const FADE_MS = 1200;
const EXIT_FADE_MS = 300;
const TEXTURE_KEY = 'ending-dawn';
// El paisaje se pinta a la mitad de resolución y se amplía x2, como los fondos del juego
const PIXEL = 2;
const WIDTH = GAME_WIDTH / PIXEL;
const HEIGHT = GAME_HEIGHT / PIXEL;
const LINE_DELAY_MS = 500;

// 3725000 → "1:02:05"; por debajo de una hora, "2:05"
export function formatPlayTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

// Final del juego: amanece y la forja, ya fría, sirve de maceta
export class EndingScene extends Phaser.Scene {
  private isLeaving = false;

  constructor() {
    super({ key: SCENES.ENDING });
  }

  create(): void {
    this.isLeaving = false;
    this.cameras.main.fadeIn(FADE_MS, 255, 243, 214);
    Music.play(this, 'menu');

    this.createLandscape();
    this.add.image(0, 0, TEXTURE_KEY).setOrigin(0).setScale(PIXEL);

    this.add
      .text(GAME_WIDTH / 2, 70, 'FIN', { fontFamily: 'Georgia, serif', fontSize: '64px', color: '#fff3d6', stroke: '#5b2a3c', strokeThickness: 10 })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, 122, 'La forja se ha apagado y vuelve a amanecer', {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#ffffff',
        stroke: '#5b2a3c',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    this.createSummary();

    this.add.rectangle(GAME_WIDTH / 2, 535, 420, 96, 0x2a1626, 0.8).setStrokeStyle(2, 0xffd08a);
    new Menu(this, GAME_WIDTH / 2, 513, [
      { label: 'Seguir explorando', onSelect: () => this.leave(() => this.scene.start(SCENES.GAME, getCheckpoint(this.registry))) },
      { label: 'Menú principal', onSelect: () => this.leave(() => this.scene.start(SCENES.MAIN_MENU)) },
    ]);
  }

  private createSummary(): void {
    const abilities = JAKE_ABILITY_LIST.filter((ability) => isAbilityUnlocked(this.registry, ability)).length;
    const lines: [string, string][] = [
      ['Tiempo de partida', formatPlayTime(getPlayTime(this.registry))],
      ['Corazones', `${countHearts(this.registry)} de ${this.countAllHearts()}`],
      ['Habilidades', `${abilities} de ${JAKE_ABILITY_LIST.length}`],
    ];

    this.add.rectangle(215, 235, 350, 124, 0x2a1626, 0.8).setStrokeStyle(2, 0xffd08a);
    lines.forEach(([label, value], i) => {
      const y = 197 + i * 38;
      const style = { fontFamily: 'monospace', fontSize: '18px' };
      const texts = [
        this.add.text(60, y, label, { ...style, color: '#ffffff' }).setOrigin(0, 0.5),
        this.add.text(370, y, value, { ...style, color: '#ffeb3b' }).setOrigin(1, 0.5),
      ];
      for (const text of texts) text.setAlpha(0);
      // Aparecen de una en una
      this.tweens.add({ targets: texts, alpha: 1, duration: 400, delay: FADE_MS + i * LINE_DELAY_MS });
    });
  }

  // Se cuentan en los mapas: si se añaden corazones en Tiled, el total se actualiza solo
  private countAllHearts(): number {
    let total = 0;
    for (const key of Object.keys(MAPS)) {
      const map = this.cache.tilemap.get(key)?.data as { layers: { objects?: { type: string }[] }[] } | undefined;
      for (const layer of map?.layers ?? []) total += layer.objects?.filter((object) => object.type === 'heart').length ?? 0;
    }
    return total;
  }

  private leave(go: () => void): void {
    if (this.isLeaving) return;
    this.isLeaving = true;
    this.cameras.main.fadeOut(EXIT_FADE_MS, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, go);
  }

  private createLandscape(): void {
    if (this.textures.exists(TEXTURE_KEY)) return;
    const texture = this.textures.createCanvas(TEXTURE_KEY, WIDTH, HEIGHT)!;
    const ctx = texture.getContext();
    const rect = (x: number, y: number, width: number, height: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), width, height);
    };

    // Cielo del amanecer en franjas, y el sol asomando tras las colinas
    const sky = ['#4b3a6b', '#6d4577', '#95527c', '#bd6679', '#de8273', '#f3a56f', '#ffc97c'];
    sky.forEach((color, i) => rect(0, i * 30, WIDTH, 30, color));
    for (let y = -34; y <= 34; y++) {
      const half = Math.floor(Math.sqrt(34 * 34 - y * y));
      rect(135 - half, 188 + y, half * 2, 1, '#fff0b8');
    }

    // Tres filas de colinas, de lejos a cerca
    const hills: [string, string, (x: number) => number][] = [
      ['#8a5570', '#a86a7a', (x) => 190 - Math.sin(x / 38) * 12 - Math.sin(x / 15) * 3],
      ['#5c4a5e', '#776072', (x) => 214 - Math.sin(x / 55 + 2) * 12],
      ['#3d5a4c', '#5f8a5e', (x) => 238 - Math.sin(x / 90 + 1) * 5],
    ];
    for (const [color, edge, top] of hills) {
      for (let x = 0; x < WIDTH; x++) {
        rect(x, top(x), 1, HEIGHT, color);
        rect(x, top(x), 1, 2, edge);
      }
    }

    // Flores silvestres
    const random = new Phaser.Math.RandomDataGenerator(['ending']);
    for (let i = 0; i < 46; i++) {
      const x = random.between(4, WIDTH - 5);
      const y = random.between(248, 294);
      rect(x, y, 1, 4, '#7fae6a');
      rect(x - 1, y - 2, 3, 2, random.pick(['#ffd76a', '#f4a6b8', '#e8e4ff']));
    }

    // Brasalda, fría: los tonos de fuego pasan a gris y le crecen plantas en la chimenea y en el yunque
    const embers = new Set(['#d9622b', '#f59a32', '#ffd76a', '#fff3b8']);
    const originX = 320;
    const originY = 206;
    paintBrasalda('vent').forEach((row, y) =>
      row.forEach((color, x) => {
        if (color) rect(originX + x, originY + y, 1, 1, embers.has(color) ? '#2b2733' : color);
      }),
    );
    const plant = (x: number, y: number, height: number, petal: string) => {
      rect(x, y - height, 1, height, '#5f8a5e');
      rect(x + 1, y - Math.round(height / 2), 2, 1, '#7fae6a');
      rect(x - 1, y - height - 2, 3, 3, petal);
      rect(x, y - height - 1, 1, 1, '#fff3d6');
    };
    plant(originX + 7, originY + 11, 9, '#f4a6b8');
    plant(originX + 10, originY + 11, 6, '#ffd76a');
    plant(originX + 18, originY + 8, 7, '#e8e4ff');
    plant(originX + 27, originY + 8, 10, '#f4a6b8');
    texture.refresh();
  }
}
