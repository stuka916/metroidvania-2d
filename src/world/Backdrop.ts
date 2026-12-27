import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/constants';

// Las capas se pintan a la mitad de resolución y se amplían x2, para que tengan píxeles gordos.
// Lado potencia de dos: WebGL repite la textura sin deformarla. Solo se ven las primeras VIEW_HEIGHT filas
const SIZE = 512;
const SCALE = 2;
const VIEW_HEIGHT = GAME_HEIGHT / SCALE;
const BACKDROP_DEPTH = -100;
const PARTICLE_KEY = 'backdrop-particle';

type Paint = (ctx: CanvasRenderingContext2D, random: Phaser.Math.RandomDataGenerator) => void;

interface Layer {
  // Cuánto se mueve respecto a la cámara: 0 = quieta (muy lejos), 1 = como el escenario
  factor: number;
  paint: Paint;
}

interface BackdropConfig {
  layers: Layer[];
  // Partículas de ambiente: suben (ascuas, luciérnagas) o caen (nieve)
  particles: { color: number; speedY: { min: number; max: number }; everyMs: number };
}

// ───────────────────────────── Herramientas de dibujo ─────────────────────────────

// Cielo en franjas planas, sin degradado suave
function bands(ctx: CanvasRenderingContext2D, colors: string[]): void {
  const height = Math.ceil(VIEW_HEIGHT / colors.length);
  colors.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, i * height, SIZE, height);
  });
}

// Ondas con un número entero de ciclos: el borde derecho encaja con el izquierdo al repetirse
function wave(x: number, cycles: number, phase = 0): number {
  return Math.sin((x / SIZE) * Math.PI * 2 * cycles + phase);
}

// Igual, pero en picos rectos (-1 a 1)
function peaks(x: number, cycles: number, phase = 0): number {
  const t = (((x / SIZE) * cycles + phase) % 1 + 1) % 1;
  return 1 - 4 * Math.abs(t - 0.5);
}

// Terreno desde una altura (que depende de x) hasta abajo, con el borde de arriba más claro
function ground(ctx: CanvasRenderingContext2D, color: string, edge: string, topAt: (x: number) => number): void {
  for (let x = 0; x < SIZE; x++) {
    const top = Math.round(topAt(x));
    ctx.fillStyle = color;
    ctx.fillRect(x, top, 1, VIEW_HEIGHT - top);
    ctx.fillStyle = edge;
    ctx.fillRect(x, top, 1, 2);
  }
}

// Triángulo a escalones con la base en baseY; height negativo = cuelga del techo.
// Se queda dentro de la textura para no cortarse en la unión
function spike(ctx: CanvasRenderingContext2D, x: number, baseY: number, halfWidth: number, height: number, color: string, light?: string): void {
  const direction = Math.sign(height);
  const length = Math.abs(height);
  const centerX = Phaser.Math.Clamp(Math.round(x), halfWidth, SIZE - halfWidth);
  for (let i = 0; i < length; i++) {
    const half = Math.round(halfWidth * (1 - i / length));
    const y = Math.round(baseY) - direction * i;
    ctx.fillStyle = color;
    ctx.fillRect(centerX - half, y, half * 2, 1);
    if (light && half > 1) {
      ctx.fillStyle = light;
      ctx.fillRect(centerX - half, y, Math.ceil(half / 2), 1);
    }
  }
}

// ───────────────────────────── Paisajes ─────────────────────────────

const night: BackdropConfig = {
  particles: { color: 0xd4e157, speedY: { min: -14, max: -4 }, everyMs: 500 },
  layers: [
    {
      factor: 0,
      paint: (ctx, random) => {
        bands(ctx, ['#141526', '#17192d', '#1b1e35', '#20243d', '#262b46', '#2d334f']);
        for (let i = 0; i < 90; i++) {
          ctx.fillStyle = random.pick(['#4a5075', '#6d749c', '#9aa1c4']);
          ctx.fillRect(random.between(0, SIZE - 1), random.between(0, 170), 1, 1);
        }
        // Luna con cráteres
        for (let y = -20; y <= 20; y++) {
          const half = Math.floor(Math.sqrt(20 * 20 - y * y));
          ctx.fillStyle = '#aab0c8';
          ctx.fillRect(310 - half, 70 + y, half * 2, 1);
        }
        ctx.fillStyle = '#8d94b0';
        ctx.fillRect(300, 60, 7, 5);
        ctx.fillRect(314, 74, 9, 6);
        ctx.fillRect(303, 79, 4, 3);
      },
    },
    { factor: 0.12, paint: (ctx) => ground(ctx, '#232842', '#2c3250', (x) => 175 - peaks(x, 3) * 34 - peaks(x, 7, 0.3) * 12) },
    { factor: 0.25, paint: (ctx) => ground(ctx, '#1d2a3a', '#263649', (x) => 215 - wave(x, 2) * 16 - wave(x, 5, 1) * 6) },
    {
      factor: 0.45,
      paint: (ctx, random) => {
        const top = (x: number) => 252 - wave(x, 3, 2) * 8;
        // Pinar: tres pisos por árbol
        for (let x = 14; x < SIZE - 14; x += random.between(16, 34)) {
          const size = random.between(9, 14);
          for (let tier = 0; tier < 3; tier++) spike(ctx, x, top(x) - tier * size * 0.8, size - tier * 2, size * 1.5, '#152230');
        }
        ground(ctx, '#152230', '#1b2c3c', top);
      },
    },
  ],
};

