import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/constants';
import { SCENES } from '../config/sceneKeys';
import { continueGame, hasSave, startNewGame, type Checkpoint } from '../state/saveGame';
import { Music } from '../audio/Music';
import { Menu, type MenuOption } from '../ui/Menu';
import { createTitleArt } from '../ui/TitleArt';

const FADE_MS = 300;
// Panel de controles: teclas a la izquierda de esta columna y acciones a la derecha
const CONTROLS_COLUMN_X = GAME_WIDTH / 2 - 70;

const CONTROLS: [string, string][] = [
  ['A / D', 'Moverse'],
  ['ESPACIO', 'Saltar (otra vez en el aire: doble salto)'],
  ['Contra una pared', 'Mantén la dirección para deslizarte'],
  ['ESPACIO en pared', 'Wall jump'],
  ['SHIFT', 'Dash'],
  ['J', 'Atacar (también activa palancas)'],
  ['ESPACIO mantenido', 'Planear tras el doble salto (con Jake)'],
  ['K', 'Gancho hacia un anclaje (con Jake)'],
  ['S + J en el aire', 'Golpe resonante (al conseguirlo)'],
  ['W', 'Entrar por una puerta / descansar'],
  ['ESC / P', 'Pausa'],
  ['M', 'Quitar o poner la música'],
];

export class MainMenuScene extends Phaser.Scene {
  private mainMenu!: Menu;
  private newGamePanel!: Phaser.GameObjects.Container;
  private controlsPanel!: Phaser.GameObjects.Container;
  private isStarting = false;

  constructor() {
    super({ key: SCENES.MAIN_MENU });
  }

  create(): void {
    this.isStarting = false;
    this.cameras.main.fadeIn(FADE_MS);

    Music.play(this, 'menu');
    createTitleArt(this);
    // Fondo oscuro para que las opciones se lean sobre los rayos
    this.add.rectangle(GAME_WIDTH / 2, 444, 420, 156, 0x10102a, 0.82).setStrokeStyle(3, 0xffb300);

    const controls: MenuOption = { label: 'Controles', onSelect: () => this.showControls(true) };
    this.mainMenu = new Menu(
      this,
      GAME_WIDTH / 2,
      hasSave() ? 400 : 422, // centrado en el recuadro con tres o con dos opciones
      hasSave()
        ? [
            { label: 'Continuar', onSelect: () => this.startGame(() => continueGame(this.registry)) },
            { label: 'Nueva partida', onSelect: () => this.showNewGameWarning(true) },
            controls,
          ]
        : [{ label: 'Jugar', onSelect: () => this.startGame(() => startNewGame(this.registry)) }, controls],
    );

    this.newGamePanel = this.createNewGamePanel().setVisible(false);

    this.controlsPanel = this.createControlsPanel().setVisible(false);

    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 30, 'W/S o flechas para elegir · ENTER para confirmar', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#ffffff',
        stroke: '#10102a',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
  }

  // Empezar de nuevo borra la partida guardada: se pide confirmación, con "Cancelar" ya elegido
  private createNewGamePanel(): Phaser.GameObjects.Container {
    const panel = this.add.container(0, 0);
    panel.add(
      this.add
        .text(GAME_WIDTH / 2, 392, 'Se borrará la partida guardada', { fontFamily: 'monospace', fontSize: '18px', color: '#ffffff' })
        .setOrigin(0.5),
    );
    panel.add(
      new Menu(this, GAME_WIDTH / 2, 440, [
        { label: 'Cancelar', onSelect: () => this.showNewGameWarning(false) },
        { label: 'Borrar y empezar', onSelect: () => this.startGame(() => startNewGame(this.registry)) },
      ]),
    );
    return panel;
  }

  private createControlsPanel(): Phaser.GameObjects.Container {
    const panel = this.add.container(0, 0);
    const lineStyle = { fontFamily: 'monospace', fontSize: '16px' };

    panel.add(this.add.rectangle(GAME_WIDTH / 2, 395, 760, 300, 0x10102a, 0.95).setStrokeStyle(3, 0xffb300));

    CONTROLS.forEach(([keys, action], i) => {
      const y = 254 + i * 20;
      panel.add(this.add.text(CONTROLS_COLUMN_X - 20, y, keys, { ...lineStyle, color: '#ffeb3b' }).setOrigin(1, 0));
      panel.add(this.add.text(CONTROLS_COLUMN_X, y, action, { ...lineStyle, color: '#ffffff' }));
    });

    // Un Menu dentro de otro contenedor: al ocultar el panel, el Menu deja de responder al teclado
    panel.add(new Menu(this, GAME_WIDTH / 2, 520, [{ label: 'Volver', onSelect: () => this.showControls(false) }]));
    return panel;
  }

  private showNewGameWarning(visible: boolean): void {
    this.newGamePanel.setVisible(visible);
    this.mainMenu.setVisible(!visible);
  }

  private showControls(visible: boolean): void {
    this.controlsPanel.setVisible(visible);
    this.mainMenu.setVisible(!visible);
  }

  // prepare deja listo el estado del mundo (partida nueva o guardada) y dice dónde aparecer
  private startGame(prepare: () => Checkpoint | null): void {
    if (this.isStarting) return;
    this.isStarting = true;

    // La partida guardada pudo desaparecer con el menú abierto (p. ej. borrada desde otra pestaña)
    const level = prepare() ?? startNewGame(this.registry);
    this.cameras.main.fadeOut(FADE_MS, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.scene.start(SCENES.GAME, level);
    });
  }
}
