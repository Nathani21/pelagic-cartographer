export interface AudioFrame {
  speed: number;
  sirenActive: boolean;
  sirenIntensity: number;
  resisting: boolean;
}

export interface GameAudio {
  /** Browsers only allow sound after a key press or tap, so call this from one. */
  unlock(): void;
  update(frame: AudioFrame): void;
}

/** Engine hum and siren cue, made with Web Audio oscillators. */
export function createAudio(): GameAudio {
  let audioCtx: AudioContext | null = null;
  let engineOsc: OscillatorNode | null = null;
  let engineGain: GainNode | null = null;
  let sirenOsc: OscillatorNode | null = null;
  let sirenGain: GainNode | null = null;

  function unlockAudio(): void {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume();
      }
      return;
    }
    const AudioCtor = window.AudioContext;
    if (!AudioCtor) {
      return;
    }
    audioCtx = new AudioCtor();
    engineOsc = audioCtx.createOscillator();
    engineGain = audioCtx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 52;
    engineGain.gain.value = 0.02;
    engineOsc.connect(engineGain);
    engineGain.connect(audioCtx.destination);
    engineOsc.start();

    sirenOsc = audioCtx.createOscillator();
    sirenGain = audioCtx.createGain();
    sirenOsc.type = 'sine';
    sirenOsc.frequency.value = 440;
    sirenGain.gain.value = 0;
    sirenOsc.connect(sirenGain);
    sirenGain.connect(audioCtx.destination);
    sirenOsc.start();
  }

  return {
    unlock: unlockAudio,
    update({ speed, sirenActive, sirenIntensity, resisting }) {
      if (engineOsc && engineGain && audioCtx) {
        engineOsc.frequency.setTargetAtTime(52 + Math.abs(speed) * 4, audioCtx.currentTime, 0.08);
      }
      if (sirenOsc && sirenGain && audioCtx) {
        const targetFreq = sirenActive ? 380 + sirenIntensity * 260 - (resisting ? 70 : 0) : 320;
        const targetGain = sirenActive ? sirenIntensity * (resisting ? 0.012 : 0.03) : 0;
        sirenOsc.frequency.setTargetAtTime(targetFreq, audioCtx.currentTime, 0.12);
        sirenGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.12);
      }
    },
  };
}
