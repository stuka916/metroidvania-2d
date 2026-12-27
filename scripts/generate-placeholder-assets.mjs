// Genera recursos provisionales para el prototipo (sin dependencias, solo Node):
//   - public/assets/images/tileset.png        → 4 baldosas de 32x32
//   - public/assets/images/finn.png           → Finn el Humano, jugador (frames de 48x48, una fila por animación)
//   - public/assets/images/gunter.png         → Gunter, enemigo base (frames de 32x32)
//   - public/assets/images/ice-king.png       → Rey Hielo, jefe de zona (frames de 64x64)
//   - public/assets/tilemaps/level1.json      → mapas en formato Tiled JSON (ábrelos y edítalos con Tiled)
//   - public/assets/tilemaps/level2.json
//   - public/assets/tilemaps/level3.json
//   - public/assets/tilemaps/level4.json
//   - public/assets/audio/*.wav               → efectos de sonido estéreo sintetizados
//
// Uso: npm run assets:generate            (solo crea los archivos que faltan: nunca pisa arte ya existente)
//      npm run assets:generate -- --force (regenera y sobrescribe todos)

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'public', 'assets');
const FORCE = process.argv.includes('--force');

// Si el archivo ya existe (quizá dibujado o editado a mano) no se toca, salvo con --force
function exists(relativePath) {
  if (!existsSync(join(ASSETS, relativePath)) || FORCE) return false;
  console.log(`  – ${relativePath} ya existe (usa --force para regenerarlo)`);
  return true;
}

// build: función que crea el contenido; solo se ejecuta si de verdad hay que escribir el archivo
function write(relativePath, build) {
  if (exists(relativePath)) return;
  const fullPath = join(ASSETS, relativePath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, build());
  console.log('  ✓', relativePath);
}

// Generador pseudoaleatorio con semilla: los recursos salen idénticos en cada ejecución
function seededRandom(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

// ───────────────────────────── Tileset (PNG) ─────────────────────────────

const TILE = 32;
// Índices de baldosa (gid en Tiled: índice + 1)
const T = { GRASS: 1, DIRT: 2, WOOD: 3, STONE: 4 };

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function encodePng(width, height, rgba) {
  // Cada fila empieza con un byte de filtro (0 = sin filtro)
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits por canal
  header[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function generateTileset() {
  const count = Object.keys(T).length;
  const width = TILE * count;
  const pixels = Buffer.alloc(width * TILE * 4);
  const random = seededRandom(42);

  const setPixel = (x, y, [r, g, b]) => {
    const i = (y * width + x) * 4;
    pixels[i] = r;
    pixels[i + 1] = g;
    pixels[i + 2] = b;
    pixels[i + 3] = 255;
  };
  const shade = ([r, g, b], amount) => [r, g, b].map((c) => Math.max(0, Math.min(255, c + amount)));

  const painters = {
    [T.GRASS]: (x, y) => {
      if (y < 6) return shade([76, 175, 80], y === 0 ? 30 : 0);
      if (y < 8 && random() < 0.4) return [56, 142, 60];
      return shade([109, 76, 65], random() < 0.12 ? -20 : 0);
    },
    [T.DIRT]: () => shade([93, 64, 55], random() < 0.15 ? -18 : 0),
    [T.WOOD]: (x, y) => {
      if (y === 0 || y === TILE - 1 || x === 0 || x === TILE - 1) return [78, 52, 46];
      if (y % 8 === 0) return [109, 76, 65];
      return shade([141, 110, 99], random() < 0.08 ? -12 : 0);
    },
    [T.STONE]: (x, y) => {
      const row = Math.floor(y / 8);
      const offset = row % 2 === 0 ? 0 : 8;
      if (y % 8 === 0 || (x + offset) % 16 === 0) return [69, 90, 100];
      return shade([96, 125, 139], random() < 0.1 ? -14 : 0);
    },
  };

  for (const [index, paint] of Object.entries(painters)) {
    const originX = (Number(index) - 1) * TILE;
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) setPixel(originX + x, y, paint(x, y));
    }
  }

  write('images/tileset.png', () => encodePng(width, TILE, pixels));
}

// ───────────────────────────── Spritesheets de personajes (PNG) ─────────────────────────────
//
// Cada hoja es una rejilla de frames cuadrados con una fila por animación, en el MISMO orden que
// las filas (row) de src/config/assets.ts. Todo se dibuja mirando a la derecha: el juego voltea con setFlipX.
// Los personajes se dibujan con rectángulos en un lienzo del tamaño de un frame y luego se copian a la
// hoja, opcionalmente girados (para caídas y tambaleos)

const rgb = (hex, alpha = 255) => [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff, alpha];

// Lienzo de un frame: coordenadas locales (0..size-1); lo que se sale se recorta
function frameCanvas(size) {
  const data = Buffer.alloc(size * size * 4);
  const rect = (x, y, w, h, [r, g, b, a]) => {
    x = Math.round(x);
    y = Math.round(y);
    for (let py = Math.max(0, y); py < Math.min(size, y + h); py++) {
      for (let px = Math.max(0, x); px < Math.min(size, x + w); px++) {
        const i = (py * size + px) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = a;
      }
    }
  };
  // Círculo relleno (para orbes y brillos)
  const circle = (cx, cy, radius, color) => {
    for (let y = -radius; y <= radius; y++) {
      const half = Math.floor(Math.sqrt(radius * radius - y * y));
      rect(cx - half, cy + y, half * 2 + 1, 1, color);
    }
  };
  return { size, data, rect, circle };
}

// Copia el lienzo a la celda (col, row) de la hoja, girado `angle` radianes alrededor del centro del
// frame (vecino más cercano: se conserva el pixel art) y desplazado dy en vertical
function blit(sheet, sheetWidth, col, row, canvas, angle, dy) {
  const { size, data } = canvas;
  const center = size / 2;
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Transformación inversa: de qué pixel del lienzo viene este pixel del frame
      const rx = x + 0.5 - center;
      const ry = y + 0.5 - dy - center;
      const sx = Math.floor(rx * cos - ry * sin + center);
      const sy = Math.floor(rx * sin + ry * cos + center);
      if (sx < 0 || sy < 0 || sx >= size || sy >= size) continue;

      const from = (sy * size + sx) * 4;
      if (data[from + 3] === 0) continue;
      const to = ((row * size + y) * sheetWidth + col * size + x) * 4;
      data.copy(sheet, to, from, from + 4);
    }
  }
}

