/**
 * Non-intrusive operational sound alerts synthesized via Web Audio API.
 * Off by default; throttled with a cooldown to prevent alert fatigue.
 */
let ctx: AudioContext | null = null;
let lastPlayed = 0;

export type SoundMode = "off" | "errors" | "all";

export function playAlertChime(kind: "error" | "event" = "event", force = false) {
  const now = Date.now();
  if (!force && now - lastPlayed < 30_000) return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    ctx ??= new AudioCtx();
    if (ctx.state === "suspended") void ctx.resume();
    lastPlayed = now;

    const t0 = ctx.currentTime;
    const notes = kind === "error" ? [440, 349.23] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t0 + idx * 0.11);

      gain.gain.setValueAtTime(0.0001, t0 + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.09, t0 + idx * 0.11 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + idx * 0.11 + 0.22);

      osc.connect(gain);
      gain.connect(ctx!.destination);
      osc.start(t0 + idx * 0.11);
      osc.stop(t0 + idx * 0.11 + 0.24);
    });
  } catch {
    // Ignore autoplay restrictions when user has not interacted yet
  }
}
