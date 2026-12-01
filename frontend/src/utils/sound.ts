/** Synthesizes a subtle operational alert tone using the browser Web Audio API. */
export function playAlertTone(severity: "warning" | "critical"): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = severity === "critical" ? "sawtooth" : "sine";
    osc.frequency.setValueAtTime(severity === "critical" ? 740 : 520, ctx.currentTime);
    if (severity === "critical") {
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.11);
    }

    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    setTimeout(() => {
      void ctx.close();
    }, 350);
  } catch {
    // Ignore autoplay blocks prior to user gesture
  }
}
