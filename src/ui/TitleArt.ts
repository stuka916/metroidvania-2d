import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/constants';
import { HERO_CENTER_X, HERO_CENTER_Y, HERO_GRID_HEIGHT, HERO_GRID_WIDTH, HERO_GRIP_X, paintFinn, paintJake, type PixelGrid } from './titleHeroes';

const CENTER_X = GAME_WIDTH / 2;

// Fondo: rayos que giran despacio desde detrás del título
const RAYS_Y = 200;
const RAY_COUNT = 18;
const RAY_RADIUS = 800;
const RAYS_TURN_MS = 90000;
const SKY_COLOR = 0x1e88e5;
const RAY_COLOR = 0x4fc3f7;

const TITLE = 'FINN Y JAKE';
const TITLE_Y = 118;
const TITLE_FONT_SIZE = 92;
const TITLE_WIDTH = 640;
const WORD_GAP = 26;

const SWORD_Y = 200;

const RIBBON_TEXT = 'una aventura metroidvania';
const RIBBON_Y = 274;
const RIBBON_HALF_WIDTH = 215;
const RIBBON_HEIGHT = 40;
const RIBBON_CURVE = 16;

const HERO_SCALE = 2;
// Del centro de cada personaje al borde de la cinta, donde la agarran sus manos
const HERO_GAP = (HERO_GRIP_X - HERO_CENTER_X) * HERO_SCALE;
const FLOAT_PX = 6;
const FLOAT_MS = 1100;

