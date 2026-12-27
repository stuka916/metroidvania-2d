import type { ControlLabels } from '../input/controls';

// Habilidades que Finn desbloquea durante la partida (las de Jake y las que encuentra). Un solo sitio con su nombre, el flag
// persistente que las guarda (state/worldState.ts) y la ayuda que se enseña al conseguirlas

export const JAKE_ABILITIES = {
  glider: {
    flag: 'jakeGliderUnlocked',
    name: 'Jake Ala Delta',
    hint: (c: ControlLabels) => `Tras el doble salto, mantén ${c.jump} para planear`,
    hudLabel: (c: ControlLabels) => `Planeo: mantener ${c.jump}`,
  },
  grapple: {
    flag: 'jakeGrappleUnlocked',
    name: 'Jake Gancho',
    hint: (c: ControlLabels) => `Pulsa ${c.grapple} cerca de un anclaje para lanzarte hacia él`,
    hudLabel: (c: ControlLabels) => `Gancho: ${c.grapple}`,
  },
  slam: {
    flag: 'slamUnlocked',
    name: 'Golpe resonante',
    hint: (c: ControlLabels) => `En el aire, ${c.down} + ${c.attack}: caes en picado y rompes suelos agrietados`,
    hudLabel: (c: ControlLabels) => `Golpe resonante: ${c.down} + ${c.attack} en el aire`,
  },
} as const;

export type JakeAbility = keyof typeof JAKE_ABILITIES;
export type JakeAbilityFlag = (typeof JAKE_ABILITIES)[JakeAbility]['flag'];

export const JAKE_ABILITY_LIST = Object.keys(JAKE_ABILITIES) as JakeAbility[];

// Acepta tanto el nombre corto ("glider") como el del flag ("jakeGliderUnlocked"): así en Tiled
// vale cualquiera de los dos en la propiedad "ability" de un pickup
export function parseJakeAbility(value: string | undefined): JakeAbility | undefined {
  if (!value) return undefined;
  return JAKE_ABILITY_LIST.find((ability) => ability === value || JAKE_ABILITIES[ability].flag === value);
}
