(function (root) {
  const {
    analyzeFrequencyBands,
    BeatTracker,
    inferGenreFromAudio,
    SyntheticBeatGenerator,
  } = root.VibeAudioHeuristics;

  class AudioAnalyzer {
    constructor() {
      this.enabled = true;
      this.connected = false;
      this.connecting = false;
      this.stream = null;
      this.audioCtx = null;
      this.analyser = null;
      this.freqData = null;

      this.beatTracker = new BeatTracker();
      this.synth = new SyntheticBeatGenerator();

      // Smoothed audio-inferred genre with hysteresis so it never flickers
      this.audioGenre = 'lofi';
      this.candidateGenre = 'lofi';
      this.candidateFrames = 0;
      this.rollingBands = { bass: 0, mids: 0, highs: 0, energy: 0 };

      this.silentFrames = 0;
      this.lastRetryTime = 0;
    }

    async connect() {
      if (this.connected || this.connecting || !this.enabled) return false;
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        return false;
      }

      this.connecting = true;
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true,
        });

        // Immediately stop video tracks so there is zero screen-capture overhead
        stream.getVideoTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignore
          }
        });

        const audioTracks = stream.getAudioTracks();
        if (!audioTracks || audioTracks.length === 0) {
          this.connecting = false;
          return false;
        }

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }

        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.72;

        // CRITICAL: Never connect source to audioCtx.destination (would cause feedback loop!)
        source.connect(analyser);

        this.stream = stream;
        this.audioCtx = audioCtx;
        this.analyser = analyser;
        this.freqData = new Uint8Array(analyser.frequencyBinCount);
        this.connected = true;

        audioTracks[0].addEventListener('ended', () => {
          this.disconnect();
        });

        this.connecting = false;
        return true;
      } catch {
        this.connecting = false;
        this.connected = false;
        return false;
      }
    }

    disconnect() {
      this.connected = false;
      this.connecting = false;
      if (this.stream) {
        this.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            // Ignore
          }
        });
        this.stream = null;
      }
      if (this.audioCtx) {
        try {
          this.audioCtx.close();
        } catch {
          // Ignore
        }
        this.audioCtx = null;
      }
      this.analyser = null;
      this.freqData = null;
      this.beatTracker.reset();
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (this.enabled) {
        this.connect();
      } else {
        this.disconnect();
      }
    }

    _extractSpectrum12(freqBytes) {
      const bars = new Array(12).fill(0);
      // Logarithmic-ish bin ranges spanning bass to upper treble
      const ranges = [
        [1, 3],
        [3, 5],
        [5, 8],
        [8, 12],
        [12, 18],
        [18, 26],
        [26, 38],
        [38, 54],
        [54, 78],
        [78, 112],
        [112, 160],
        [160, 230],
      ];
      for (let b = 0; b < 12; b++) {
        const [start, end] = ranges[b];
        let sum = 0;
        let count = 0;
        for (let i = start; i < Math.min(end, freqBytes.length); i++) {
          sum += freqBytes[i] / 255;
          count++;
        }
        bars[b] = count > 0 ? Math.min(1, (sum / count) * 1.25) : 0;
      }
      return bars;
    }

    sample(dtSec, genreConfig, isPlaying, demoMode) {
      const nowMs = performance.now();

      // Demo mode always uses curated synthetic genre beats
      if (demoMode) {
        const intensity = genreConfig.id === 'rock' || genreConfig.id === 'edm' ? 0.92 : genreConfig.id === 'ballad' ? 0.55 : 0.78;
        const synthSample = this.synth.sample(dtSec, genreConfig.defaultBpm, intensity);
        return {
          ...synthSample,
          inferredGenre: genreConfig.id,
          mode: 'demo',
          isLiveAudio: false,
        };
      }

      // Lazy reconnect if enabled & playing
      if (this.enabled && !this.connected && !this.connecting && isPlaying && nowMs - this.lastRetryTime > 5000) {
        this.lastRetryTime = nowMs;
        this.connect();
      }

      if (this.enabled && this.connected && this.analyser && this.freqData) {
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
          this.audioCtx.resume().catch(() => {});
        }
        this.analyser.getByteFrequencyData(this.freqData);
        const bands = analyzeFrequencyBands(this.freqData, this.audioCtx.sampleRate, this.analyser.fftSize);

        if (bands.energy > 0.015) {
          this.silentFrames = 0;
          const tracked = this.beatTracker.update(bands, nowMs, dtSec);
          const spectrum12 = this._extractSpectrum12(this.freqData);

          // Update slow rolling average for audio-based fallback genre classification
          const alpha = Math.min(1, dtSec * 1.2);
          this.rollingBands.bass += (bands.bass - this.rollingBands.bass) * alpha;
          this.rollingBands.mids += (bands.mids - this.rollingBands.mids) * alpha;
          this.rollingBands.highs += (bands.highs - this.rollingBands.highs) * alpha;
          this.rollingBands.energy += (bands.energy - this.rollingBands.energy) * alpha;

          const guess = inferGenreFromAudio({
            ...this.rollingBands,
            bpm: tracked.estimatedBpm,
          });
          if (guess === this.candidateGenre) {
            this.candidateFrames++;
            if (this.candidateFrames >= 45) {
              this.audioGenre = guess;
            }
          } else {
            this.candidateGenre = guess;
            this.candidateFrames = 0;
          }

          return {
            ...bands,
            ...tracked,
            spectrum12,
            inferredGenre: this.audioGenre,
            mode: 'live',
            isLiveAudio: true,
          };
        } else {
          this.silentFrames++;
        }
      }

      // If SMTC says playing (but loopback is silent/disabled), smoothly animate with synthetic BPM
      if (isPlaying) {
        const synthSample = this.synth.sample(dtSec, genreConfig.defaultBpm, 0.72);
        return {
          ...synthSample,
          inferredGenre: genreConfig.id,
          mode: 'synth',
          isLiveAudio: false,
        };
      }

      // Idle / paused decay
      return {
        isBeat: false,
        beatPulse: 0,
        subBass: 0,
        bass: 0,
        mids: 0,
        highs: 0,
        energy: 0,
        estimatedBpm: 60,
        spectrum12: new Array(12).fill(0.04),
        inferredGenre: 'idle',
        mode: 'idle',
        isLiveAudio: false,
      };
    }
  }

  root.VibeAudioAnalyzer = AudioAnalyzer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
