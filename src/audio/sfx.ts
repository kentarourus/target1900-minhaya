// Synthesized Web Audio API quiz SFX (fully offline, zero audio asset files)

let audioCtx: AudioContext | null = null;
let muted = false;

export function setSfxMuted(value: boolean): void {
  muted = value;
}

export function isSfxMuted(): boolean {
  return muted;
}

function getContext(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.16,
  delaySec = 0,
): void {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Crisp fast-buzz sound */
export function playBuzz(): void {
  playTone(880, 0.09, 'triangle', 0.22, 0);
  playTone(1320, 0.14, 'sine', 0.2, 0.055);
}

/** Tactile letter panel hit sound */
export function playPanelHit(letterIndex = 0): void {
  const base = 520 + Math.min(letterIndex, 10) * 38;
  playTone(base, 0.075, 'triangle', 0.14, 0);
}

/** Classic Pin-Pon correct chime */
export function playCorrect(): void {
  playTone(1046.5, 0.16, 'sine', 0.2, 0);
  playTone(783.99, 0.3, 'sine', 0.22, 0.13);
}

/** Classic Bu-Bu wrong buzzer */
export function playWrong(): void {
  playTone(185, 0.16, 'sawtooth', 0.13, 0);
  playTone(155, 0.26, 'sawtooth', 0.14, 0.15);
}

/** Low countdown warning tick */
export function playTickWarn(): void {
  playTone(980, 0.045, 'square', 0.07, 0);
}

/** Victory fanfare */
export function playVictory(): void {
  playTone(523.25, 0.12, 'triangle', 0.18, 0);
  playTone(659.25, 0.12, 'triangle', 0.18, 0.1);
  playTone(783.99, 0.14, 'triangle', 0.18, 0.2);
  playTone(1046.5, 0.34, 'sine', 0.22, 0.32);
}
