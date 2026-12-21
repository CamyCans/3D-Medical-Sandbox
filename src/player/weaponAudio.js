/**
 * Synthesizes distinct Web Audio gunshot effects for pistol, shotgun, and rifle.
 */

/**
 * Creates a reusable gunshot audio player.
 * @returns {{ playShot: (audioConfig: object) => void }}
 */
export function createWeaponAudio() {
  let audioCtx = null;

  /**
   * Ensures AudioContext is initialized and resumed when available.
   * @returns {AudioContext | null}
   */
  function getContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  /**
   * Plays a filtered noise burst layered with a low-frequency punch transient.
   * @param {object} cfg Audio configuration from WEAPONS[id].audio.
   */
  function playShot(cfg) {
    try {
      const ctx = getContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const sampleCount = Math.floor(ctx.sampleRate * cfg.duration);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * cfg.decay));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cfg.startFreq, now);
      filter.frequency.exponentialRampToValueAtTime(cfg.endFreq, now + cfg.duration);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(cfg.volume, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + cfg.duration);
      noise.connect(filter).connect(noiseGain).connect(ctx.destination);
      noise.start(now);

      const punch = ctx.createOscillator();
      punch.type = 'triangle';
      punch.frequency.setValueAtTime(cfg.punchFreq, now);
      punch.frequency.exponentialRampToValueAtTime(36, now + 0.09);

      const punchGain = ctx.createGain();
      punchGain.gain.setValueAtTime(cfg.punchVolume, now);
      punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      punch.connect(punchGain).connect(ctx.destination);
      punch.start(now);
      punch.stop(now + 0.1);
    } catch {
      // Audio playback is optional and fails silently when restricted.
    }
  }

  return { playShot };
}