// poses: { animación: [pose por frame] } en el orden de las filas. paint(canvas, pose) dibuja un frame.
// pose.angle gira el frame; el personaje (body de w x h centrado) se "apoya" en el borde inferior de su body
function generateSpritesheet({ path, frame, columns, body, poses, paint }) {
  write(path, () => {
    const rows = Object.values(poses);
    const width = frame * columns;
    const pixels = Buffer.alloc(width * frame * rows.length * 4); // todo transparente
    const floorY = frame / 2 + body.h / 2;

    rows.forEach((frames, row) => {
      if (frames.length > columns) throw new Error(`${path}: la fila ${row} tiene más frames que columnas`);
      frames.forEach((pose, col) => {
        const canvas = frameCanvas(frame);
        paint(canvas, pose);

        const angle = pose.angle ?? 0;
        // Al girar, la mitad de la altura cambia: se baja (o sube) para que siga tocando el suelo
        const halfHeight = (body.w * Math.abs(Math.sin(angle)) + body.h * Math.abs(Math.cos(angle))) / 2;
        const dy = angle === 0 ? 0 : Math.round(floorY - (frame / 2 + halfHeight));
        blit(pixels, width, col, row, canvas, angle, dy);
      });
    });

    return encodePng(width, frame * rows.length, pixels);
  });
}

// ── Finn el Humano ──
// Debe coincidir con PLAYER_SHEET / PLAYER_ANIMATIONS: frame 48x48, body de 24x40 centrado (x 12..36, y 4..44)
const FINN = {
  hat: rgb(0xfafafa),
  hatEdge: rgb(0xb0bec5),
  skin: rgb(0xffcc99),
  eye: rgb(0x212121),
  mouth: rgb(0xc62828),
  shirt: rgb(0x4fc3f7),
  shorts: rgb(0x1565c0),
  sock: rgb(0xffffff),
  shoe: rgb(0x263238),
  backpack: rgb(0x66bb6a),
  backpackDark: rgb(0x2e7d32),
  blade: rgb(0xffd54f),
  bladeShine: rgb(0xfff8e1),
  hilt: rgb(0x8d6e63),
  streak: [255, 241, 118, 140],
};

//   bob: baja el torso · stretch: estira (+) o aplasta (-) el torso · lean: desplaza el torso
//   legs: desplazamiento [x, y] de cada pierna · sword: 'up' | 'forward' | 'down' · streak: estela del dash
const FINN_POSES = {
  idle: [{ bob: 0 }, { bob: 1 }, { bob: 2 }, { bob: 1 }],
  run: [
    { lean: 2, legs: [[-4, 0], [4, -2]] },
    { lean: 2, bob: 1, legs: [[-2, 0], [2, 0]] },
    { lean: 2, legs: [[0, -2], [0, 0]] },
    { lean: 2, legs: [[4, -2], [-4, 0]] },
    { lean: 2, bob: 1, legs: [[2, 0], [-2, 0]] },
    { lean: 2, legs: [[0, 0], [0, -2]] },
  ],
  jump: [{ stretch: 3, legs: [[1, -4], [-1, -4]] }, { stretch: 2, legs: [[1, -6], [-1, -6]] }],
  fall: [{ stretch: -1, legs: [[-3, 0], [3, 0]] }, { stretch: -2, legs: [[-4, 0], [4, 0]] }],
  dash: [
    { lean: 4, stretch: -4, streak: 6, legs: [[-4, -3], [0, -3]] },
    { lean: 5, stretch: -5, streak: 11, legs: [[-5, -3], [0, -3]] },
    { lean: 3, stretch: -3, streak: 5, legs: [[-3, -2], [0, -2]] },
  ],
  attack: [
    { lean: -1, sword: 'up' },
    { lean: 2, sword: 'forward', legs: [[-3, 0], [3, 0]] },
    { lean: 1, sword: 'down', legs: [[-2, 0], [2, 0]] },
  ],
  hurt: [
    { lean: -3, stretch: -2, hurt: true },
    { lean: -2, stretch: -1, hurt: true },
  ],
};

function paintFinn(c, pose) {
  const { bob = 0, stretch = 0, lean = 0, legs = [[0, 0], [0, 0]], sword, streak = 0, hurt = false } = pose;
  const LEG_H = 12;
  const feetY = 44;
  const x0 = 12 + lean;
  const top = 4 + bob - stretch;
  const waist = feetY - LEG_H; // el torso siempre acaba a la altura de la cintura

  if (streak > 0) {
    c.rect(x0 - streak - 2, top + 16, streak, 2, FINN.streak);
    c.rect(x0 - streak - 6, top + 22, streak, 2, FINN.streak);
  }

  // Piernas (no se inclinan con el torso): piel, calcetín largo y zapato
  [12 + 5, 12 + 14].forEach((legX, i) => {
    const [lx, ly] = legs[i];
    const legTop = feetY - LEG_H + ly;
    c.rect(legX + lx, legTop, 5, 3, FINN.skin);
    c.rect(legX + lx, legTop + 3, 5, 7, FINN.sock);
    c.rect(legX + lx, legTop + 10, 6, 2, FINN.shoe);
  });

  // Mochila verde a la espalda
  c.rect(x0 - 1, top + 14, 6, 11, FINN.backpack);
  c.rect(x0 - 1, top + 14, 6, 1, FINN.backpackDark);
  c.rect(x0, top + 19, 4, 1, FINN.backpackDark);

  // Camiseta azul, pantalón corto y correa de la mochila
  c.rect(x0 + 3, top + 14, 18, waist - top - 17, FINN.shirt);
  c.rect(x0 + 3, waist - 3, 18, 3, FINN.shorts);
  c.rect(x0 + 6, top + 14, 2, waist - top - 17, FINN.backpackDark);

  // Gorro blanco con orejitas
  c.rect(x0 + 1, top + 1, 22, 14, FINN.hatEdge);
  c.rect(x0 + 2, top + 2, 20, 12, FINN.hat);
  c.rect(x0 + 3, top - 1, 4, 3, FINN.hatEdge);
  c.rect(x0 + 4, top, 2, 2, FINN.hat);
  c.rect(x0 + 16, top - 1, 4, 3, FINN.hatEdge);
  c.rect(x0 + 17, top, 2, 2, FINN.hat);

  // Cara asomando por el gorro, hacia delante
  c.rect(x0 + 9, top + 5, 12, 8, FINN.skin);
  if (hurt) {
    c.rect(x0 + 11, top + 8, 3, 1, FINN.eye);
    c.rect(x0 + 16, top + 8, 3, 1, FINN.eye);
    c.rect(x0 + 13, top + 10, 4, 2, FINN.mouth);
  } else {
    c.rect(x0 + 12, top + 7, 2, 2, FINN.eye);
    c.rect(x0 + 17, top + 7, 2, 2, FINN.eye);
    c.rect(x0 + 13, top + 10, 1, 1, FINN.eye);
    c.rect(x0 + 14, top + 11, 3, 1, FINN.eye);
    c.rect(x0 + 17, top + 10, 1, 1, FINN.eye);
  }

  // Brazo delantero y espada dorada
  const drawHilt = (hx, hy) => c.rect(hx - 1, hy - 1, 3, 3, FINN.hilt);
  if (sword === 'up') {
    c.rect(x0 + 18, top + 12, 3, 5, FINN.skin);
    const [hx, hy] = [x0 + 20, top + 11];
    for (let i = 1; i <= 10; i++) c.rect(hx + i, hy - i, 2, 2, FINN.blade);
    drawHilt(hx, hy);
  } else if (sword === 'forward') {
    c.rect(x0 + 19, top + 17, 5, 3, FINN.skin);
    const [hx, hy] = [x0 + 24, top + 18];
    c.rect(hx + 2, hy - 1, 11, 3, FINN.blade);
    c.rect(hx + 2, hy - 1, 11, 1, FINN.bladeShine);
    drawHilt(hx, hy);
  } else if (sword === 'down') {
    c.rect(x0 + 19, top + 17, 3, 4, FINN.skin);
    const [hx, hy] = [x0 + 21, top + 21];
    for (let i = 1; i <= 9; i++) c.rect(hx + i, hy + i, 2, 2, FINN.blade);
    drawHilt(hx, hy);
  } else {
    c.rect(x0 + 18, top + 16, 3, 8, FINN.skin);
  }
}