const ice: BackdropConfig = {
  particles: { color: 0xb3e5fc, speedY: { min: 14, max: 30 }, everyMs: 260 },
  layers: [
    { factor: 0, paint: (ctx) => bands(ctx, ['#0f0d1b', '#121226', '#151a33', '#182340', '#182340', '#151a33']) },
    {
      factor: 0.12,
      paint: (ctx, random) => {
        for (let x = 20; x < SIZE; x += random.between(26, 48)) {
          spike(ctx, x, 0, random.between(10, 18), -random.between(50, 120), '#1b2747');
          spike(ctx, x + 12, VIEW_HEIGHT, random.between(12, 22), random.between(40, 100), '#1b2747');
        }
      },
    },
    {
      factor: 0.28,
      paint: (ctx, random) => {
        // Racimos de cristales con una cara iluminada
        for (let x = 40; x < SIZE - 30; x += random.between(70, 110)) {
          spike(ctx, x - 12, VIEW_HEIGHT, 8, random.between(40, 60), '#24406a', '#2f5585');
          spike(ctx, x + 13, VIEW_HEIGHT, 9, random.between(50, 75), '#24406a', '#2f5585');
          spike(ctx, x, VIEW_HEIGHT, 11, random.between(80, 120), '#294a78', '#38659a');
        }
      },
    },
    {
      factor: 0.5,
      paint: (ctx, random) => {
        for (let x = 12; x < SIZE; x += random.between(18, 40)) spike(ctx, x, 0, random.between(6, 11), -random.between(24, 70), '#10162b', '#18213d');
        ground(ctx, '#10162b', '#1c2746', (x) => 270 - peaks(x, 5) * 9 - peaks(x, 11, 0.2) * 5);
      },
    },
  ],
};

const fire: BackdropConfig = {
  particles: { color: 0xff8f00, speedY: { min: -46, max: -20 }, everyMs: 170 },
  layers: [
    { factor: 0, paint: (ctx) => bands(ctx, ['#1c0a10', '#230c12', '#2c0f13', '#371314', '#451815', '#541f16']) },
    {
      factor: 0.12,
      paint: (ctx) => {
        // Volcanes con el cráter plano y ríos de lava
        for (const [x, half, height] of [[110, 90, 120], [350, 110, 150]]) {
          for (let y = 0; y < height; y++) {
            const width = Math.round(half * (1 - y / height) ** 1.3) + 12;
            ctx.fillStyle = '#34110f';
            ctx.fillRect(x - width, 270 - y, width * 2, 1);
          }
          ctx.fillStyle = '#a63c12';
          ctx.fillRect(x - 11, 270 - height, 22, 3);
          for (let y = 0; y < height * 0.6; y++) ctx.fillRect(x - 2 + Math.round(Math.sin(y / 9) * 4), 272 - height + y, 3, 1);
        }
        ground(ctx, '#34110f', '#4a1a12', (x) => 262 - wave(x, 3) * 6);
      },
    },
    {
      factor: 0.28,
      paint: (ctx, random) => {
        for (let x = 20; x < SIZE; x += random.between(30, 60)) spike(ctx, x, VIEW_HEIGHT, random.between(12, 20), random.between(60, 130), '#280c0e', '#32110f');
      },
    },
    { factor: 0.5, paint: (ctx) => ground(ctx, '#1b080b', '#5a1f12', (x) => 262 - peaks(x, 4) * 14 - peaks(x, 13, 0.4) * 6) },
  ],
};

