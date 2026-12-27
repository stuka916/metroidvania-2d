import Phaser from 'phaser';
import { onControlLabels, type ControlLabels } from '../input/controls';
import { JAKE_ABILITIES, JAKE_ABILITY_LIST, type JakeAbility } from '../config/abilities';

const TITLE_COLOR = '#ffb300';
const TEXT_COLOR = '#9e9eb8';
const LINE_GAP = 2;

// Habilidades de Jake desbloqueadas y su control, bajo la vida. Sin ninguna desbloqueada no se ve
export class AbilityHud extends Phaser.GameObjects.Container {
  private lines: Phaser.GameObjects.Text;
  private unlocked: JakeAbility[] = [];
  private labels!: ControlLabels;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    scene.add.existing(this);

    const title = scene.add.text(0, 0, 'HABILIDADES', { fontFamily: 'monospace', fontSize: '13px', color: TITLE_COLOR });
    this.lines = scene.add.text(0, title.height + LINE_GAP, '', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: TEXT_COLOR,
      lineSpacing: LINE_GAP,
    });
    this.add([title, this.lines]);

    this.setScrollFactor(0).setDepth(100).setVisible(false);
    onControlLabels(this, (labels) => {
      this.labels = labels;
      this.redraw();
    });
  }

  setAbilities(isUnlocked: (ability: JakeAbility) => boolean): void {
    this.unlocked = JAKE_ABILITY_LIST.filter(isUnlocked);
    this.redraw();
    this.setVisible(this.unlocked.length > 0);
  }

  private redraw(): void {
    this.lines.setText(this.unlocked.map((ability) => `· ${JAKE_ABILITIES[ability].hudLabel(this.labels)}`));
  }
}
