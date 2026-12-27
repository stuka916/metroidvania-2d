// Partituras del juego (composiciones originales). synth.ts las convierte en sonido.
// Cada compás tiene 8 corcheas: nota ("D5", "F#4"), "-" = alargar la anterior, "." = silencio

export type Wave = 'square' | 'triangle' | 'pulse' | 'sine';

export interface Track {
  bpm: number;
  // Un acorde por compás, de grave a agudo. Se repiten hasta cubrir la melodía
  chords: string[];
  melody: string[];
  melodyWave: Wave;
  // Corcheas en las que suena el bajo, y nota del acorde (0-2) que toca el arpegio en cada una ("." = ninguna)
  bass: string;
  arpeggio: string;
  // k = bombo, s = caja, h = platillo
  drums: string;
  // Volumen del eco (0 = seco)
  echo: number;
}

export const TRACKS = {
  // Portada: alegre y saltarina
  menu: {
    bpm: 126,
    chords: ['G2 B3 D4', 'E2 B3 E4', 'C2 C4 E4', 'D2 A3 D4', 'G2 B3 D4', 'B2 B3 F#4', 'C2 C4 E4', 'D2 A3 D4'],
    melody: [
      'G4 . B4 D5 - B4 A4 .', 'G4 - E4 . G4 A4 B4 -', 'C5 . E5 - D5 C5 . A4', 'B4 - A4 - . . D4 F#4',
      'G4 . B4 D5 - G5 F#5 .', 'D5 - B4 . F#4 A4 B4 -', 'E5 . D5 C5 - A4 C5 .', 'B4 A4 F#4 A4 G4 - . .',
    ],
    melodyWave: 'pulse',
    bass: 'x..x..x.',
    arpeggio: '.1.2.1.2',
    drums: 'k.h.s.h.',
    echo: 0.15,
  },
  // Zona 1: aventura nocturna, tranquila
  night: {
    bpm: 100,
    chords: ['D2 F3 A3', 'C2 E3 G3', 'A1 E3 C4', 'D2 F3 A3', 'F2 A3 C4', 'G2 B3 D4', 'A1 E3 C4', 'D2 F3 A3'],
    melody: [
      'D5 - - A4 D5 - E5 F5', 'G5 - E5 - C5 - - .', 'E5 - - C5 A4 - C5 E5', 'D5 - - - . . A4 C5',
      'F5 - - A5 G5 - F5 E5', 'D5 - G5 - B4 - D5 -', 'C5 - E5 - A4 - B4 C5', 'D5 - - - - - . .',
      'A4 - . D5 - . F5 -', 'E5 - - G4 C5 - - .', 'C5 - B4 - A4 - E4 -', 'F4 - A4 - D5 - - -',
      'C5 - A4 C5 F5 - - .', 'G5 - F5 - D5 - B4 -', 'C5 - B4 A4 E5 - - -', 'D5 - - - . . . .',
    ],
    melodyWave: 'triangle',
    bass: 'x...x...',
    arpeggio: '0.1.2.1.',
    drums: 'k...h.h.',
    echo: 0.3,
  },
  // Zona 2: caverna, lenta y con mucho eco
  ice: {
    bpm: 76,
    chords: ['E2 G3 B3', 'C2 G3 E4', 'A1 A3 C4', 'B1 F#3 D4', 'E2 G3 B3', 'G2 B3 D4', 'C2 G3 E4', 'B1 F#3 D4'],
    melody: [
      'B5 - - . F#5 - - .', 'G5 - - - . . E5 .', 'C6 - - . A5 - E5 -', 'F#5 - - - - . . .',
      '. . E5 - G5 - B5 -', 'D6 - - . B5 - - .', 'G5 - - . E5 - C5 -', 'D5 - - F#5 - - . .',
    ],
    melodyWave: 'sine',
    bass: 'x.......',
    arpeggio: '0..1..2.',
    drums: '........',
    echo: 0.5,
  },
  // Zona 3: Reino de Fuego, tensa y con percusión marcada
  fire: {
    bpm: 128,
    chords: ['E2 E3 G3', 'E2 E3 G3', 'F2 F3 A3', 'E2 E3 G3', 'A1 E3 C4', 'G1 D3 B3', 'F2 F3 A3', 'E2 E3 B3'],
    melody: [
      'E4 . E4 G4 - F4 E4 .', 'B4 - A4 - G4 F4 E4 -', 'F4 . F4 A4 - G4 F4 .', 'E4 - - - . . . .',
      'C5 . B4 A4 - E4 A4 .', 'B4 - G4 . D4 G4 B4 -', 'C5 - A4 F4 - A4 C5 -', 'B4 - - - . . D4 F4',
      'E4 . G4 B4 - G4 E4 .', 'E5 - D5 - B4 G4 A4 -', 'C5 . A4 F4 - A4 C5 .', 'B4 - - - . . G4 A4',
      'C5 - - A4 E5 - C5 -', 'D5 - B4 - G4 - - .', 'A4 G4 F4 - A4 - F4 -', 'E4 - - - - - . .',
    ],
    melodyWave: 'square',
    bass: 'x.xx.xx.',
    arpeggio: '..1..2.1',
    drums: 'k.hks.hk',
    echo: 0.18,
  },
  // Combate contra un jefe: rápida
  boss: {
    bpm: 160,
    chords: ['C2 G3 D#4', 'C2 G3 D#4', 'G#1 D#3 C4', 'A#1 F3 D4', 'C2 G3 D#4', 'F2 G#3 C4', 'G#1 D#3 C4', 'G1 G3 B3'],
    melody: [
      'C5 . G4 C5 D#5 - D5 C5', 'G4 - . G4 A#4 G4 F4 G4', 'G#4 . C5 - D#5 - C5 .', 'D5 - A#4 - F4 A#4 D5 .',
      'G5 - D#5 . C5 D#5 G5 -', 'G#5 - F5 - C5 - G#4 .', 'C5 D#5 C5 G#4 - C5 D#5 -', 'D5 - B4 - G4 B4 D5 F5',
    ],
    melodyWave: 'square',
    bass: 'xxxxxxxx',
    arpeggio: '0.21.012',
    drums: 'k.hks.kh',
    echo: 0.1,
  },
  // Zona 4: torre abandonada, solemne; campanadas con mucho eco
  tower: {
    bpm: 84,
    chords: ['F#2 A3 C#4', 'D2 A3 D4', 'B1 F#3 D4', 'C#2 G#3 F4', 'F#2 A3 C#4', 'E2 G#3 B3', 'D2 F#3 A3', 'C#2 G#3 F4'],
    melody: [
      'F#5 - - - C#5 - - -', 'D5 - - F#5 - - A4 -', 'B4 - D5 - F#5 - - -', 'F5 - - - . . . .',
      'A5 - - - F#5 - C#5 -', 'B4 - E5 - G#5 - - -', 'F#5 - D5 - A4 - B4 -', 'C#5 - - - - - . .',
    ],
    melodyWave: 'sine',
    bass: 'x...x...',
    arpeggio: '..1...2.',
    drums: 'k.......',
    echo: 0.45,
  },
  // Combate contra Tañira: a 120, un pulso exacto cada medio segundo (sus ataques van al compás)
  bell: {
    bpm: 120,
    chords: ['F#2 A3 C#4', 'F#2 A3 C#4', 'D2 A3 D4', 'C#2 G#3 F4', 'F#2 A3 C#4', 'B1 F#3 D4', 'D2 A3 F#4', 'C#2 G#3 F4'],
    melody: [
      'F#5 . C#5 . F#5 G#5 A5 .', 'G#5 - F#5 - C#5 - . .', 'D5 . F#5 . A5 F#5 D5 .', 'F5 - C#5 - G#4 - . .',
      'A5 . F#5 . C#5 F#5 A5 .', 'B5 - F#5 - D5 - B4 -', 'A5 F#5 D5 A4 D5 - F#5 -', 'F5 - G#5 - C#6 - - .',
    ],
    melodyWave: 'pulse',
    bass: 'x.x.x.x.',
    arpeggio: '.1.2.1.2',
    drums: 'k.s.k.s.',
    echo: 0.22,
  },
} satisfies Record<string, Track>;

export type TrackKey = keyof typeof TRACKS;
