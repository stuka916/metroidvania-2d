import Phaser from 'phaser';
import { JAKE_ABILITIES, type JakeAbility } from '../config/abilities';

// Estado del mundo que debe sobrevivir a los cambios de zona y a las muertes (palancas activadas,
// barreras abiertas...). Se guarda en el registry de Phaser, que es global al juego y no se borra
// al reiniciar o cambiar de escena

const FLAGS_KEY = 'world-flags';

export function getWorldFlags(registry: Phaser.Data.DataManager): string[] {
  return (registry.get(FLAGS_KEY) as string[] | undefined) ?? [];
}

export function resetWorldFlags(registry: Phaser.Data.DataManager): void {
  registry.set(FLAGS_KEY, []);
}

// Al continuar una partida guardada (state/saveGame.ts)
export function restoreWorldFlags(registry: Phaser.Data.DataManager, flags: readonly string[]): void {
  registry.set(FLAGS_KEY, [...flags]);
}

export function hasWorldFlag(registry: Phaser.Data.DataManager, flag: string): boolean {
  return getWorldFlags(registry).includes(flag);
}

export function setWorldFlag(registry: Phaser.Data.DataManager, flag: string): void {
  const flags = getWorldFlags(registry);
  if (!flags.includes(flag)) registry.set(FLAGS_KEY, [...flags, flag]);
}

// Corazones recogidos: cada uno es un flag y sube en uno la vida máxima
const HEART_PREFIX = 'heart:';

export function heartFlag(map: string, heartName: string): string {
  return `${HEART_PREFIX}${map}:${heartName}`;
}

export function countHearts(registry: Phaser.Data.DataManager): number {
  return getWorldFlags(registry).filter((flag) => flag.startsWith(HEART_PREFIX)).length;
}

// Habilidades de Jake (jakeGliderUnlocked, jakeGrappleUnlocked): son flags del mundo más, así que
// sobreviven a muertes y cambios de zona, y resetWorldFlags (nueva partida) las vuelve a bloquear
export function isAbilityUnlocked(registry: Phaser.Data.DataManager, ability: JakeAbility): boolean {
  return hasWorldFlag(registry, JAKE_ABILITIES[ability].flag);
}

// Devuelve true solo si estaba bloqueada (así quien la desbloquea sabe si debe anunciarla)
export function unlockAbility(registry: Phaser.Data.DataManager, ability: JakeAbility): boolean {
  if (isAbilityUnlocked(registry, ability)) return false;
  setWorldFlag(registry, JAKE_ABILITIES[ability].flag);
  return true;
}