// Portada del menú: rayos, título tallado, espada y una cinta que sujetan Finn y Jake.
// Todo se dibuja en tiempo de ejecución
export function createTitleArt(scene: Phaser.Scene): void {
  createRays(scene);
  createSword(scene);
  createTitle(scene);

  // Cinta y personajes van en un mismo grupo: flotan a la vez y las manos no se despegan de la cinta
  const group = scene.add.container(0, 0, [
    ...createRibbon(scene),
    createHero(scene, CENTER_X - RIBBON_HALF_WIDTH - HERO_GAP, RIBBON_Y - 2, createHeroImage(scene, 'title-finn', paintFinn), -1),
    createHero(scene, CENTER_X + RIBBON_HALF_WIDTH + HERO_GAP, RIBBON_Y - 2, createHeroImage(scene, 'title-jake', paintJake).setScale(-HERO_SCALE, HERO_SCALE), 1),
  ]);
  scene.tweens.add({ targets: group, y: -FLOAT_PX, duration: FLOAT_MS, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

// Para voltear un personaje se usa la escala negativa: setFlipX giraría sobre el centro de la imagen, no sobre el suyo.
// Convierte la rejilla de píxeles en textura (una sola vez) y la coloca con el centro del personaje en (0, 0)
function createHeroImage(scene: Phaser.Scene, key: string, paint: () => PixelGrid): Phaser.GameObjects.Image {
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    paint().forEach((row, y) =>
      row.forEach((color, x) => {
        if (color) g.fillStyle(Phaser.Display.Color.HexStringToColor(color).color).fillRect(x, y, 1, 1);
      }),
    );
    g.generateTexture(key, HERO_GRID_WIDTH, HERO_GRID_HEIGHT);
    g.destroy();
  }
  return scene.add.image(0, 0, key).setScale(HERO_SCALE).setOrigin(HERO_CENTER_X / HERO_GRID_WIDTH, HERO_CENTER_Y / HERO_GRID_HEIGHT);
}

function createRays(scene: Phaser.Scene): void {
  scene.add.rectangle(CENTER_X, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, SKY_COLOR);

  const rays = scene.add.graphics({ x: CENTER_X, y: RAYS_Y });
  rays.fillStyle(RAY_COLOR);
  const step = (Math.PI * 2) / RAY_COUNT;
  for (let i = 0; i < RAY_COUNT; i++) {
    const from = i * step;
    const to = from + step / 2;
    rays.fillTriangle(
      0, 0,
      Math.cos(from) * RAY_RADIUS, Math.sin(from) * RAY_RADIUS,
      Math.cos(to) * RAY_RADIUS, Math.sin(to) * RAY_RADIUS,
    );
  }
  scene.tweens.add({ targets: rays, angle: 360, duration: RAYS_TURN_MS, repeat: -1 });

  // Resplandor central: círculos translúcidos superpuestos
  const glow = scene.add.graphics();
  glow.fillStyle(0xffffff, 0.09);
  for (let radius = 330; radius >= 60; radius -= 30) glow.fillEllipse(CENTER_X, RAYS_Y, radius * 2.4, radius * 1.3);
}

function createSword(scene: Phaser.Scene): void {
  const g = scene.add.graphics({ x: CENTER_X, y: SWORD_Y });
  // Hoja: contorno, metal claro y mitad inferior en sombra
  g.fillStyle(0x263238).fillPoints(points([-215, -14, 290, -14, 326, 0, 290, 14, -215, 14]), true);
  g.fillStyle(0xcfd8dc).fillPoints(points([-215, -10, 288, -10, 317, 0, -215, 0]), true);
  g.fillStyle(0x90a4ae).fillPoints(points([-215, 0, 317, 0, 288, 10, -215, 10]), true);
  // Empuñadura
  g.fillStyle(0x3e2723).fillRect(-302, -10, 80, 20);
  g.fillStyle(0x6d4c41);
  for (let x = -298; x < -226; x += 14) g.fillRect(x, -7, 9, 14);
  // Guarda con gema y pomo
  g.fillStyle(0x7a3e00).fillPoints(points([-236, -40, -210, -32, -214, 0, -210, 32, -236, 40, -228, 0]), true);
  g.fillStyle(0xfb8c00).fillPoints(points([-232, -34, -214, -28, -218, 0, -214, 28, -232, 34, -224, 0]), true);
  g.fillStyle(0x0d47a1).fillCircle(-221, 0, 9);
  g.fillStyle(0x64b5f6).fillCircle(-223, -2, 4);
  g.fillStyle(0x7a3e00).fillCircle(-310, 0, 17);
  g.fillStyle(0xffb300).fillCircle(-310, 0, 13);
  g.fillStyle(0xffecb3).fillCircle(-314, -4, 4);
}

// Cada letra es un texto aparte, para ladearlas un poco y agrandar la inicial de cada palabra
function createTitle(scene: Phaser.Scene): void {
  const title = scene.add.container(CENTER_X, TITLE_Y);
  let x = 0;

  [...TITLE].forEach((char, i) => {
    if (char === ' ') {
      x += WORD_GAP;
      return;
    }
    const isInitial = i === 0 || TITLE[i - 1] === ' ';
    const letter = scene.add
      .text(x, 0, char, {
        fontFamily: 'Georgia, "Times New Roman", serif',
        fontSize: `${isInitial ? TITLE_FONT_SIZE * 1.25 : TITLE_FONT_SIZE}px`,
        fontStyle: 'bold',
        stroke: '#3b0a0a',
        strokeThickness: 12,
      })
      .setOrigin(0, 0.5)
      .setAngle(i % 2 === 0 ? -2 : 2);
    // Piedra roja: clara por arriba y oscura por abajo
    const gradient = letter.context.createLinearGradient(0, letter.height * 0.2, 0, letter.height * 0.8);
    gradient.addColorStop(0, '#ff8a70');
    gradient.addColorStop(0.45, '#e53935');
    gradient.addColorStop(1, '#8e1b1b');
    letter.setFill(gradient).setShadow(0, 5, '#3b0a0a', 0, true, false);
    title.add(letter);
    x += letter.width - 10;
  });

  // Centrado, y con el mismo ancho sea cual sea la fuente que tenga el sistema
  for (const letter of title.list as Phaser.GameObjects.Text[]) letter.x -= x / 2;
  title.setScale(TITLE_WIDTH / x);
  scene.tweens.add({ targets: title, y: TITLE_Y - 4, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

// Altura de la cinta en cada punto (u de -1 a 1): cuelga un poco por el centro
function ribbonY(u: number): number {
  return RIBBON_Y + RIBBON_CURVE * (1 - u * u);
}

function createRibbon(scene: Phaser.Scene): Phaser.GameObjects.GameObject[] {
  const g = scene.add.graphics();
  const half = RIBBON_HEIGHT / 2;

  // Puntas dobladas hacia atrás, acabadas en pico
  for (const side of [-1, 1]) {
    const x = CENTER_X + side * RIBBON_HALF_WIDTH;
    const tail = points([
      x - side * 36, RIBBON_Y + 14, x + side * 20, RIBBON_Y + 26, x + side * 8, RIBBON_Y + 46,
      x + side * 22, RIBBON_Y + 68, x - side * 36, RIBBON_Y + 54,
    ]);
    g.fillStyle(0xa5c9ad).fillPoints(tail, true);
    g.lineStyle(3, 0x37474f).strokePoints(tail, true, true);
  }

  const top: number[] = [];
  const bottom: number[] = [];
  for (let u = -1; u <= 1.001; u += 0.1) {
    const x = CENTER_X + u * RIBBON_HALF_WIDTH;
    top.push(x, ribbonY(u) - half);
    bottom.unshift(x, ribbonY(u) + half);
  }
  const band = points([...top, ...bottom]);
  g.fillStyle(0xe3f4dc).fillPoints(band, true);
  g.lineStyle(3, 0x37474f).strokePoints(band, true, true);

  // El texto sigue la curva letra a letra
  const spacing = (RIBBON_HALF_WIDTH * 2 - 50) / RIBBON_TEXT.length;
  const letters = [...RIBBON_TEXT].map((char, i) => {
    const x = CENTER_X + (i - (RIBBON_TEXT.length - 1) / 2) * spacing;
    const u = (x - CENTER_X) / RIBBON_HALF_WIDTH;
    return scene.add
      .text(x, ribbonY(u), char, {
        fontFamily: '"Comic Sans MS", "Chalkboard SE", cursive',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#263238',
      })
      .setOrigin(0.5)
      .setRotation(Math.atan((-2 * RIBBON_CURVE * u) / RIBBON_HALF_WIDTH));
  });
  return [g, ...letters];
}

// Personaje con un ala a la espalda. side: lado de la pantalla (-1 izquierda, 1 derecha)
function createHero(
  scene: Phaser.Scene,
  x: number,
  y: number,
  image: Phaser.GameObjects.Image,
  side: -1 | 1,
): Phaser.GameObjects.Container {
  const wings = [-24, 6].map((angle, i) => {
    const wing = scene.add.graphics({ x: side * 14, y: 2 + i * 8 });
    for (const [color, grow] of [[0x9a6a00, 2], [0xffe082, 0]] as const) {
      wing.fillStyle(color);
      // Tres plumas, de más larga a más corta
      [54, 44, 32].forEach((length, feather) => {
        wing.fillEllipse(side * (length / 2 + 4), -16 + feather * 10, length + grow * 2, 13 + grow * 2);
      });
    }
    wing.setAngle(side * angle).setScale(1 - i * 0.2);
    scene.tweens.add({ targets: wing, angle: side * (angle - 16), duration: 260, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return wing;
  });

  return scene.add.container(x, y, [...wings, image]);
}

function points(coords: readonly number[]): Phaser.Math.Vector2[] {
  const result: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < coords.length; i += 2) result.push(new Phaser.Math.Vector2(coords[i], coords[i + 1]));
  return result;
}