// ── Gunter ──
// Debe coincidir con GUNTER_SHEET / GUNTER_ANIMATIONS: frame 32x32, body de 20x24 centrado (x 6..26, y 4..28)
const GUNTER = {
  black: rgb(0x263238),
  white: rgb(0xfafafa),
  beak: rgb(0xffa726),
  eye: rgb(0x111111),
};

const GUNTER_POSES = {
  idle: [{ bob: 0 }, { bob: 1 }],
  // Anda de lado a lado, como un pingüino
  walk: [{ lean: -1, feet: [2, 0] }, { bob: 1 }, { lean: 1, feet: [0, 2] }, { bob: 1 }],
  hurt: [{ lean: -2, hurt: true }, { lean: -1, bob: 1, hurt: true }],
  // Se cae de espaldas
  fall: [{ angle: -0.4 }, { angle: -0.9, hurt: true }, { angle: -1.3, hurt: true }, { angle: -Math.PI / 2, hurt: true }],
};

function paintGunter(c, pose) {
  const { bob = 0, lean = 0, feet = [0, 0], hurt = false } = pose;
  const x0 = 6 + lean;
  const top = 4 + bob;
  const bottom = 28;

  c.rect(x0 + 4, bottom - 3 - feet[0], 5, 3, GUNTER.beak);
  c.rect(x0 + 11, bottom - 3 - feet[1], 5, 3, GUNTER.beak);

  c.rect(x0 + 5, top, 10, 2, GUNTER.black);
  c.rect(x0 + 2, top + 2, 16, bottom - 3 - top - 2, GUNTER.black);
  c.rect(x0, top + 9, 3, 8, GUNTER.black); // aleta

  // Cara y barriga blancas (hacia delante)
  c.rect(x0 + 8, top + 3, 9, 5, GUNTER.white);
  c.rect(x0 + 7, top + 8, 10, bottom - 3 - top - 10, GUNTER.white);

  if (hurt) {
    c.rect(x0 + 9, top + 5, 3, 1, GUNTER.eye);
    c.rect(x0 + 13, top + 5, 3, 1, GUNTER.eye);
    c.rect(x0 + 16, top + 5, 4, 1, GUNTER.beak);
    c.rect(x0 + 16, top + 7, 4, 1, GUNTER.beak);
  } else {
    c.rect(x0 + 10, top + 4, 2, 2, GUNTER.eye);
    c.rect(x0 + 14, top + 4, 2, 2, GUNTER.eye);
    c.rect(x0 + 16, top + 6, 4, 2, GUNTER.beak);
  }
}

// ── Rey Hielo ──
// Debe coincidir con ICE_KING_SHEET / ICE_KING_ANIMATIONS: frame 64x64, body de 32x44 centrado (x 16..48, y 10..54).
// La mano levantada de "cast" está en (50, 16) del frame = HAND_OFFSET de src/entities/IceKing.ts
const ICE_KING = {
  skin: rgb(0x90caf9),
  skinDark: rgb(0x5c9ce6),
  robe: rgb(0x1565c0),
  robeDark: rgb(0x0d47a1),
  beard: rgb(0xfafafa),
  beardShade: rgb(0xcfd8dc),
  crown: rgb(0xffca28),
  gem: rgb(0xe53935),
  eyeWhite: rgb(0xffffff),
  pupil: rgb(0x212121),
  ice: rgb(0xe1f5fe, 220),
  iceGlow: rgb(0x80d8ff, 150),
};

const ICE_KING_POSES = {
  float: [{ bob: 0 }, { bob: 1, hem: 1 }, { bob: 2 }, { bob: 1, hem: 1 }],
  cast: [{ arms: 'up', orb: 2 }, { arms: 'up', orb: 3, hem: 1 }, { arms: 'up', orb: 4 }],
  attack: [{ arms: 'forward', sparkle: true }, { arms: 'forward', hem: 1 }],
  hurt: [{ hurt: true, angle: -0.15 }, { hurt: true, angle: -0.08, bob: 1 }],
  defeat: [
    { hurt: true, angle: 0.3 },
    { hurt: true, angle: 0.7 },
    { hurt: true, angle: 1.15 },
    { hurt: true, angle: Math.PI / 2 },
  ],
};

