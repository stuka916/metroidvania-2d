import { Painter, type PixelGrid } from '../ui/titleHeroes';

// Brasalda, la Forja Viviente: un horno de hierro con aros de cobre viejo, un yunque por corona y un martillo.
// Rejilla de 48x48 que el juego amplía x2. Mira a la derecha
export const BRASALDA_GRID = 48;

export const BRASALDA_POSES = {
  idle0: { hammer: 'rest', open: false, glow: 0 },
  idle1: { hammer: 'rest', open: false, glow: 1 },
  raise: { hammer: 'up', open: false, glow: 1 },
  slam: { hammer: 'down', open: false, glow: 0 },
  stoke: { hammer: 'rest', open: false, glow: 2 },
  ram: { hammer: 'ram', open: false, glow: 2 },
  vent: { hammer: 'down', open: true, glow: 0 },
} as const;

export type BrasaldaPose = keyof typeof BRASALDA_POSES;

const IRON = '#4a4453';
const IRON_DARK = '#353040';
const IRON_LIGHT = '#6a6377';
const COPPER = '#3fa796';
const COPPER_DARK = '#2b7a70';
const STEEL = '#9a97aa';
const STEEL_DARK = '#73708a';
const WOOD = '#8a5a3c';
const CORE = '#fff3b8';
const HOT = ['#d9622b', '#f59a32', '#ffd76a'];

export function paintBrasalda(pose: BrasaldaPose): PixelGrid {
  const { hammer, open, glow } = BRASALDA_POSES[pose];
  const hot = HOT[glow];
  const p = new Painter(BRASALDA_GRID, BRASALDA_GRID);

  // Chimenea, detrás del cuerpo
  p.rect(6, 13, 5, 14, IRON_DARK).rect(5, 11, 7, 3, COPPER_DARK).rect(6, 11, 5, 1, hot);
  // Patas
  p.rect(13, 42, 7, 4, IRON_DARK).rect(26, 42, 7, 4, IRON_DARK);
  // Cuerpo: barril con dos aros de cobre remachados
  p.rounded(9, 16, 28, 28, 5, IRON).rect(11, 21, 2, 18, IRON_LIGHT).rect(33, 21, 3, 18, IRON_DARK);
  p.rect(9, 24, 28, 2, COPPER).rect(10, 39, 26, 2, COPPER);
  for (const x of [12, 18, 24, 30, 34]) p.rect(x, 24, 1, 1, COPPER_DARK).rect(x, 39, 1, 1, COPPER_DARK);
  // Corona: un yunque con el cuerno hacia delante
  p.rect(18, 13, 11, 4, STEEL_DARK).rect(13, 8, 20, 5, STEEL).rect(33, 9, 4, 3, STEEL).rect(37, 9, 2, 2, STEEL).rect(13, 12, 20, 1, STEEL_DARK);
  // Ojos: dos rendijas inclinadas
  p.rect(18, 19, 3, 2, hot).rect(21, 20, 3, 2, hot).rect(31, 19, 3, 2, hot).rect(28, 20, 3, 2, hot);

  // Compuerta: cerrada, una rejilla; abierta, el fuego al descubierto
  p.ellipse(25, 32, 6, 6, COPPER_DARK);
  if (open) {
    p.ellipse(25, 32, 5, 5, HOT[0]).ellipse(25, 32, 4, 4, HOT[1]).ellipse(25, 33, 2, 2, CORE);
    p.rect(15, 27, 3, 11, COPPER).rect(16, 28, 1, 9, COPPER_DARK); // la puerta, girada a un lado
  } else {
    p.ellipse(25, 32, 5, 5, IRON_DARK);
    for (const y of [29, 32, 35]) p.rect(22, y, 7, 1, hot);
  }

  // Brazo y martillo
  switch (hammer) {
    case 'up':
      p.rect(34, 25, 8, 4, IRON_LIGHT).rect(40, 11, 3, 17, WOOD).rect(36, 2, 11, 9, STEEL).rect(36, 9, 11, 2, STEEL_DARK);
      break;
    case 'down':
      p.limb(34, 26, 40, 32, 4, IRON_LIGHT).rect(40, 30, 3, 9, WOOD).rect(36, 38, 11, 8, STEEL).rect(36, 44, 11, 2, STEEL_DARK);
      break;
    case 'ram':
      p.rect(33, 29, 5, 4, IRON_LIGHT).rect(38, 25, 8, 12, STEEL).rect(44, 25, 2, 12, STEEL_DARK);
      break;
    case 'rest':
      p.limb(34, 26, 39, 29, 4, IRON_LIGHT).rect(39, 24, 3, 16, WOOD).rect(36, 17, 9, 8, STEEL).rect(36, 23, 9, 2, STEEL_DARK);
      break;
  }
  return p.outline('#1d1826');
}
