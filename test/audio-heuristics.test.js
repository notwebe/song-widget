const test = require('node:test');
const assert = require('node:assert/strict');
const {
  analyzeFrequencyBands,
  BeatTracker,
  inferGenreFromAudio,
  SyntheticBeatGenerator,
} = require('../src/renderer/audio-heuristics');

test('analyzeFrequencyBands separates silent, bass-heavy, and treble-heavy spectra', () => {
  const silent = new Uint8Array(512);
  const sRes = analyzeFrequencyBands(silent, 48000, 1024);
  assert.equal(sRes.energy, 0);
  assert.equal(sRes.bass, 0);

  // Bass-heavy bins (bins 1..4 -> ~47..187 Hz)
  const bassHeavy = new Uint8Array(512);
  for (let i = 1; i <= 4; i++) bassHeavy[i] = 240;
  const bRes = analyzeFrequencyBands(bassHeavy, 48000, 1024);
  assert.ok(bRes.bass > 0.7, `expected strong bass, got ${bRes.bass}`);
  assert.ok(bRes.highs < 0.05, `expected low highs, got ${bRes.highs}`);

  // Treble-heavy bins (bins 80..200 -> ~3750..9375 Hz)
  const trebleHeavy = new Uint8Array(512);
  for (let i = 80; i <= 200; i++) trebleHeavy[i] = 230;
  const tRes = analyzeFrequencyBands(trebleHeavy, 48000, 1024);
  assert.ok(tRes.highs > 0.5, `expected strong highs, got ${tRes.highs}`);
  assert.ok(tRes.bass < 0.05, `expected low bass, got ${tRes.bass}`);
});

test('BeatTracker fires on bass spikes and enforces cooldown', () => {
  const tracker = new BeatTracker({ cooldownMs: 200, minBeatBass: 0.15 });
  const quiet = { subBass: 0.05, bass: 0.05, mids: 0.05, highs: 0.05, energy: 0.05 };
  const kick = { subBass: 0.85, bass: 0.9, mids: 0.3, highs: 0.2, energy: 0.65 };

  // Seed baseline history
  for (let i = 0; i < 10; i++) {
    tracker.update(quiet, i * 16, 0.016);
  }

  // Sudden kick triggers beat
  const hit1 = tracker.update(kick, 500, 0.016);
  assert.equal(hit1.isBeat, true);
  assert.equal(hit1.beatPulse, 1.0);

  // Immediate follow-up within cooldown is suppressed
  const suppressed = tracker.update(kick, 560, 0.016);
  assert.equal(suppressed.isBeat, false);

  // After cooldown + quiet valley, next kick triggers again
  for (let t = 600; t <= 820; t += 20) {
    tracker.update(quiet, t, 0.02);
  }
  const hit2 = tracker.update(kick, 900, 0.016);
  assert.equal(hit2.isBeat, true);
});

test('inferGenreFromAudio maps distinct energy/frequency/BPM profiles to genres', () => {
  assert.equal(inferGenreFromAudio({ bass: 0.5, mids: 0.6, highs: 0.65, energy: 0.72, bpm: 142 }), 'rock');
  assert.equal(inferGenreFromAudio({ bass: 0.78, mids: 0.4, highs: 0.3, energy: 0.65, bpm: 128 }), 'edm');
  assert.equal(inferGenreFromAudio({ bass: 0.68, mids: 0.32, highs: 0.2, energy: 0.45, bpm: 92 }), 'hiphop');
  assert.equal(inferGenreFromAudio({ bass: 0.35, mids: 0.52, highs: 0.35, energy: 0.44, bpm: 118 }), 'pop');
  assert.equal(inferGenreFromAudio({ bass: 0.25, mids: 0.42, highs: 0.2, energy: 0.3, bpm: 96 }), 'jazz');
  assert.equal(inferGenreFromAudio({ bass: 0.1, mids: 0.2, highs: 0.12, energy: 0.15, bpm: 68 }), 'ballad');
  assert.equal(inferGenreFromAudio({ bass: 0.3, mids: 0.25, highs: 0.15, energy: 0.26, bpm: 78 }), 'lofi');
});

test('SyntheticBeatGenerator produces valid 12-bar spectra and periodic beats', () => {
  const gen = new SyntheticBeatGenerator();
  let beats = 0;
  for (let i = 0; i < 120; i++) {
    const out = gen.sample(1 / 60, 120, 0.8);
    if (out.isBeat) beats++;
    assert.equal(out.spectrum12.length, 12);
    assert.ok(out.energy >= 0 && out.energy <= 1);
  }
  assert.ok(beats >= 3 && beats <= 5, `expected ~4 beats in 2s at 120 BPM, got ${beats}`);
});
