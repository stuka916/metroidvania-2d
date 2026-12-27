import type { Track, Wave } from './tracks';

// Suficiente para música de estilo 8 bits, y se calcula en la mitad de tiempo que a 44100
export const SAMPLE_RATE = 22050;
const STEPS_PER_BAR = 8;
const PEAK = 0.8;
const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const WAVES: Record<Wave, (phase: number) => number> = {
  square: (p) => (p < 0.5 ? 0.6 : -0.6),
  pulse: (p) => (p < 0.25 ? 0.7 : -0.5),
  triangle: (p) => 1 - 4 * Math.abs(p - 0.5),
  sine: (p) => Math.sin(p * Math.PI * 2),
};

// "F#4" → frecuencia en Hz (A4 = 440)
export function noteFrequency(note: string): number {
  const match = /^([A-G])(#?)(\d)$/.exec(note);
  if (!match) throw new Error(`Nota no válida: "${note}"`);
  const semitone = SEMITONES[match[1]] + (match[2] ? 1 : 0) + (Number(match[3]) + 1) * 12;
  return 440 * 2 ** ((semitone - 69) / 12);
}

// Convierte una partitura en muestras de audio. Todo lo que pasa del final (colas de notas, eco)
// se suma al principio, así que al repetirse en bucle no hay corte
export function renderTrack(track: Track): Float32Array<ArrayBuffer> {
  const stepSeconds = 60 / track.bpm / 2;
  const totalSteps = track.melody.length * STEPS_PER_BAR;
  const length = Math.round(totalSteps * stepSeconds * SAMPLE_RATE);
  const out = new Float32Array(length);

  const add = (step: number, seconds: number, sample: (t: number) => number) => {
    const start = Math.round(step * stepSeconds * SAMPLE_RATE);
    const count = Math.round(seconds * SAMPLE_RATE);
    for (let i = 0; i < count; i++) out[(start + i) % length] += sample(i / SAMPLE_RATE);
  };

  const tone = (step: number, steps: number, note: string, wave: Wave, volume: number, decay: number) => {
    const frequency = noteFrequency(note);
    const seconds = steps * stepSeconds;
    const shape = WAVES[wave];
    add(step, seconds, (t) => {
      // Ataque y final de unos milisegundos: sin ellos cada nota haría "clic"
      const envelope = Math.min(1, t / 0.008, (seconds - t) / 0.03) * Math.exp(-t * decay);
      return shape((t * frequency) % 1) * envelope * volume;
    });
  };

  // Melodía: una nota dura hasta la siguiente nota o silencio
  const steps = track.melody.flatMap((bar) => bar.split(' '));
  if (steps.length !== totalSteps) throw new Error(`La melodía tiene ${steps.length} corcheas y debería tener ${totalSteps}`);
  steps.forEach((token, step) => {
    if (token === '-' || token === '.') return;
    let duration = 1;
    while (steps[step + duration] === '-') duration++;
    tone(step, duration, token, track.melodyWave, 0.3, 1.5);
  });

  for (let step = 0; step < totalSteps; step++) {
    const beat = step % STEPS_PER_BAR;
    const chord = track.chords[Math.floor(step / STEPS_PER_BAR) % track.chords.length].split(' ');

    if (track.bass[beat] === 'x') tone(step, 1.6, chord[0], 'triangle', 0.42, 3);
    // El arpegio usa el bajo dos octavas más arriba y las otras dos notas del acorde
    const voice = track.arpeggio[beat];
    if (voice !== '.') {
      const note = voice === '0' ? chord[0].replace(/\d/, (octave) => String(Number(octave) + 2)) : chord[Number(voice)];
      tone(step, 1.8, note, 'pulse', 0.1, 5);
    }

    const drum = track.drums[beat];
    if (drum === 'k') add(step, 0.14, (t) => Math.sin(2 * Math.PI * (45 * t + 5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 22) * 0.5);
    if (drum === 's') add(step, 0.12, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 32) * 0.22);
    if (drum === 'h') add(step, 0.04, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 90) * 0.1);
  }

  if (track.echo > 0) {
    const dry = out.slice();
    const delay = Math.round(stepSeconds * 3 * SAMPLE_RATE);
    for (let repeat = 1; repeat <= 3; repeat++) {
      const volume = track.echo ** repeat;
      for (let i = 0; i < length; i++) out[(i + delay * repeat) % length] += dry[i] * volume;
    }
  }

  let peak = 0;
  for (const sample of out) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0) for (let i = 0; i < length; i++) out[i] *= PEAK / peak;
  return out;
}
