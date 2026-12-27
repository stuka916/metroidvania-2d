// Claves y rutas de los recursos: se cargan en PreloadScene y se usan por clave en el resto del juego

// Cada mapa se guarda en la caché de Phaser con su nombre como clave (el mismo que usan las puertas de Tiled)
export const MAPS = {
  level1: 'assets/tilemaps/level1.json',
  level2: 'assets/tilemaps/level2.json',
  level3: 'assets/tilemaps/level3.json',
  level4: 'assets/tilemaps/level4.json',
} as const;

export type MapKey = keyof typeof MAPS;

export function isMapKey(value: string): value is MapKey {
  return value in MAPS;
}

// tiledName = nombre del tileset dentro del mapa de Tiled; key = clave de la textura en Phaser
export const TILESET = { key: 'tileset', url: 'assets/images/tileset.png', tiledName: 'tileset' } as const;

// Hoja de sprites: rejilla de frames del mismo tamaño. Cada animación ocupa una fila y usa los primeros
// `frames` de esa fila; así alargar una animación no desplaza los índices de las demás
export interface SpritesheetConfig {
  key: string;
  url: string;
  frameWidth: number;
  frameHeight: number;
  // Frames por fila (ancho de la imagen / frameWidth)
  columns: number;
}

export interface SheetAnimation {
  row: number;
  frames: number;
  frameRate: number;
  // -1 = en bucle, 0 = una sola vez (se queda en el último frame)
  repeat: number;
}

// Clave global de una animación: "<hoja>-<nombre>", p. ej. "finn-run"
export function animationKey(sheetKey: string, name: string): string {
  return `${sheetKey}-${name}`;
}

function animationKeys<Name extends string>(sheetKey: string, animations: Record<Name, SheetAnimation>) {
  const keys = {} as Record<Name, string>;
  for (const name of Object.keys(animations) as Name[]) keys[name] = animationKey(sheetKey, name);
  return keys;
}

// Todas las hojas dibujan al personaje mirando a la DERECHA: el juego lo voltea con setFlipX.
// El tamaño del body de colisión vive en cada entidad; scripts/generate-placeholder-assets.mjs lo replica

// ── Finn el Humano (jugador) ──
// Frame de 48x48 con Finn (24x40) centrado: el margen deja sitio a la espada, al dash y a las poses.
// Hoja aparte (finn.png) para no pisar el player.png anterior
export const PLAYER_SHEET = {
  key: 'finn',
  url: 'assets/images/finn.png',
  frameWidth: 48,
  frameHeight: 48,
  columns: 8,
} as const satisfies SpritesheetConfig;

export type PlayerAnimation = 'idle' | 'run' | 'jump' | 'fall' | 'dash' | 'attack' | 'hurt';

// Duraciones de dash (150 ms) y ataque (100 ms) = frames / frameRate, para que la animación acabe con la acción
export const PLAYER_ANIMATIONS: Record<PlayerAnimation, SheetAnimation> = {
  idle: { row: 0, frames: 4, frameRate: 6, repeat: -1 },
  run: { row: 1, frames: 6, frameRate: 12, repeat: -1 },
  jump: { row: 2, frames: 2, frameRate: 10, repeat: 0 },
  fall: { row: 3, frames: 2, frameRate: 8, repeat: -1 },
  dash: { row: 4, frames: 3, frameRate: 20, repeat: 0 },
  attack: { row: 5, frames: 3, frameRate: 30, repeat: 0 },
  hurt: { row: 6, frames: 2, frameRate: 10, repeat: 0 },
};

export const PLAYER_ANIMS = animationKeys(PLAYER_SHEET.key, PLAYER_ANIMATIONS);

// ── Gunter (enemigo base que patrulla) ──
// Frame de 32x32 con el pingüino (20x24) centrado
export const GUNTER_SHEET = {
  key: 'gunter',
  url: 'assets/images/gunter.png',
  frameWidth: 32,
  frameHeight: 32,
  columns: 4,
} as const satisfies SpritesheetConfig;

export type GunterAnimation = 'idle' | 'walk' | 'hurt' | 'fall';

// fall dura 4 / 10 = 400 ms: lo que tarda en desvanecerse al morir (Gunter deathFadeMs)
export const GUNTER_ANIMATIONS: Record<GunterAnimation, SheetAnimation> = {
  idle: { row: 0, frames: 2, frameRate: 3, repeat: -1 },
  walk: { row: 1, frames: 4, frameRate: 8, repeat: -1 },
  hurt: { row: 2, frames: 2, frameRate: 14, repeat: 0 },
  fall: { row: 3, frames: 4, frameRate: 10, repeat: 0 },
};

export const GUNTER_ANIMS = animationKeys(GUNTER_SHEET.key, GUNTER_ANIMATIONS);

