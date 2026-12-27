import { Painter, type PixelGrid } from '../ui/titleHeroes';

// Tañira, la Campana Hueca: una campana de bronce agrietada que flota sola. Dentro solo hay oscuridad y dos ojos.
// Rejilla de 48x48 que el juego amplía x2
export const TANIRA_GRID = 48;

export const TANIRA_POSES = {
  left: { swing: -3, eyes: 'open' },
  right: { swing: 3, eyes: 'open' },
  toll: { swing: 0, eyes: 'wide' },
  drop: { swing: 0, eyes: 'shut' },
  stunned: { swing: 6, eyes: 'dizzy' },
} as const;

export type TaniraPose = keyof typeof TANIRA_POSES;

const BRONZE = '#b07a3a';
const BRONZE_LIGHT = '#d9a557';
const BRONZE_DARK = '#7a5029';
const VERDIGRIS = '#5fa08c';
const VOID = '#1a1230';
const GLOW = '#c9a6ff';
const GLOW_BRIGHT = '#f3e9ff';

export function paintTanira(pose: TaniraPose): PixelGrid {
  const { swing, eyes } = TANIRA_POSES[pose];
  const p = new Painter(TANIRA_GRID, TANIRA_GRID);

  // Badajo colgando por debajo: es lo que se balancea
  p.rect(23 + Math.round(swing / 2), 38, 2, 5, BRONZE_DARK).ellipse(24 + swing, 43, 3, 3, BRONZE_LIGHT);
  // Asa
  p.rounded(18, 1, 12, 8, 2, BRONZE_DARK);
  // Copa: se ensancha hacia la boca
  for (let y = 6; y < 39; y++) {
    const t = (y - 6) / 32;
    const half = Math.round(9 + 4 * Math.sin(t * Math.PI * 0.5) + 6 * t ** 3);
    p.rect(24 - half, y, half * 2, 1, BRONZE);
    p.rect(24 - half + 2, y, 3, 1, BRONZE_LIGHT).rect(24 + half - 4, y, 4, 1, BRONZE_DARK);
  }
  // Aros de cardenillo y labio
  p.rect(13, 13, 22, 2, VERDIGRIS).rect(4, 37, 40, 3, BRONZE_LIGHT).rect(4, 39, 40, 1, BRONZE_DARK);
  // Hueco con los ojos
  p.rounded(14, 18, 20, 15, 4, VOID);
  if (eyes === 'open') p.rect(18, 23, 3, 4, GLOW).rect(27, 23, 3, 4, GLOW);
  if (eyes === 'wide') p.ellipse(19, 25, 2, 3, GLOW).ellipse(28, 25, 2, 3, GLOW).rect(19, 25, 1, 1, GLOW_BRIGHT).rect(28, 25, 1, 1, GLOW_BRIGHT);
  if (eyes === 'shut') p.rect(17, 24, 5, 1, GLOW_BRIGHT).rect(26, 24, 5, 1, GLOW_BRIGHT);
  if (eyes === 'dizzy') for (const x of [17, 26]) for (let i = 0; i < 4; i++) p.rect(x + i, 23 + i, 1, 1, GLOW).rect(x + 3 - i, 23 + i, 1, 1, GLOW);
  // Grieta: brilla cuando está aturdida
  const crack = eyes === 'dizzy' ? GLOW_BRIGHT : VOID;
  for (const [x, y] of [[33, 9], [32, 10], [32, 11], [33, 12], [34, 13], [33, 14], [33, 15], [34, 16], [35, 17], [35, 18]]) p.rect(x, y, 1, 1, crack);
  return p.outline('#24170f');
}