function paintIceKing(c, pose) {
  const { bob = 0, hem = 0, arms = 'down', orb = 0, sparkle = false, hurt = false } = pose;
  const x0 = 16;
  const top = 10 + bob;
  const K = ICE_KING;

  // Brazo de atrás (solo se ve levantado al lanzar el hechizo)
  if (arms === 'up') {
    c.rect(x0 + 1, top + 12, 4, 8, K.robeDark);
    c.rect(x0 + 1, top + 9, 4, 3, K.skin);
  }

  // Túnica con el bajo ondeando
  c.rect(x0 + 3, top + 16, 26, 26, K.robe);
  c.rect(x0 + 2 + hem, top + 41, 28 - hem, 3, K.robeDark);

  // Pelo blanco por detrás, cara azul y nariz larga
  c.rect(x0 + 4, top + 7, 6, 12, K.beard);
  c.rect(x0 + 8, top + 8, 18, 8, K.skin);
  c.rect(x0 + 24, top + 11, 5, 3, K.skin);
  c.rect(x0 + 29, top + 12, 3, 2, K.skinDark);

  if (hurt) {
    c.rect(x0 + 17, top + 10, 4, 1, K.pupil);
  } else {
    c.rect(x0 + 17, top + 9, 4, 3, K.eyeWhite);
    c.rect(x0 + 19, top + 10, 2, 2, K.pupil);
  }

  // Corona dorada con gemas rojas
  c.rect(x0 + 8, top + 4, 16, 4, K.crown);
  c.rect(x0 + 8, top + 1, 3, 3, K.crown);
  c.rect(x0 + 14, top, 4, 4, K.crown);
  c.rect(x0 + 21, top + 1, 3, 3, K.crown);
  c.rect(x0 + 9, top + 1, 1, 1, K.gem);
  c.rect(x0 + 15, top, 2, 2, K.gem);
  c.rect(x0 + 22, top + 1, 1, 1, K.gem);
  c.rect(x0 + 15, top + 5, 2, 2, K.gem);

  // Barba blanca en punta
  for (let i = 0; i < 18; i++) {
    const width = Math.max(3, 20 - i);
    const x = x0 + 8 + Math.floor(i / 2);
    c.rect(x, top + 15 + i, width, 1, K.beard);
    c.rect(x + width - 1, top + 15 + i, 1, 1, K.beardShade);
  }
  if (hurt) c.rect(x0 + 15, top + 17, 5, 3, K.pupil); // boca abierta

  // Brazo delantero
  if (arms === 'up') {
    for (let i = 0; i < 5; i++) c.rect(x0 + 23 + i * 2, top + 16 - i * 2, 4, 4, K.robeDark);
    c.rect(x0 + 32, top + 4, 4, 4, K.skin);
    if (orb > 0) {
      c.circle(x0 + 34, top + 6, orb + 2, K.iceGlow);
      c.circle(x0 + 34, top + 6, orb, K.ice);
    }
  } else if (arms === 'forward') {
    c.rect(x0 + 24, top + 18, 10, 4, K.robeDark);
    c.rect(x0 + 34, top + 17, 4, 5, K.skin);
    if (sparkle) {
      for (const [sx, sy] of [[41, 15], [44, 19], [41, 23], [47, 17], [47, 21]]) c.rect(x0 + sx, top + sy, 2, 2, K.ice);
    }
  } else {
    c.rect(x0 + 22, top + 20, 5, 10, K.robeDark);
    c.rect(x0 + 22, top + 30, 4, 3, K.skin);
  }
}

// ── Jake el Perro (ala delta + icono de los pickups) ──
// Debe coincidir con JAKE_SHEET / JAKE_ANIMATIONS: frame 64x64, mirando a la derecha. El juego lo coloca
// 30 px por encima del centro de Finn, así que el brazo que baja (x 24 = mochila de Finn) llega a su espalda
const JAKE = {
  fur: rgb(0xffb300),
  furDark: rgb(0xe08e00),
  outline: rgb(0x8d5a00),
  snout: rgb(0xffe082),
  eyeWhite: rgb(0xffffff),
  pupil: rgb(0x212121),
  nose: rgb(0x3e2723),
};

//   flap: cuánto suben (-) o bajan (+) las puntas del ala · bob: baja la cabeza del icono · blink: ojos cerrados
const JAKE_POSES = {
  glide: [{ flap: -2 }, { flap: 0 }, { flap: 2 }, { flap: 0 }],
  icon: [{ bob: 0 }, { bob: 1, blink: true }],
};

// Cabeza de Jake centrada en (cx, cy): cara ancha, orejas caídas, ojos saltones y hocico
function paintJakeHead(c, cx, cy, blink) {
  c.rect(cx - 11, cy - 7, 22, 15, JAKE.outline);
  c.rect(cx - 10, cy - 6, 20, 13, JAKE.fur);
  // Orejas caídas a los lados
  c.rect(cx - 13, cy - 5, 4, 9, JAKE.furDark);
  c.rect(cx + 9, cy - 5, 4, 9, JAKE.furDark);
  // Hocico con nariz
  c.rect(cx - 4, cy + 1, 9, 6, JAKE.snout);
  c.rect(cx - 1, cy + 1, 4, 2, JAKE.nose);
  // Ojos
  if (blink) {
    c.rect(cx - 7, cy - 2, 5, 1, JAKE.pupil);
    c.rect(cx + 3, cy - 2, 5, 1, JAKE.pupil);
  } else {
    c.circle(cx - 5, cy - 3, 3, JAKE.eyeWhite);
    c.circle(cx + 5, cy - 3, 3, JAKE.eyeWhite);
    c.rect(cx - 4, cy - 3, 2, 2, JAKE.pupil);
    c.rect(cx + 6, cy - 3, 2, 2, JAKE.pupil);
  }
}

function paintJake(c, pose) {
  const { flap, bob = 0, blink = false } = pose;

  if (flap === undefined) {
    // Icono: solo la cabeza, asomando
    paintJakeHead(c, 32, 32 + bob, blink);
    return;
  }

  // Brazo elástico que baja desde el ala hasta la mochila de Finn
  c.rect(22, 34, 5, 27, JAKE.outline);
  c.rect(23, 34, 3, 27, JAKE.fur);

  // Ala: una franja ancha y plana; las puntas suben o bajan con el aleteo
  c.rect(4, 27, 56, 8, JAKE.outline);
  c.rect(5, 28, 54, 6, JAKE.fur);
  c.rect(5, 32, 54, 2, JAKE.furDark);
  for (const [x, dir] of [[0, -1], [56, 1]]) {
    c.rect(x, 27 + flap, 8, 6, JAKE.outline);
    c.rect(x + 1, 28 + flap, 6, 4, JAKE.fur);
    // Une la punta al ala aunque se haya desplazado
    if (dir < 0) c.rect(x + 4, Math.min(28, 28 + flap), 4, Math.abs(flap) + 4, JAKE.fur);
    else c.rect(x, Math.min(28, 28 + flap), 4, Math.abs(flap) + 4, JAKE.fur);
  }

  // La cabeza va en el centro del ala, mirando hacia delante
  paintJakeHead(c, 36, 22, false);
}

function generateCharacterSheets() {
  generateSpritesheet({
    path: 'images/finn.png',
    frame: 48,
    columns: 8,
    body: { w: 24, h: 40 },
    poses: FINN_POSES,
    paint: paintFinn,
  });
  generateSpritesheet({
    path: 'images/gunter.png',
    frame: 32,
    columns: 4,
    body: { w: 20, h: 24 },
    poses: GUNTER_POSES,
    paint: paintGunter,
  });
  generateSpritesheet({
    path: 'images/ice-king.png',
    frame: 64,
    columns: 4,
    body: { w: 32, h: 44 },
    poses: ICE_KING_POSES,
    paint: paintIceKing,
  });
  generateSpritesheet({
    path: 'images/jake.png',
    frame: 64,
    columns: 4,
    body: { w: 56, h: 16 },
    poses: JAKE_POSES,
    paint: paintJake,
  });
}

