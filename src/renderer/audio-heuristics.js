(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.VibeAudioHeuristics = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function clamp01(v) {
    return Math.max(0, Math.min(1, v));
  }

  /**
   * Computes normalized frequency band energies from an AnalyserNode byte frequency array.
   */
  function analyzeFrequencyBands(freqBytes, sampleRate = 48000, fftSize = 1024) {
    if (!freqBytes || freqBytes.length === 0) {
      return { subBass: 0, bass: 0, mids: 0, highs: 0, energy: 0, spectralCentroid: 0 };
    }

    const binHz = sampleRate / fftSize;
    const len = freqBytes.length;

    let subSum = 0, subCnt = 0;
    let bassSum = 0, bassCnt = 0;
    let midSum = 0, midCnt = 0;
    let highSum = 0, highCnt = 0;
    let weightedHz = 0;
    let totalMag = 0;

    for (let i = 1; i < len; i++) {
      const hz = i * binHz;
      const mag = freqBytes[i] / 255;
      weightedHz += hz * mag;
      totalMag += mag;

      if (hz >= 20 && hz < 80) {
        subSum += mag;
        subCnt++;
      } else if (hz >= 80 && hz < 220) {
        bassSum += mag;
        bassCnt++;
      } else if (hz >= 220 && hz < 2400) {
        midSum += mag;
        midCnt++;
      } else if (hz >= 2400 && hz <= 12000) {
        highSum += mag;
        highCnt++;
      }
    }

    const subBass = subCnt > 0 ? clamp01(subSum / subCnt) : 0;
    const bass = bassCnt > 0 ? clamp01((bassSum / bassCnt) * 0.7 + subBass * 0.45) : subBass;
    const mids = midCnt > 0 ? clamp01(midSum / midCnt) : 0;
    const highs = highCnt > 0 ? clamp01(highSum / highCnt) : 0;
    const energy = clamp01(bass * 0.45 + mids * 0.35 + highs * 0.2);
    const spectralCentroid = totalMag > 0.0001 ? clamp01(weightedHz / totalMag / 8000) : 0;

    return { subBass, bass, mids, highs, energy, spectralCentroid };
  }

  /**
   * Rolling energy onset/beat tracker with adaptive threshold and refractory cooldown.
   */
  class BeatTracker {
    constructor(options = {}) {
      this.historySize = options.historySize || 43;
      this.cooldownMs = options.cooldownMs || 180;
      this.thresholdRatio = options.thresholdRatio || 1.32;
      this.minBeatBass = options.minBeatBass || 0.14;

      this.bassHistory = [];
      this.beatTimestamps = [];
      this.lastBeatTime = -10000;
      this.beatPulse = 0;
      this.smoothEnergy = 0;
      this.smoothBass = 0;
      this.estimatedBpm = 105;
    }

    update(bands, nowMs, dtSec = 1 / 60) {
      const bassSignal = bands.bass * 0.72 + bands.subBass * 0.28;
      this.smoothEnergy += (bands.energy - this.smoothEnergy) * Math.min(1, dtSec * 12);
      this.smoothBass += (bassSignal - this.smoothBass) * Math.min(1, dtSec * 16);

      const avg =
        this.bassHistory.length > 0
          ? this.bassHistory.reduce((a, b) => a + b, 0) / this.bassHistory.length
          : bassSignal;

      let isBeat = false;
      const sinceLast = nowMs - this.lastBeatTime;
      const adaptiveThreshold = Math.max(this.minBeatBass, avg * this.thresholdRatio + 0.03);

      if (this.bassHistory.length >= 4 && bassSignal > adaptiveThreshold && sinceLast >= this.cooldownMs) {
        isBeat = true;
        this.lastBeatTime = nowMs;
        this.beatPulse = 1.0;

        this.beatTimestamps.push(nowMs);
        while (this.beatTimestamps.length > 10) {
          this.beatTimestamps.shift();
        }
        this._recomputeBpm();
      } else {
        this.beatPulse = Math.max(0, this.beatPulse - dtSec * 4.8);
      }

      this.bassHistory.push(bassSignal);
      while (this.bassHistory.length > this.historySize) {
        this.bassHistory.shift();
      }

      return {
        isBeat,
        beatPulse: this.beatPulse,
        estimatedBpm: this.estimatedBpm,
        smoothEnergy: this.smoothEnergy,
        smoothBass: this.smoothBass,
      };
    }

    _recomputeBpm() {
      if (this.beatTimestamps.length < 3) return;
      const intervals = [];
      for (let i = 1; i < this.beatTimestamps.length; i++) {
        const diff = this.beatTimestamps[i] - this.beatTimestamps[i - 1];
        if (diff >= 260 && diff <= 1250) {
          intervals.push(diff);
        }
      }
      if (intervals.length < 2) return;
      intervals.sort((a, b) => a - b);
      const median = intervals[Math.floor(intervals.length / 2)];
      const bpm = Math.round(60000 / median);
      if (bpm >= 55 && bpm <= 190) {
        this.estimatedBpm = Math.round(this.estimatedBpm * 0.65 + bpm * 0.35);
      }
    }

    reset() {
      this.bassHistory = [];
      this.beatTimestamps = [];
      this.beatPulse = 0;
      this.smoothEnergy = 0;
      this.smoothBass = 0;
    }
  }

  /**
   * Infers a genre vibe purely from live audio features when metadata is unavailable.
   */
  function inferGenreFromAudio({ bass = 0, mids = 0, highs = 0, energy = 0, bpm = 100 }) {
    // High-energy, fast & treble-rich -> Rock / Metal
    if (energy >= 0.55 && highs >= 0.44 && bpm >= 122) {
      return 'rock';
    }
    // High-energy, deep punchy bass & dance tempo -> EDM
    if (energy >= 0.5 && bass >= 0.54 && bpm >= 114) {
      return 'edm';
    }
    // Strong bass with groovy mid-slow tempo -> Hip-Hop / Phonk
    if (bass >= 0.46 && bpm >= 72 && bpm < 114) {
      return 'hiphop';
    }
    // Bright, balanced upbeat mid-high tempo -> Pop
    if (energy >= 0.34 && mids >= 0.32 && bpm >= 102) {
      return 'pop';
    }
    // Warm mid-focused groove -> Jazz / Acoustic
    if (mids >= 0.28 && highs < 0.34 && bass < 0.45 && bpm >= 82 && bpm < 112) {
      return 'jazz';
    }
    // Very soft, slow, minimal bass -> Ballad / Classical
    if (energy < 0.24 && bass < 0.22 && bpm < 84) {
      return 'ballad';
    }
    // Default cozy fallback
    return 'lofi';
  }

  /**
   * Smoothly generates realistic BPM-locked synthetic audio metrics for Demo Mode or fallback.
   */
  class SyntheticBeatGenerator {
    constructor() {
      this.phase = 0;
      this.lastBeatIndex = -1;
      this.beatPulse = 0;
    }

    sample(dtSec, bpm = 100, intensity = 0.72) {
      const beatsPerSec = Math.max(45, Math.min(185, bpm)) / 60;
      this.phase += dtSec * beatsPerSec;
      const beatIndex = Math.floor(this.phase);
      const frac = this.phase - beatIndex;
      const isBeat = beatIndex !== this.lastBeatIndex;
      if (isBeat) {
        this.lastBeatIndex = beatIndex;
        this.beatPulse = 1.0;
      } else {
        this.beatPulse = Math.max(0, Math.exp(-frac * 5.2));
      }

      const offbeat = Math.exp(-((frac - 0.5 + 1) % 1) * 7.5);
      const wave = 0.5 + 0.5 * Math.sin(this.phase * Math.PI * 0.5);

      const bass = clamp01((0.24 + this.beatPulse * 0.68) * intensity);
      const mids = clamp01((0.22 + offbeat * 0.44 + wave * 0.18) * intensity);
      const highs = clamp01((0.14 + offbeat * 0.35 + (Math.sin(this.phase * 6.28) * 0.5 + 0.5) * 0.22) * intensity);
      const energy = clamp01(bass * 0.46 + mids * 0.34 + highs * 0.2);

      const spectrum12 = new Array(12);
      for (let i = 0; i < 12; i++) {
        const t = i / 11;
        const bandVal = t < 0.3 ? bass : t < 0.72 ? mids : highs;
        const ripple = 0.65 + 0.35 * Math.sin(this.phase * (3.1 + i * 0.7) + i * 1.4);
        spectrum12[i] = clamp01(bandVal * ripple * (0.85 + this.beatPulse * 0.35));
      }

      return {
        isBeat,
        beatPulse: this.beatPulse,
        subBass: bass * 0.9,
        bass,
        mids,
        highs,
        energy,
        estimatedBpm: bpm,
        spectrum12,
      };
    }
  }

  return {
    analyzeFrequencyBands,
    BeatTracker,
    inferGenreFromAudio,
    SyntheticBeatGenerator,
  };
});
