import Phaser from 'phaser';
import { Pad } from '../input/gamepad';

const SPACING = 44;
const COLOR_IDLE = '#9e9eb8';
const COLOR_SELECTED = '#ffeb3b';

export interface MenuOption {
  label: string;
  onSelect: () => void;
}

// Lista vertical de opciones que se maneja con teclado (W/S o flechas + ENTER/ESPACIO), con ratón o con mando.
// Solo responde mientras es visible, así varias listas pueden convivir en la misma escena
export class Menu extends Phaser.GameObjects.Container {
  private options: MenuOption[];
  private items: Phaser.GameObjects.Text[];
  private selectedIndex = 0;
  private onBack?: () => void;

  // onBack: qué hace ○ en el mando (volver atrás)
  constructor(scene: Phaser.Scene, x: number, y: number, options: MenuOption[], onBack?: () => void) {
    super(scene, x, y);
    scene.add.existing(this);
    this.options = options;
    this.onBack = onBack;

    this.items = options.map((option, i) => {
      const item = scene.add
        .text(0, i * SPACING, option.label, { fontFamily: 'monospace', fontSize: '24px', color: COLOR_IDLE })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      item.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER, () => this.select(i));
      item.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.confirm());
      return item;
    });
    this.add(this.items);
    this.select(0);

    scene.input.keyboard?.on(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.handleKey);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.handlePad);
  }

  destroy(fromScene?: boolean): void {
    this.scene?.input.keyboard?.off(Phaser.Input.Keyboard.Events.ANY_KEY_DOWN, this.handleKey);
    this.scene?.events.off(Phaser.Scenes.Events.UPDATE, this.handlePad);
    super.destroy(fromScene);
  }

  // Función flecha como propiedad: mantiene "this" y es la misma referencia para on() y off()
  private handleKey = (event: KeyboardEvent): void => {
    if (!this.isShown()) return;

    switch (event.code) {
      case 'ArrowUp':
      case 'KeyW':
        this.move(-1);
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.move(1);
        break;
      case 'Enter':
      case 'Space':
        this.confirm();
        break;
    }
  };

  private handlePad = (): void => {
    if (!this.isShown()) return;
    if (Pad.justDown('up')) this.move(-1);
    if (Pad.justDown('down')) this.move(1);
    if (Pad.justDown('cross')) this.confirm();
    else if (this.onBack && Pad.justDown('circle')) this.scene.time.delayedCall(0, this.onBack);
  };

  private move(step: -1 | 1): void {
    this.select((this.selectedIndex + step + this.items.length) % this.items.length);
  }

  // Ocultar un contenedor no cambia el "visible" de sus hijos: hay que mirar también los contenedores padre
  private isShown(): boolean {
    let object: Phaser.GameObjects.Container | null = this;
    while (object) {
      if (!object.visible) return false;
      object = object.parentContainer;
    }
    return true;
  }

  private select(index: number): void {
    this.selectedIndex = index;
    this.items.forEach((item, i) => {
      const selected = i === index;
      item.setColor(selected ? COLOR_SELECTED : COLOR_IDLE);
      item.setText(selected ? `▸ ${this.options[i].label} ◂` : this.options[i].label);
    });
  }

  private confirm(): void {
    // Se ejecuta en el siguiente tick: si la acción muestra otro menú, la misma pulsación
    // de ENTER no debe llegar también a ese menú nuevo y activarlo al instante
    const option = this.options[this.selectedIndex];
    this.scene.time.delayedCall(0, option.onSelect);
  }
}