// ───────────────────────────── Mapas (Tiled JSON) ─────────────────────────────

const MAP_HEIGHT = 20;
const FLOOR_ROW = 18;
const FLOOR_Y = FLOOR_ROW * TILE;

// Altura de cada entidad, para colocar su punto de aparición justo sobre el suelo
// (la de los personajes con spritesheet es la de su body de colisión, no la del frame)
const HEIGHTS = { player: 40, dummy: 36, gunter: 24, iceKing: 44, shooter: 32, lever: 24, pickup: 28, rest: 40, heart: 24, flameGuard: 40, brasalda: 92 };

function tiledProperties(properties) {
  return Object.entries(properties).map(([name, value]) => ({
    name,
    type: typeof value === 'number' ? 'float' : typeof value === 'boolean' ? 'bool' : 'string',
    value,
  }));
}

// Objeto punto (spawns, enemigos, palancas): (x, y) es el centro de la entidad
function point(type, name, x, surfaceY, height, properties) {
  return { type, name, x, y: surfaceY - height / 2, width: 0, height: 0, point: true, properties };
}

// Objeto rectángulo (puertas, barreras): en Tiled (x, y) es la esquina superior izquierda
function rect(type, name, x, y, width, height, properties) {
  return { type, name, x, y, width, height, properties };
}

function buildMap({ width, tiles, objects, properties }) {
  const data = new Array(width * MAP_HEIGHT).fill(0);
  for (const [x1, x2, y1, y2, tile] of tiles) {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) data[y * width + x] = tile;
  }

  return {
    compressionlevel: -1,
    width,
    height: MAP_HEIGHT,
    infinite: false,
    orientation: 'orthogonal',
    renderorder: 'right-down',
    tiledversion: '1.10.2',
    version: '1.10',
    type: 'map',
    tilewidth: TILE,
    tileheight: TILE,
    nextlayerid: 3,
    nextobjectid: objects.length + 1,
    properties: tiledProperties(properties),
    layers: [
      { id: 1, name: 'ground', type: 'tilelayer', width, height: MAP_HEIGHT, x: 0, y: 0, opacity: 1, visible: true, data },
      {
        id: 2,
        name: 'entities',
        type: 'objectgroup',
        draworder: 'topdown',
        x: 0,
        y: 0,
        opacity: 1,
        visible: true,
        objects: objects.map(({ properties: objectProperties, ...object }, i) => ({
          id: i + 1,
          rotation: 0,
          visible: true,
          ...object,
          ...(objectProperties ? { properties: tiledProperties(objectProperties) } : {}),
        })),
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: 'tileset',
        image: '../images/tileset.png',
        imagewidth: TILE * Object.keys(T).length,
        imageheight: TILE,
        tilewidth: TILE,
        tileheight: TILE,
        tilecount: Object.keys(T).length,
        columns: Object.keys(T).length,
        margin: 0,
        spacing: 0,
        // Propiedad personalizada de Tiled: el juego hace colisionables las baldosas con collides = true
        tiles: Object.values(T).map((gid) => ({
          id: gid - 1,
          properties: [{ name: 'collides', type: 'bool', value: true }],
        })),
      },
    ],
  };
}

// Zona 1: exterior. Al este hay una barrera que se abre con una palanca y, tras ella, la puerta a la zona 2
function level1() {
  const width = 70;
  const GATE_COL = 54;
  const GATE_TOP_ROW = 12;

  return buildMap({
    width,
    properties: { zoneName: 'Zona 1 · Exterior', backgroundColor: '#1d1d2b' },
    tiles: [
      [0, width - 1, FLOOR_ROW, FLOOR_ROW, T.GRASS], // suelo
      [0, width - 1, 19, 19, T.DIRT],
      [12, 17, 15, 15, T.WOOD], // plataforma A
      [24, 28, 11, 11, T.WOOD], // plataforma B
      [31, 32, 6, 17, T.STONE], // pilar para wall slide / wall jump
      [36, 42, 13, 13, T.WOOD], // plataforma C (patrulla)
      [44, 48, 9, 9, T.WOOD], // plataforma D (palanca)
      [GATE_COL, GATE_COL, 0, GATE_TOP_ROW - 1, T.STONE], // muro sobre la barrera: no se puede saltar por encima
      [58, 61, 14, 14, T.WOOD], // sección tras la barrera
      [49, 49, 15, 17, T.STONE], // cofre de piedra: se abre por arriba con el Golpe resonante
      [52, 52, 15, 17, T.STONE],
    ],
    objects: [
      point('spawn', 'start', 112, FLOOR_Y, HEIGHTS.player),
      point('spawn', 'from-level2', 64 * TILE, FLOOR_Y, HEIGHTS.player),
      point('gunter', 'gunter-floor', 320, FLOOR_Y, HEIGHTS.gunter),
      point('gunter', 'gunter-patrol', 39.5 * TILE, 13 * TILE, HEIGHTS.gunter, { patrolRange: 80 }),
      point('shooter', 'shooter-pillar', 32 * TILE, 6 * TILE, HEIGHTS.shooter),
      // La palanca abre el objeto cuyo nombre indica "target"
      point('lever', 'lever-east', 47.5 * TILE, 9 * TILE, HEIGHTS.lever, { target: 'gate-east' }),
      rect('gate', 'gate-east', GATE_COL * TILE, GATE_TOP_ROW * TILE, TILE, (FLOOR_ROW - GATE_TOP_ROW) * TILE),
      point('gunter', 'gunter-east', 60 * TILE, 14 * TILE, HEIGHTS.gunter),
      rect('door', 'door-to-level2', 66 * TILE, FLOOR_Y - 64, 40, 64, { targetMap: 'level2', targetSpawn: 'from-level1' }),
      // Jake Ala Delta: sobre la plataforma B. Desde lo alto del pilar se puede planear hasta la palanca
      point('ability', 'jake-glider', 26.5 * TILE, 11 * TILE - 8, HEIGHTS.pickup, { ability: 'glider' }),
      // Anclajes del gancho (alcance 260 px): una cadena desde el suelo hasta lo alto del pilar,
      // cada uno a menos de 250 px del anterior, y otro sobre la plataforma de la palanca
      point('grapple-anchor', 'anchor-west', 20 * TILE, 11 * TILE, 0),
      point('grapple-anchor', 'anchor-mid', 26 * TILE, 7 * TILE, 0),
      point('grapple-anchor', 'anchor-pillar', 30 * TILE, 3 * TILE, 0),
      point('grapple-anchor', 'anchor-lever', 46 * TILE, 5 * TILE, 0),
      // Puntos de descanso (BMO): junto al inicio y antes de la puerta a la caverna
      rect('cracked', 'cracked-meadow', 50 * TILE, 15 * TILE, 2 * TILE, TILE),
      point('heart', 'heart-meadow', 51 * TILE, FLOOR_Y - 8, HEIGHTS.heart),
      point('rest', 'rest-start', 1.5 * TILE, FLOOR_Y, HEIGHTS.rest),
      point('rest', 'rest-east', 62.5 * TILE, FLOOR_Y, HEIGHTS.rest),
    ],
  });
}

