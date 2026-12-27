import Phaser from 'phaser';
import { isMapKey, type MapKey } from '../config/assets';
import { getPlayTime, setPlayTime } from './playTime';
import { getWorldFlags, restoreWorldFlags, resetWorldFlags } from './worldState';

// Partida guardada en el navegador (localStorage). Guarda los flags del mundo y el último punto de descanso.
// La vida no se guarda: al continuar se aparece en el punto de descanso con la vida completa

const STORAGE_KEY = 'metroidvania-2d:save';
// Súbelo si cambia el formato: las partidas de otra versión se ignoran
const SAVE_VERSION = 1;
const CHECKPOINT_KEY = 'checkpoint';

// Dónde se reaparece al morir o al continuar
export interface Checkpoint {
  map: MapKey;
  // Nombre del objeto de Tiled ("rest" o "spawn")
  spawn: string;
}

interface SaveData extends Checkpoint {
  version: number;
  flags: string[];
  // Opcional: las partidas anteriores a esta estadística no lo tienen
  playMs?: number;
}

const START: Checkpoint = { map: 'level1', spawn: 'start' };

export function getCheckpoint(registry: Phaser.Data.DataManager): Checkpoint {
  return (registry.get(CHECKPOINT_KEY) as Checkpoint | undefined) ?? START;
}

export function setCheckpoint(registry: Phaser.Data.DataManager, checkpoint: Checkpoint): void {
  registry.set(CHECKPOINT_KEY, checkpoint);
}

// Devuelve false si el navegador no deja guardar (almacenamiento bloqueado o lleno): el juego sigue igual
export function saveProgress(registry: Phaser.Data.DataManager): boolean {
  const { map, spawn } = getCheckpoint(registry);
  const data: SaveData = { version: SAVE_VERSION, map, spawn, flags: getWorldFlags(registry), playMs: Math.round(getPlayTime(registry)) };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

// Devuelve null si no hay partida o si los datos no son válidos
function readSave(): SaveData | null {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<SaveData> | null;
    if (!data || data.version !== SAVE_VERSION) return null;
    if (typeof data.map !== 'string' || !isMapKey(data.map) || typeof data.spawn !== 'string') return null;
    if (!Array.isArray(data.flags) || !data.flags.every((flag) => typeof flag === 'string')) return null;
    return data as SaveData;
  } catch {
    return null;
  }
}

export function hasSave(): boolean {
  return readSave() !== null;
}

// Restaura la partida guardada y devuelve dónde aparecer; null si no hay ninguna
export function continueGame(registry: Phaser.Data.DataManager): Checkpoint | null {
  const save = readSave();
  if (!save) return null;

  restoreWorldFlags(registry, save.flags);
  setPlayTime(registry, typeof save.playMs === 'number' ? save.playMs : 0);
  const checkpoint: Checkpoint = { map: save.map, spawn: save.spawn };
  setCheckpoint(registry, checkpoint);
  return checkpoint;
}

// Partida nueva: borra la guardada y devuelve el mundo a su estado inicial
export function startNewGame(registry: Phaser.Data.DataManager): Checkpoint {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Sin acceso al almacenamiento tampoco hay nada que borrar
  }
  resetWorldFlags(registry);
  setPlayTime(registry, 0);
  setCheckpoint(registry, START);
  return START;
}
