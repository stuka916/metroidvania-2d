import Phaser from 'phaser';

// Mando (PS4 u otro que el navegador reconozca con la distribución "standard"). Se lee una vez por frame
// con la Gamepad API y se traduce a botones con nombre; quién los usa está en controls.ts

export type PadButton = 'left' | 'right' | 'up' | 'down' | 'cross' | 'circle' | 'square' | 'triangle' | 'r2' | 'options';
export type InputDevice = 'keyboard' | 'pad';

// Posición de cada botón en la distribución "standard"
const BUTTONS: Record<PadButton, number> = {
  cross: 0,
  circle: 1,
  square: 2,
  triangle: 3,
  r2: 7,
  options: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
};
const PAD_BUTTONS = Object.keys(BUTTONS) as PadButton[];

// El joystick cuenta como pulsado al pasar de PRESS y se suelta al bajar de RELEASE: con un solo umbral,
// el temblor del dedo cerca del límite daría pulsaciones repetidas
const STICK_PRESS = 0.45;
const STICK_RELEASE = 0.3;
// Hacia arriba cruza puertas: se exige un gesto claro, para no entrar sin querer al correr en diagonal
const STICK_UP_PRESS = 0.7;

let held = new Set<PadButton>();
let previous = new Set<PadButton>();
let device: InputDevice = 'keyboard';
let connected = false;
const changes = new Phaser.Events.EventEmitter();

function readPads(): Gamepad[] {
  // null en los huecos sin mando; sin permiso del navegador, lanza un error
  try {
    return navigator.getGamepads().filter((pad): pad is Gamepad => pad !== null && pad.connected && pad.mapping === 'standard');
  } catch {
    return [];
  }
}

function isHeld(pad: Gamepad, button: PadButton): boolean {
  if (pad.buttons[BUTTONS[button]]?.pressed) return true;

  const [x = 0, y = 0] = pad.axes;
  const threshold = held.has(button) ? STICK_RELEASE : STICK_PRESS;
  switch (button) {
    case 'left':
      return x < -threshold;
    case 'right':
      return x > threshold;
    case 'down':
      return y > threshold;
    case 'up':
      return y < -(held.has('up') ? STICK_RELEASE : STICK_UP_PRESS) && Math.abs(y) > Math.abs(x);
    default:
      return false;
  }
}

function setState(nextDevice: InputDevice, nextConnected: boolean): void {
  if (nextDevice === device && nextConnected === connected) return;
  device = nextDevice;
  connected = nextConnected;
  changes.emit('change');
}

export const Pad = {
  // Se llama una vez al arrancar
  init(game: Phaser.Game): void {
    game.events.on(Phaser.Core.Events.PRE_STEP, () => {
      const pads = readPads();
      previous = held;
      held = new Set(PAD_BUTTONS.filter((button) => pads.some((pad) => isHeld(pad, button))));

      const pressed = PAD_BUTTONS.some((button) => Pad.justDown(button));
      // Sin tocar teclado ni ratón el sonido sigue bloqueado: se intenta activar también desde el mando
      if (pressed && game.sound instanceof Phaser.Sound.WebAudioSoundManager && game.sound.context.state === 'suspended') {
        game.sound.context.resume().catch(() => undefined);
      }

      const isConnected = pads.length > 0;
      setState(pressed ? 'pad' : isConnected ? device : 'keyboard', isConnected);
    });
    window.addEventListener('keydown', () => setState('keyboard', connected));
  },

  isDown: (button: PadButton): boolean => held.has(button),
  justDown: (button: PadButton): boolean => held.has(button) && !previous.has(button),
  justUp: (button: PadButton): boolean => !held.has(button) && previous.has(button),

  // Lo último que se ha usado: decide qué botones enseñan los carteles
  get device(): InputDevice {
    return device;
  },

  get isConnected(): boolean {
    return connected;
  },

  // Avisa al cambiar de dispositivo o al conectar o desconectar un mando. Devuelve cómo dejar de escuchar
  onChange(listener: () => void): () => void {
    changes.on('change', listener);
    return () => changes.off('change', listener);
  },

  // Vibración, solo si se está jugando con el mando y el navegador la admite. strength: de 0 a 1
  rumble(strength: number, durationMs: number): void {
    if (device !== 'pad') return;
    for (const pad of readPads()) {
      pad.vibrationActuator
        ?.playEffect('dual-rumble', { duration: durationMs, strongMagnitude: strength, weakMagnitude: strength / 2 })
        .catch(() => undefined);
    }
  },
};
