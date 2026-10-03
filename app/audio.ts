/**
 * Web Audio sound synthesizers for underwater exploration game
 * Uses pure Web Audio API with zero external audio assets
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

/**
 * Play pleasant success chime when a mission or challenge is passed
 */
export function playSuccessChime() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + idx * 0.08);

    gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
    gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.08 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.45);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + idx * 0.08);
    osc.stop(now + idx * 0.08 + 0.5);
  });
}

/**
 * Play celebratory victory fanfare when all missions are finished and certificate is awarded
 */
export function playVictoryFanfare() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const sequence = [
    { freq: 392.0, time: 0, dur: 0.16 },    // G4
    { freq: 523.25, time: 0.18, dur: 0.16 }, // C5
    { freq: 659.25, time: 0.36, dur: 0.16 }, // E5
    { freq: 783.99, time: 0.54, dur: 0.32 }, // G5
    { freq: 659.25, time: 0.88, dur: 0.14 }, // E5
    { freq: 1046.5, time: 1.04, dur: 0.75 }, // C6
  ];

  sequence.forEach(({ freq, time, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now + time);

    gain.gain.setValueAtTime(0.0001, now + time);
    gain.gain.linearRampToValueAtTime(0.16, now + time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + time + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + time);
    osc.stop(now + time + dur + 0.05);
  });
}

/**
 * Play authentic Morse Code beeps: dots (.) and dashes (-)
 * Dot duration = 80ms, Dash = 240ms, Intra-symbol pause = 80ms, Letter pause = 240ms, Word pause = 500ms
 * Returns a cancel function
 */
export function playMorseSequence(
  morsePattern: string,
  onStep?: (symbolIndex: number) => void,
  onComplete?: () => void
): () => void {
  const ctx = getAudioContext();
  if (!ctx) return () => {};

  let isCancelled = false;
  const timers: number[] = [];

  const dotTime = 0.085; // 85ms
  const dashTime = 0.25; // 250ms
  const symbolGap = 0.085;
  const letterGap = 0.24;
  const wordGap = 0.5;
  const freq = 750; // 750 Hz vintage CW tone

  let currentTime = ctx.currentTime + 0.05;

  const symbols = morsePattern.split("");
  symbols.forEach((symbol, index) => {
    if (isCancelled) return;

    if (symbol === ".") {
      const startT = currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0.0001, startT);
      gain.gain.linearRampToValueAtTime(0.18, startT + 0.008);
      gain.gain.linearRampToValueAtTime(0.18, startT + dotTime - 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startT + dotTime);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startT);
      osc.stop(startT + dotTime);

      const delayMs = (startT - ctx.currentTime) * 1000;
      if (delayMs > 0 && onStep) {
        timers.push(window.setTimeout(() => { if (!isCancelled && onStep) onStep(index); }, delayMs));
      }

      currentTime += dotTime + symbolGap;
    } else if (symbol === "-") {
      const startT = currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.value = freq;

      gain.gain.setValueAtTime(0.0001, startT);
      gain.gain.linearRampToValueAtTime(0.18, startT + 0.008);
      gain.gain.linearRampToValueAtTime(0.18, startT + dashTime - 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startT + dashTime);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startT);
      osc.stop(startT + dashTime);

      const delayMs = (startT - ctx.currentTime) * 1000;
      if (delayMs > 0 && onStep) {
        timers.push(window.setTimeout(() => { if (!isCancelled && onStep) onStep(index); }, delayMs));
      }

      currentTime += dashTime + symbolGap;
    } else if (symbol === " ") {
      currentTime += letterGap;
    } else if (symbol === "/") {
      currentTime += wordGap;
    }
  });

  const totalDurationMs = Math.max(0, (currentTime - ctx.currentTime) * 1000);
  timers.push(
    window.setTimeout(() => {
      if (!isCancelled && onComplete) onComplete();
    }, totalDurationMs)
  );

  return () => {
    isCancelled = true;
    timers.forEach((t) => window.clearTimeout(t));
  };
}
