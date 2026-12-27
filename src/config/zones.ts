import type { MapKey } from './assets';
import type { TrackKey } from '../audio/tracks';
import type { BackdropKey } from '../world/Backdrop';

// Ambiente de cada mapa: qué fondo se dibuja detrás y qué música suena
export const ZONES: Record<MapKey, { backdrop: BackdropKey; music: TrackKey }> = {
  level1: { backdrop: 'night', music: 'night' },
  level2: { backdrop: 'ice', music: 'ice' },
  level3: { backdrop: 'fire', music: 'fire' },
  level4: { backdrop: 'tower', music: 'tower' },
};
