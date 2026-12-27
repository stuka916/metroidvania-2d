// Finn y Jake para la portada, en pixel art. Se pintan en una rejilla pequeña y al final se les añade
// un contorno común: así brazos, cuerpo y cabeza forman una sola figura, sin costuras.
// Los dos miran a la derecha con los brazos estirados; quien los use voltea al que haga falta

export const HERO_GRID_WIDTH = 48;
export const HERO_GRID_HEIGHT = 50;
// Centro del personaje y columna en la que las manos agarran la cinta, en píxeles de la rejilla
export const HERO_CENTER_X = 19;
export const HERO_CENTER_Y = 28;
export const HERO_GRIP_X = 41;

export type PixelGrid = (string | null)[][];

export class Painter {
  readonly grid: PixelGrid;

  private readonly width: number;
  private readonly height: number;

  constructor(width = HERO_GRID_WIDTH, height = HERO_GRID_HEIGHT) {
    this.width = width;
    this.height = height;
    this.grid = Array.from({ length: height }, () => new Array<string | null>(width).fill(null));
  }

  rect(x: number, y: number, width: number, height: number, color: string): this {
    for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) this.set(col, row, color);
    return this;
  }

  // Rectángulo sin las esquinas (cut = píxeles que se recortan en cada una)
  rounded(x: number, y: number, width: number, height: number, cut: number, color: string): this {
    for (let row = 0; row < height; row++) {
      const edge = Math.min(row, height - 1 - row);
      const inset = Math.max(0, cut - edge);
      this.rect(x + inset, y + row, width - inset * 2, 1, color);
    }
    return this;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: string): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        if (((x - cx) / (rx + 0.3)) ** 2 + ((y - cy) / (ry + 0.3)) ** 2 <= 1) this.set(x, y, color);
      }
    }
    return this;
  }

  // Extremidad de grosor constante que baja o sube a escalones de un píxel
  limb(x1: number, y1: number, x2: number, y2: number, thickness: number, color: string): this {
    for (let x = x1; x <= x2; x++) {
      const y = Math.round(y1 + ((y2 - y1) * (x - x1)) / (x2 - x1));
      this.rect(x, y, 1, thickness, color);
    }
    return this;
  }

  outline(color: string): PixelGrid {
    return this.grid.map((row, y) =>
      row.map((pixel, x) => {
        if (pixel) return pixel;
        const touches = this.grid[y - 1]?.[x] || this.grid[y + 1]?.[x] || row[x - 1] || row[x + 1];
        return touches ? color : null;
      }),
    );
  }

  private set(x: number, y: number, color: string): void {
    if (y >= 0 && y < this.height && x >= 0 && x < this.width) this.grid[y][x] = color;
  }
}

export function paintFinn(): PixelGrid {
  const hat = '#fafafa', hatShade = '#cfd8dc', skin = '#ffcc99', ink = '#212121';
  const shirt = '#4fc3f7', shorts = '#1565c0';
  const p = new Painter();

  p.rounded(9, 24, 6, 12, 1, '#66bb6a').rect(9, 30, 5, 1, '#2e7d32'); // mochila
  for (const x of [15, 21]) p.rect(x, 40, 3, 3, skin).rect(x, 43, 3, 2, hat).rect(x, 45, 5, 3, ink); // piernas
  p.rect(13, 23, 13, 13, shirt).rect(13, 35, 13, 5, shorts).rect(19, 38, 1, 2, '#0d47a1');

  // Brazo de detrás (arriba) y de delante (abajo), con manga corta
  p.limb(29, 25, 39, 24, 3, skin).limb(24, 25, 29, 25, 3, shirt).ellipse(41, 25, 2, 2, skin);
  p.limb(28, 30, 39, 32, 3, skin).limb(22, 29, 28, 30, 3, shirt).ellipse(41, 33, 2, 2, skin);

  // Gorro con orejas y cara
  p.rounded(10, 1, 5, 6, 1, hat).rounded(24, 1, 5, 6, 1, hat);
  p.rounded(9, 4, 21, 19, 3, hat).rect(12, 22, 15, 1, hatShade).rect(9, 8, 1, 11, hatShade);
  p.rounded(14, 9, 14, 10, 2, skin);
  p.rect(17, 12, 2, 2, ink).rect(24, 12, 2, 2, ink);
  p.rect(18, 15, 1, 1, ink).rect(19, 16, 5, 1, ink).rect(24, 15, 1, 1, ink);
  return p.outline('#263238');
}

export function paintJake(): PixelGrid {
  const fur = '#ffb300', shade = '#e08e00', light = '#ffca45', ink = '#3e2723';
  const p = new Painter();

  for (const x of [13, 23]) p.rect(x, 39, 2, 7, fur).rect(x, 46, 5, 2, fur); // patas
  p.ellipse(19, 14, 11, 11, fur).rect(8, 14, 23, 14, fur).ellipse(19, 29, 12, 12, fur); // cabeza y cuerpo, una sola forma
  p.rounded(6, 9, 4, 7, 1, shade).rounded(29, 9, 4, 7, 1, shade); // orejas

  p.limb(28, 25, 39, 24, 3, fur).ellipse(41, 25, 2, 2, fur);
  p.limb(20, 28, 39, 32, 3, fur).ellipse(41, 33, 2, 2, fur);

  // Ojos grandes y mofletes caídos a los lados de la boca, con la nariz encima
  for (const x of [14, 26]) p.ellipse(x, 12, 4, 4, ink).ellipse(x, 12, 3, 3, '#ffffff').rect(x, 11, 3, 3, ink).rect(x + 2, 11, 1, 1, '#ffffff');
  p.rect(18, 20, 5, 3, '#7a2e1d');
  for (const x of [16, 24]) p.ellipse(x, 20, 3, 4, shade).ellipse(x, 19, 3, 4, light);
  p.rect(17, 16, 7, 3, light).rounded(18, 15, 5, 3, 1, ink);
  return p.outline('#6d4200');
}