// Zona 2: caverna helada, guarida del Rey Hielo (jefe de zona). Tiene una chimenea entre el pilar
// y el borde del mapa para practicar wall jumps; las plataformas sirven para alcanzar al jefe en el aire
function level2() {
  const width = 40;

  return buildMap({
    width,
    properties: { zoneName: 'Zona 2 · Caverna helada', backgroundColor: '#120f1f' },
    tiles: [
      [0, width - 1, FLOOR_ROW, FLOOR_ROW, T.STONE],
      [0, width - 1, 19, 19, T.DIRT],
      [0, width - 1, 0, 0, T.STONE], // techo
      [8, 12, 15, 15, T.WOOD],
      [15, 19, 12, 12, T.WOOD],
      [22, 26, 9, 9, T.WOOD],
      [35, 35, 6, 17, T.STONE], // chimenea: pilar + borde derecho del mapa
      [29, 33, 6, 6, T.WOOD],
      [28, 28, 15, 17, T.STONE], // cofre de piedra, como el de la zona 1
      [31, 31, 15, 17, T.STONE],
    ],
    objects: [
      point('spawn', 'from-level1', 4 * TILE, FLOOR_Y, HEIGHTS.player),
      rect('door', 'door-to-level1', 1 * TILE, FLOOR_Y - 64, 40, 64, { targetMap: 'level1', targetSpawn: 'from-level2' }),
      point('gunter', 'gunter-cave', 20 * TILE, FLOOR_Y, HEIGHTS.gunter, { patrolRange: 120 }),
      point('gunter', 'gunter-top', 31.5 * TILE, 6 * TILE, HEIGHTS.gunter),
      // Flota sobre la plataforma central; se despierta cuando el jugador se acerca
      point('ice-king', 'ice-king', 18 * TILE, 10 * TILE, HEIGHTS.iceKing, { maxHealth: 16 }),
      // Jake Gancho: arriba a la derecha, sobre la plataforma alta (se llega trepando la chimenea)
      point('ability', 'jake-grapple', 31 * TILE, 6 * TILE - 8, HEIGHTS.pickup, { ability: 'grapple' }),
      // Anclajes que cruzan la caverna por arriba, de la entrada a la plataforma alta (cada salto < 250 px)
      point('grapple-anchor', 'anchor-cave-1', 5 * TILE, 11 * TILE, 0),
      point('grapple-anchor', 'anchor-cave-2', 11 * TILE, 8 * TILE, 0),
      point('grapple-anchor', 'anchor-cave-3', 18 * TILE, 6 * TILE, 0),
      point('grapple-anchor', 'anchor-cave-4', 25 * TILE, 4 * TILE, 0),
      // Punto de descanso a la entrada, fuera del alcance al que se despierta el Rey Hielo
      rect('cracked', 'cracked-cave', 29 * TILE, 15 * TILE, 2 * TILE, TILE),
      point('heart', 'heart-cave', 30 * TILE, FLOOR_Y - 8, HEIGHTS.heart),
      point('rest', 'rest-cave', 6 * TILE, FLOOR_Y, HEIGHTS.rest),
      // Al fondo de la chimenea: puerta a la zona 3, cerrada hasta derrotar al Rey Hielo
      rect('door', 'door-to-level3', 37 * TILE, FLOOR_Y - 64, 40, 64, {
        targetMap: 'level3',
        targetSpawn: 'from-level2',
        requiresBoss: 'ice-king',
      }),
      point('spawn', 'from-level3', 39 * TILE, FLOOR_Y, HEIGHTS.player),
    ],
  });
}

// Zona 3: Reino de Fuego. Dos lagos de lava que piden las habilidades de Jake, un corazón y la sala de Brasalda.
// Alcances de Finn sobre suelo llano: ~17 baldosas con doble salto y dash, ~28 si además planea
function level3() {
  const width = 150;
  // Sala de la jefa: barrera de entrada, 22 baldosas de pelea y, tras otra barrera, el premio
  const ARENA_GATE = 115;
  const REWARD_GATE = 138;
  const LAKE_1 = [16, 34]; // 19 baldosas: hace falta el ala delta
  const LAKE_2 = [54, 87]; // 34 baldosas bajo un techo macizo: ni planeando se llega, hace falta el gancho
  const LAVA_Y = FLOOR_Y + 10;
  const lava = (name, [from, to]) => rect('lava', name, from * TILE, LAVA_Y, (to - from + 1) * TILE, 19 * TILE - LAVA_Y);

  return buildMap({
    width,
    properties: { zoneName: 'Zona 3 · Reino de Fuego', backgroundColor: '#2a0f12', tileTint: '#ff9c78' },
    tiles: [
      [0, width - 1, 19, 19, T.DIRT],
      [0, width - 1, 0, 0, T.STONE], // techo
      [0, LAKE_1[0] - 1, FLOOR_ROW, FLOOR_ROW, T.STONE],
      [LAKE_1[1] + 1, LAKE_2[0] - 1, FLOOR_ROW, FLOOR_ROW, T.STONE],
      [LAKE_2[1] + 1, width - 1, FLOOR_ROW, FLOOR_ROW, T.STONE],
      [47, 91, 1, 10, T.STONE], // túnel: macizo hasta el techo para que no se pueda pasar por encima
      [95, 98, 14, 14, T.WOOD], // subida hasta el corazón
      [102, 105, 10, 10, T.WOOD],
      [95, 98, 6, 6, T.WOOD],
      [ARENA_GATE - 3, ARENA_GATE, 1, 13, T.STONE],
      [REWARD_GATE, width - 1, 1, 13, T.STONE],
      [width - 1, width - 1, 14, 17, T.STONE],
      [119, 121, 14, 14, T.WOOD], // refugios contra las ondas; Brasalda cabe por debajo
      [132, 134, 14, 14, T.WOOD],
    ],
    objects: [
      point('spawn', 'from-level2', 4 * TILE, FLOOR_Y, HEIGHTS.player),
      rect('door', 'door-to-level2', 1 * TILE, FLOOR_Y - 64, 40, 64, { targetMap: 'level2', targetSpawn: 'from-level3' }),
      point('rest', 'rest-fire-west', 6.5 * TILE, FLOOR_Y, HEIGHTS.rest),
      // Lejos de BMO, para que no ataque mientras se descansa
      point('fire-sprite', 'fire-sprite-west', 14 * TILE, 13.5 * TILE, 0),
      lava('lava-glide', LAKE_1),
      point('rest', 'rest-fire-middle', 41 * TILE, FLOOR_Y, HEIGHTS.rest),
      point('flame-guard', 'flame-guard-tunnel', 48.5 * TILE, FLOOR_Y, HEIGHTS.flameGuard, { patrolRange: 48 }),
      lava('lava-grapple', LAKE_2),
      // Cada anclaje a 240 px del anterior (alcance 260); sirven igual para la vuelta
      point('grapple-anchor', 'anchor-fire-1', 60 * TILE, 14.5 * TILE, 0),
      point('grapple-anchor', 'anchor-fire-2', 67.5 * TILE, 14.5 * TILE, 0),
      point('grapple-anchor', 'anchor-fire-3', 75 * TILE, 14.5 * TILE, 0),
      point('grapple-anchor', 'anchor-fire-4', 82.5 * TILE, 14.5 * TILE, 0),
      point('flame-guard', 'flame-guard-heart', 100 * TILE, FLOOR_Y, HEIGHTS.flameGuard, { patrolRange: 64 }),
      point('fire-sprite', 'fire-sprite-heart', 100 * TILE, 6.5 * TILE, 0),
      point('heart', 'heart-fire', 96.5 * TILE, 6 * TILE - 8, HEIGHTS.heart),
      point('rest', 'rest-fire-east', 110.7 * TILE, FLOOR_Y, HEIGHTS.rest),
      rect('gate', 'gate-arena', ARENA_GATE * TILE, 14 * TILE, TILE, 4 * TILE, { boss: 'brasalda', role: 'arena' }),
      point('brasalda', 'brasalda', 131 * TILE, FLOOR_Y, HEIGHTS.brasalda, { maxHealth: 22 }),
      rect('gate', 'gate-reward', REWARD_GATE * TILE, 14 * TILE, TILE, 4 * TILE, { boss: 'brasalda', role: 'reward' }),
      point('heart', 'heart-brasalda', 141 * TILE, FLOOR_Y - 8, HEIGHTS.heart, { ending: true }),
      // Zona secreta, para después del final
      rect('door', 'door-to-level4', 146 * TILE, FLOOR_Y - 64, 40, 64, { targetMap: 'level4', targetSpawn: 'from-level3' }),
      point('spawn', 'from-level4', 144.5 * TILE, FLOOR_Y, HEIGHTS.player),
    ],
  });
}

