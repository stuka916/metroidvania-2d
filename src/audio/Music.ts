import Phaser from 'phaser';
import { TRACKS, type TrackKey } from './tracks';
import { SAMPLE_RATE, renderTrack } from './synth';

const VOLUME = 0.32;
// En pausa se oye de fondo, más baja
const DUCKED_VOLUME = 0.12;
const FADE_IN_MS = 900;
const MUTE_KEY = 'KeyM';
const MUTE_STORAGE_KEY = 'metroidvania-2d:music-muted';

type MusicSound = Phaser.Sound.WebAudioSound;

// El sonido es de todo el juego, no de una escena: la música sigue sonando al morir o reiniciar la zona
let current: { track: TrackKey; sound: MusicSound; fade: Phaser.Tweens.Tween } | null = null;
let muted = false;

export const Music = {
  // Se llama una vez al arrancar: M silencia la música en cualquier pantalla
  init(): void {
    try {
      muted = localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      // Sin almacenamiento (navegación privada): simplemente no se recuerda
    }
    window.addEventListener('keydown', (event) => {
      if (event.code !== MUTE_KEY || event.repeat) return;
      muted = !muted;
      current?.sound.setMute(muted);
      try {
        localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
      } catch {
        // Igual que arriba
      }
    });
  },

  // Si ya suena esa pista, no la corta
  play(scene: Phaser.Scene, track: TrackKey): void {
    if (current?.track === track) {
      current.sound.setVolume(VOLUME);
      return;
    }
    // Sin Web Audio (navegadores muy antiguos) el juego funciona igual, sin música
    if (!(scene.sound instanceof Phaser.Sound.WebAudioSoundManager)) return;

    // El fundido se corta antes: si no, seguiría cambiando el volumen de un sonido ya destruido
    if (current && !current.fade.isDestroyed()) current.fade.stop();
    current?.sound.destroy();
    const key = `music-${track}`;
    if (!scene.cache.audio.exists(key)) {
      const samples = renderTrack(TRACKS[track]);
      const buffer = scene.sound.context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      scene.cache.audio.add(key, buffer);
    }
    const sound = scene.sound.add(key, { loop: true, volume: 0, mute: muted }) as MusicSound;
    sound.play();
    const fade = scene.tweens.add({ targets: sound, volume: VOLUME, duration: FADE_IN_MS });
    current = { track, sound, fade };
  },

  setDucked(ducked: boolean): void {
    current?.sound.setVolume(ducked ? DUCKED_VOLUME : VOLUME);
  },
};