// ── Rey Hielo (jefe de zona) ──
// Frame de 64x64 con el Rey Hielo (32x44) centrado: el margen deja sitio a la nariz, los brazos y la magia
export const ICE_KING_SHEET = {
  key: 'ice-king',
  url: 'assets/images/ice-king.png',
  frameWidth: 64,
  frameHeight: 64,
  columns: 4,
} as const satisfies SpritesheetConfig;

export type IceKingAnimation = 'float' | 'cast' | 'attack' | 'hurt' | 'defeat';

export const ICE_KING_ANIMATIONS: Record<IceKingAnimation, SheetAnimation> = {
  float: { row: 0, frames: 4, frameRate: 6, repeat: -1 },
  // Aviso antes de atacar: brazos arriba cargando hielo (en bucle mientras dura la carga)
  cast: { row: 1, frames: 3, frameRate: 10, repeat: -1 },
  attack: { row: 2, frames: 2, frameRate: 8, repeat: 0 },
  hurt: { row: 3, frames: 2, frameRate: 14, repeat: 0 },
  defeat: { row: 4, frames: 4, frameRate: 6, repeat: 0 },
};

export const ICE_KING_ANIMS = animationKeys(ICE_KING_SHEET.key, ICE_KING_ANIMATIONS);

// ── Jake el Perro (compañero: ala delta y gancho) ──
// Frame de 64x64: Jake estirado como ala delta (más ancho que Finn) con un brazo que baja hasta la mochila.
// No tiene body de colisión propio: es un adorno que sigue a Finn, así que nunca cambia su hitbox
export const JAKE_SHEET = {
  key: 'jake',
  url: 'assets/images/jake.png',
  frameWidth: 64,
  frameHeight: 64,
  columns: 4,
} as const satisfies SpritesheetConfig;

export type JakeAnimation = 'glide' | 'icon';

export const JAKE_ANIMATIONS: Record<JakeAnimation, SheetAnimation> = {
  // Ala delta: los bordes del ala suben y bajan
  glide: { row: 0, frames: 4, frameRate: 10, repeat: -1 },
  // Cabeza de Jake saliendo de la mochila: icono de los pickups de habilidad
  icon: { row: 1, frames: 2, frameRate: 3, repeat: -1 },
};

export const JAKE_ANIMS = animationKeys(JAKE_SHEET.key, JAKE_ANIMATIONS);

// Hojas que carga PreloadScene, cada una con sus animaciones
export const SPRITESHEETS: readonly { sheet: SpritesheetConfig; animations: Record<string, SheetAnimation> }[] = [
  { sheet: PLAYER_SHEET, animations: PLAYER_ANIMATIONS },
  { sheet: GUNTER_SHEET, animations: GUNTER_ANIMATIONS },
  { sheet: ICE_KING_SHEET, animations: ICE_KING_ANIMATIONS },
  { sheet: JAKE_SHEET, animations: JAKE_ANIMATIONS },
];

export const SFX = {
  JUMP: 'sfx-jump',
  DASH: 'sfx-dash',
  ATTACK: 'sfx-attack',
  HURT: 'sfx-hurt',
  DEATH: 'sfx-death',
  SHOOT: 'sfx-shoot',
  HIT: 'sfx-hit',
  SWITCH: 'sfx-switch',
  GATE: 'sfx-gate',
  DOOR: 'sfx-door',
  ICE_CHARGE: 'sfx-ice-charge',
  ICE_SHOT: 'sfx-ice-shot',
  GLIDE: 'sfx-glide',
  GRAPPLE: 'sfx-grapple',
  ABILITY: 'sfx-ability',
} as const;

export type SfxKey = (typeof SFX)[keyof typeof SFX];

export const SFX_FILES: Record<SfxKey, string> = {
  [SFX.JUMP]: 'assets/audio/jump.wav',
  [SFX.DASH]: 'assets/audio/dash.wav',
  [SFX.ATTACK]: 'assets/audio/attack.wav',
  [SFX.HURT]: 'assets/audio/hurt.wav',
  [SFX.DEATH]: 'assets/audio/death.wav',
  [SFX.SHOOT]: 'assets/audio/shoot.wav',
  [SFX.HIT]: 'assets/audio/hit.wav',
  [SFX.SWITCH]: 'assets/audio/switch.wav',
  [SFX.GATE]: 'assets/audio/gate.wav',
  [SFX.DOOR]: 'assets/audio/door.wav',
  [SFX.ICE_CHARGE]: 'assets/audio/ice-charge.wav',
  [SFX.ICE_SHOT]: 'assets/audio/ice-shot.wav',
  [SFX.GLIDE]: 'assets/audio/glide.wav',
  [SFX.GRAPPLE]: 'assets/audio/grapple.wav',
  [SFX.ABILITY]: 'assets/audio/ability.wav',
};