// Zona 4: Torre del Silencio, secreta. Un muro que se trepa por las plataformas, la sala de Tañira y el diapasón,
// que enseña el Golpe resonante para volver a por los corazones de las zonas 1 y 2
function level4() {
  const width = 64;
  const ARENA_GATE = 36;
  const REWARD_GATE = 58;

  return buildMap({
    width,
    properties: { zoneName: 'Zona 4 · Torre del Silencio', backgroundColor: '#120e20', tileTint: '#c3b2f0' },
    tiles: [
      [0, width - 1, FLOOR_ROW, FLOOR_ROW, T.STONE],
      [0, width - 1, 19, 19, T.DIRT],
      [0, width - 1, 0, 0, T.STONE],
      [11, 14, 15, 15, T.WOOD],
      [17, 20, 12, 12, T.WOOD],
      [23, 25, 9, 9, T.WOOD],
      [27, 28, 8, 17, T.STONE], // muro: se pasa por arriba
      [ARENA_GATE - 2, ARENA_GATE, 1, 13, T.STONE],
      [REWARD_GATE, width - 1, 1, 13, T.STONE],
      [width - 1, width - 1, 14, 17, T.STONE],
    ],
    objects: [
      point('spawn', 'from-level3', 4 * TILE, FLOOR_Y, HEIGHTS.player),
      rect('door', 'door-to-level3', 1 * TILE, FLOOR_Y - 64, 40, 64, { targetMap: 'level3', targetSpawn: 'from-level4' }),
      point('rest', 'rest-tower-west', 6.5 * TILE, FLOOR_Y, HEIGHTS.rest),
      point('shooter', 'shooter-tower', 18.5 * TILE, 12 * TILE, HEIGHTS.shooter),
      point('rest', 'rest-tower-east', 31 * TILE, FLOOR_Y, HEIGHTS.rest),
      rect('gate', 'gate-arena', ARENA_GATE * TILE, 14 * TILE, TILE, 4 * TILE, { boss: 'tanira', role: 'arena' }),
      point('tanira', 'tanira', 47.5 * TILE, 7 * TILE, 0, { maxHealth: 30 }),
      rect('gate', 'gate-reward', REWARD_GATE * TILE, 14 * TILE, TILE, 4 * TILE, { boss: 'tanira', role: 'reward' }),
      point('ability', 'tuning-fork', 61 * TILE, FLOOR_Y - 8, HEIGHTS.pickup, { ability: 'slam' }),
    ],
  });
}

function generateMaps() {
  for (const [name, build] of Object.entries({ level1, level2, level3, level4 })) {
    write(`tilemaps/${name}.json`, () => JSON.stringify(build(), null, 2));
  }
}

// ───────────────────────────── Audio (WAV estéreo) ─────────────────────────────

const SAMPLE_RATE = 22050;

function encodeWav(left, right) {
  const frames = left.length;
  const buffer = Buffer.alloc(44 + frames * 4);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + frames * 4, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(2, 22); // estéreo
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buffer.writeUInt16LE(4, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    buffer.writeInt16LE(Math.round(clamp(left[i]) * 32767), 44 + i * 4);
    buffer.writeInt16LE(Math.round(clamp(right[i]) * 32767), 46 + i * 4);
  }
  return buffer;
}

// sample(t, progress) devuelve [izquierda, derecha]; se aplica un fade-out corto para evitar clics
function synth(durationSec, sample) {
  const frames = Math.floor(durationSec * SAMPLE_RATE);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const t = i / SAMPLE_RATE;
    const [l, r] = sample(t, i / frames);
    const fade = Math.min(1, (frames - i) / (SAMPLE_RATE * 0.01));
    left[i] = l * fade;
    right[i] = r * fade;
  }
  return encodeWav(left, right);
}

// Oscilador con frecuencia variable: acumula la fase para que los barridos de tono suenen limpios
function oscillator(wave) {
  let phase = 0;
  return (freq) => {
    phase = (phase + freq / SAMPLE_RATE) % 1;
    if (wave === 'square') return phase < 0.5 ? 1 : -1;
    if (wave === 'triangle') return 1 - 4 * Math.abs(phase - 0.5);
    return Math.sin(phase * Math.PI * 2);
  };
}

function lowPassNoise(seed, smoothing) {
  const random = seededRandom(seed);
  let value = 0;
  return () => (value += (random() * 2 - 1 - value) * smoothing);
}

