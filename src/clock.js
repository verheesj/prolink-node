// Minimal musical clock that smooths BPM updates and schedules beat ticks.

export class MusicalClock {
  constructor(options = {}) {
    this.smoothingMs = options.smoothingMs || 1500;
    this.quantization = options.quantization || 'beat'; // 'beat' | 'bar'
    this.timeSource = options.timeSource || (() => performance.now());

    this.currentBpm = null;
    this.lastBpmAt = null; // ms
    this.phase = 0; // 0..1 within beat
    this.lastPhaseAt = null; // ms

    this.timer = null;
    this.listener = null; // (tick) => void
  }

  setListener(listener) {
    this.listener = listener;
  }

  updateTempo(bpm) {
    const now = this.timeSource();
    if (this.currentBpm == null) {
      this.currentBpm = bpm;
      this.lastBpmAt = now;
      return;
    }
    const alpha = Math.max(0.05, Math.min(1, (now - this.lastBpmAt) / this.smoothingMs));
    this.currentBpm = this.currentBpm + alpha * (bpm - this.currentBpm);
    this.lastBpmAt = now;
  }

  updatePhase(phaseFraction) {
    // phaseFraction in [0,1), representing position within beat
    this.phase = Math.max(0, Math.min(0.9999, phaseFraction));
    this.lastPhaseAt = this.timeSource();
  }

  start() {
    if (this.timer) return;
    const tick = () => {
      if (!this.listener || !this.currentBpm) return;
      const now = this.timeSource();
      const beatMs = 60000 / this.currentBpm;
      // Estimate current phase by elapsed since lastPhaseAt
      let estPhase = this.phase;
      if (this.lastPhaseAt != null) {
        const elapsed = now - this.lastPhaseAt;
        estPhase = (this.phase + (elapsed / beatMs)) % 1;
      }
      const quantUnit = this.quantization === 'bar' ? 4 : 1; // assume 4/4
      const unitPhase = estPhase * quantUnit;
      const nextUnit = Math.ceil(unitPhase + 1e-6);
      const deltaUnits = nextUnit - unitPhase;
      const etaMs = (deltaUnits / quantUnit) * beatMs;

      // Emit current tick info
      this.listener({
        bpm: this.currentBpm,
        beatMs,
        phase: estPhase,
        nextInMs: etaMs,
        quantization: this.quantization
      });

      // Schedule next
      this.timer = setTimeout(tick, Math.max(20, Math.min(500, etaMs)));
    };
    this.timer = setTimeout(tick, 0);
  }

  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}


