import Phaser from 'phaser';
import { Pad, type InputDevice, type PadButton } from './gamepad';

const { A, D, S, W, P, SPACE, SHIFT, J, K, ESC } = Phaser.Input.Keyboard.KeyCodes;

// Único sitio que dice qué tecla y qué botón hace cada cosa
const ACTIONS = {
  left: { keys: [A], buttons: ['left'] },
  right: { keys: [D], buttons: ['right'] },
  down: { keys: [S], buttons: ['down'] },
  jump: { keys: [SPACE], buttons: ['cross'] },
  dash: { keys: [SHIFT], buttons: ['r2', 'circle'] },
  attack: { keys: [J], buttons: ['square'] },
  grapple: { keys: [K], buttons: ['triangle'] },
  interact: { keys: [W], buttons: ['up'] },
  pause: { keys: [ESC, P], buttons: ['options'] },
} satisfies Record<string, { keys: number[]; buttons: PadButton[] }>;

export type Action = keyof typeof ACTIONS;

// Teclado y mando a la vez, para una escena. Cada escena declara solo las acciones que usa
export class Controls<T extends Action> {
  private keys = new Map<T, Phaser.Input.Keyboard.Key[]>();

  constructor(scene: Phaser.Scene, actions: readonly T[]) {
    const keyboard = scene.input.keyboard!;
    for (const action of actions) this.keys.set(action, ACTIONS[action].keys.map((code) => keyboard.addKey(code)));
  }

  isDown(action: T): boolean {
    return this.keys.get(action)!.some((key) => key.isDown) || ACTIONS[action].buttons.some((button) => Pad.isDown(button));
  }

  // JustDown y JustUp se "consumen" al consultarlos: se leen todas las teclas, sin parar en la primera
  justDown(action: T): boolean {
    const keys = this.keys.get(action)!.filter((key) => Phaser.Input.Keyboard.JustDown(key));
    return keys.length > 0 || ACTIONS[action].buttons.some((button) => Pad.justDown(button));
  }

  justUp(action: T): boolean {
    const keys = this.keys.get(action)!.filter((key) => Phaser.Input.Keyboard.JustUp(key));
    return keys.length > 0 || ACTIONS[action].buttons.some((button) => Pad.justUp(button));
  }
}

// Cómo se llama cada control en los carteles, según lo que se esté usando
const LABELS = {
  keyboard: { jump: 'ESPACIO', attack: 'J', grapple: 'K', down: 'S', interact: 'W', pause: 'ESC' },
  pad: { jump: '✕', attack: '☐', grapple: '△', down: 'ABAJO', interact: 'ARRIBA', pause: 'OPTIONS' },
} satisfies Record<InputDevice, Partial<Record<Action, string>>>;

export type ControlLabels = Record<keyof (typeof LABELS)['keyboard'], string>;

export function controlLabels(): ControlLabels {
  return LABELS[Pad.device];
}

// Mantiene al día algo que nombra controles: se dibuja ahora y cada vez que se pasa del teclado al mando
// o al revés, hasta que se destruye owner
export function onControlLabels(owner: Phaser.GameObjects.GameObject, draw: (labels: ControlLabels) => void): void {
  const redraw = () => draw(controlLabels());
  owner.once(Phaser.GameObjects.Events.DESTROY, Pad.onChange(redraw));
  redraw();
}