function generateSounds() {
  const lerp = (a, b, p) => a + (b - a) * p;

  // Salto: barrido ascendente de onda cuadrada
  const jumpOsc = oscillator('square');
  write('audio/jump.wav', () => synth(0.16, (t, p) => {
    const v = jumpOsc(lerp(280, 720, p)) * 0.22 * (1 - p);
    return [v, v];
  }));

  // Dash: ráfaga de ruido que viaja de izquierda a derecha
  const dashNoise = lowPassNoise(7, 0.25);
  write('audio/dash.wav', () => synth(0.22, (t, p) => {
    const v = dashNoise() * 0.9 * Math.sin(Math.PI * p);
    return [v * (1 - p), v * p];
  }));

  // Ataque: "swish" de ruido + tono descendente
  const attackNoise = lowPassNoise(13, 0.6);
  const attackOsc = oscillator('sine');
  write('audio/attack.wav', () => synth(0.1, (t, p) => {
    const v = (attackNoise() * 0.5 + attackOsc(lerp(900, 250, p)) * 0.25) * (1 - p);
    return [v, v];
  }));

  // Daño recibido: cuadrada descendente con vibrato
  const hurtOsc = oscillator('square');
  write('audio/hurt.wav', () => synth(0.28, (t, p) => {
    const v = hurtOsc(lerp(420, 140, p) + Math.sin(t * 60) * 25) * 0.25 * (1 - p);
    return [v, v];
  }));

  // Muerte: caída lenta de tono con la derecha ligeramente desafinada (efecto "coro" estéreo)
  const deathL = oscillator('triangle');
  const deathR = oscillator('triangle');
  write('audio/death.wav', () => synth(0.9, (t, p) => {
    const freq = lerp(520, 55, p);
    const env = 0.4 * (1 - p);
    return [deathL(freq) * env, deathR(freq * 1.015) * env];
  }));

  // Disparo enemigo: tono corto descendente
  const shootOsc = oscillator('square');
  write('audio/shoot.wav', () => synth(0.12, (t, p) => {
    const v = shootOsc(lerp(980, 460, p)) * 0.15 * (1 - p);
    return [v, v];
  }));

  // Impacto sobre un enemigo: golpe grave + chasquido
  const hitOsc = oscillator('sine');
  const hitNoise = lowPassNoise(21, 0.8);
  write('audio/hit.wav', () => synth(0.12, (t, p) => {
    const v = (hitOsc(lerp(180, 60, p)) * 0.6 + hitNoise() * 0.3 * (1 - p * 4)) * (1 - p);
    return [v, v];
  }));

  // Palanca: dos "clics" cuadrados (grave y agudo)
  const switchOsc = oscillator('square');
  write('audio/switch.wav', () => synth(0.16, (t, p) => {
    const v = switchOsc(p < 0.4 ? 520 : 880) * 0.18 * (1 - (p % 0.5) * 2);
    return [v, v];
  }));

  // Barrera abriéndose: retumbar grave con el ruido algo distinto en cada canal
  const gateL = lowPassNoise(31, 0.05);
  const gateR = lowPassNoise(37, 0.05);
  const gateOsc = oscillator('triangle');
  write('audio/gate.wav', () => synth(0.7, (t, p) => {
    const env = Math.sin(Math.PI * Math.min(1, p * 1.4)) * 0.8;
    const tone = gateOsc(lerp(70, 45, p)) * 0.3;
    return [(gateL() * 3 + tone) * env, (gateR() * 3 + tone) * env];
  }));

  // Puerta / cambio de zona: barrido grave ascendente con ruido suave
  const doorOsc = oscillator('sine');
  const doorNoise = lowPassNoise(43, 0.1);
  write('audio/door.wav', () => synth(0.4, (t, p) => {
    const v = (doorOsc(lerp(110, 330, p)) * 0.35 + doorNoise() * 0.6) * Math.sin(Math.PI * p);
    return [v, v];
  }));

  // Rey Hielo cargando: brillo agudo que sube y "tiembla", con los canales algo desafinados
  const chargeL = oscillator('triangle');
  const chargeR = oscillator('triangle');
  write('audio/ice-charge.wav', () => synth(0.6, (t, p) => {
    const freq = lerp(600, 1400, p) + Math.sin(t * 90) * 40;
    const env = 0.22 * Math.min(1, p * 4);
    return [chargeL(freq) * env, chargeR(freq * 1.01) * env];
  }));

  // Carámbanos: chasquido cristalino (dos senos agudos + un poco de ruido)
  const iceA = oscillator('sine');
  const iceB = oscillator('sine');
  const iceNoise = lowPassNoise(53, 0.9);
  write('audio/ice-shot.wav', () => synth(0.25, (t, p) => {
    const v = (iceA(lerp(2400, 1600, p)) * 0.25 + iceB(lerp(3100, 2100, p)) * 0.15 + iceNoise() * 0.2 * Math.max(0, 1 - p * 3)) * (1 - p);
    return [v, v];
  }));

  // Jake Ala Delta: soplo de aire que se abre (ruido filtrado que crece y se apaga) con un tono suave
  const glideL = lowPassNoise(61, 0.08);
  const glideR = lowPassNoise(67, 0.08);
  const glideOsc = oscillator('sine');
  write('audio/glide.wav', () => synth(0.45, (t, p) => {
    const env = Math.sin(Math.PI * p) * 0.9;
    const tone = glideOsc(lerp(220, 330, p)) * 0.12;
    return [(glideL() * 2.5 + tone) * env, (glideR() * 2.5 + tone) * env];
  }));

  // Jake Gancho: "boing" elástico (seno que sube con un vibrato que se va calmando)
  const grappleOsc = oscillator('triangle');
  write('audio/grapple.wav', () => synth(0.3, (t, p) => {
    const freq = lerp(260, 620, Math.sqrt(p)) + Math.sin(t * 70) * 60 * (1 - p);
    const v = grappleOsc(freq) * 0.3 * (1 - p);
    return [v, v];
  }));

  // Habilidad desbloqueada: arpegio ascendente (do-mi-sol-do), algo abierto en estéreo
  const abilityL = oscillator('square');
  const abilityR = oscillator('triangle');
  const NOTES = [523, 659, 784, 1047];
  write('audio/ability.wav', () => synth(0.8, (t, p) => {
    const note = NOTES[Math.min(NOTES.length - 1, Math.floor(p * 5))];
    const env = 0.16 * (1 - p * 0.7);
    return [abilityL(note) * env * 0.8, abilityR(note) * env * 1.3];
  }));
}

console.log('Generando recursos provisionales en public/assets:');
generateTileset();
generateCharacterSheets();
generateMaps();
generateSounds();
