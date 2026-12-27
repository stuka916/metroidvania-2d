import Phaser from 'phaser';
import { SPRITESHEETS, animationKey, type SheetAnimation, type SpritesheetConfig } from '../config/assets';

// Crea las animaciones de una hoja de sprites. Se puede llamar las veces que haga falta:
// las animaciones viven en el AnimationManager del juego (no en la escena) y sobreviven a
// scene.restart / scene.start, así que las que ya existen se saltan en vez de duplicarse
export function registerSheetAnimations(
  scene: Phaser.Scene,
  sheet: SpritesheetConfig,
  animations: Record<string, SheetAnimation>,
): void {
  if (!scene.textures.exists(sheet.key)) {
    console.warn(`[animations] La textura "${sheet.key}" no está cargada; no se crean sus animaciones`);
    return;
  }

  for (const [name, animation] of Object.entries(animations)) {
    const key = animationKey(sheet.key, name);
    if (scene.anims.exists(key)) continue;

    if (animation.frames > sheet.columns) {
      throw new Error(`[animations] "${key}" tiene ${animation.frames} frames, pero la fila solo tiene ${sheet.columns}`);
    }

    const start = animation.row * sheet.columns;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(sheet.key, { start, end: start + animation.frames - 1 }),
      frameRate: animation.frameRate,
      repeat: animation.repeat,
    });
  }
}

// Registra las animaciones de todas las hojas declaradas en config/assets.ts
export function registerAllAnimations(scene: Phaser.Scene): void {
  for (const { sheet, animations } of SPRITESHEETS) {
    registerSheetAnimations(scene, sheet, animations);
  }
}
