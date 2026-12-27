import Phaser from 'phaser';

// Tiempo jugado en esta partida (ms), sin contar menús ni pausas. Se guarda con la partida (saveGame.ts)
const PLAY_TIME_KEY = 'play-time';

export function getPlayTime(registry: Phaser.Data.DataManager): number {
  return (registry.get(PLAY_TIME_KEY) as number | undefined) ?? 0;
}

export function setPlayTime(registry: Phaser.Data.DataManager, ms: number): void {
  registry.set(PLAY_TIME_KEY, ms);
}

export function addPlayTime(registry: Phaser.Data.DataManager, ms: number): void {
  setPlayTime(registry, getPlayTime(registry) + ms);
}