const tower: BackdropConfig = {
  particles: { color: 0xc9a6ff, speedY: { min: 4, max: 12 }, everyMs: 420 }, // polvo en suspensión
  layers: [
    { factor: 0, paint: (ctx) => bands(ctx, ['#120e20', '#171228', '#1c1630', '#211a38', '#261e40', '#2a2146']) },
    {
      factor: 0.12,
      paint: (ctx) => {
        // Ventanales en arco con luz de luna
        for (let x = 32; x < SIZE; x += 128) {
          ctx.fillStyle = '#3b3160';
          ctx.fillRect(x, 82, 46, 130);
          for (let i = 0; i < 23; i++) ctx.fillRect(x + i, 82 - Math.round(Math.sqrt(23 * 23 - (23 - i) ** 2)), (23 - i) * 2, 24);
          ctx.fillStyle = '#1c1630';
          ctx.fillRect(x + 21, 60, 4, 152);
          for (const y of [96, 134, 172]) ctx.fillRect(x, y, 46, 3);
        }
      },
    },
    {
      factor: 0.28,
      paint: (ctx, random) => {
        // Cuerdas con campanas mudas
        for (let x = 24; x < SIZE - 20; x += random.between(44, 74)) {
          const length = random.between(40, 130);
          ctx.fillStyle = '#171129';
          ctx.fillRect(x, 0, 2, length);
          for (let y = 0; y < 22; y++) {
            const half = 5 + Math.round((y / 22) ** 2 * 7);
            ctx.fillRect(x + 1 - half, length + y, half * 2, 1);
          }
          ctx.fillStyle = '#33294f';
          ctx.fillRect(x - 3, length + 3, 2, 12);
        }
      },
    },
    {
      factor: 0.5,
      paint: (ctx) => {
        // Columnas cercanas
        for (let x = 50; x < SIZE; x += 128) {
          ctx.fillStyle = '#0f0b1a';
          ctx.fillRect(x, 0, 24, VIEW_HEIGHT);
          ctx.fillRect(x - 6, 0, 36, 16);
          ctx.fillRect(x - 6, 262, 36, 38);
          ctx.fillStyle = '#1d1630';
          ctx.fillRect(x + 3, 16, 3, 246);
        }
      },
    },
  ],
};

const BACKDROPS = { night, ice, fire, tower };
export type BackdropKey = keyof typeof BACKDROPS;

// ───────────────────────────── Fondo ─────────────────────────────

// Fondo de la zona: capas fijas a la pantalla cuyo dibujo se desplaza más o menos según lo lejos que estén
export class Backdrop {
  constructor(scene: Phaser.Scene, key: BackdropKey) {
    const { layers, particles } = BACKDROPS[key];

    const sprites = layers.map(({ factor, paint }, i) => {
      const texture = Backdrop.createTexture(scene, `backdrop-${key}-${i}`, paint);
      const sprite = scene.add
        .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, texture)
        .setOrigin(0)
        .setScrollFactor(0)
        .setTileScale(SCALE)
        .setDepth(BACKDROP_DEPTH + i);
      return { sprite, factor };
    });

    if (!scene.textures.exists(PARTICLE_KEY)) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff).fillRect(0, 0, 3, 3).generateTexture(PARTICLE_KEY, 3, 3);
      g.destroy();
    }
    scene.add
      .particles(0, 0, PARTICLE_KEY, {
        x: { min: 0, max: GAME_WIDTH },
        y: { min: 0, max: GAME_HEIGHT },
        speedX: { min: -12, max: 12 },
        speedY: particles.speedY,
        tint: particles.color,
        alpha: { onEmit: () => 0, onUpdate: (_particle, _key, t) => Math.sin(t * Math.PI) * 0.45 },
        lifespan: 5000,
        frequency: particles.everyMs,
        advance: 5000, // que ya haya partículas al entrar
      })
      .setScrollFactor(0)
      .setDepth(BACKDROP_DEPTH + layers.length);

    const camera = scene.cameras.main;
    const scroll = () => {
      // Píxeles de textura enteros: con decimales el dibujo temblaría
      for (const { sprite, factor } of sprites) sprite.tilePositionX = Math.round((camera.scrollX * factor) / SCALE);
    };
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, scroll);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.POST_UPDATE, scroll));
  }

  // Se pinta una sola vez por partida; la semilla fija hace que salga siempre igual
  private static createTexture(scene: Phaser.Scene, key: string, paint: Paint): string {
    if (!scene.textures.exists(key)) {
      const texture = scene.textures.createCanvas(key, SIZE, SIZE)!;
      paint(texture.getContext(), new Phaser.Math.RandomDataGenerator([key]));
      texture.refresh();
    }
    return key;
  }
}
