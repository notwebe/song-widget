const fs = require('fs');
const path = require('path');

const DEFAULT_SETTINGS = {
  x: null,
  y: null,
  size: 'M', // 'S' | 'M' | 'L'
  alwaysOnTop: true,
  clickThrough: false,
  hudPinned: false,
  genreOverride: 'auto', // 'auto' | 7 genre IDs
  palette: 'midnight', // 'midnight' | 'sakura' | 'cyber' | 'autumn'
  albumGlow: true,
  audioSync: true,
  demoMode: false,
  demoGenre: 'lofi',
  launchAtStartup: false,
};

const VALID_SIZES = new Set(['S', 'M', 'L']);
const VALID_PALETTES = new Set(['midnight', 'sakura', 'cyber', 'autumn']);
const VALID_GENRE_OVERRIDES = new Set(['auto', 'lofi', 'pop', 'hiphop', 'rock', 'edm', 'jazz', 'ballad']);

class SettingsStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.data = { ...DEFAULT_SETTINGS };
    this.load();
  }

  load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.data = this._sanitize({ ...DEFAULT_SETTINGS, ...parsed });
        }
      }
    } catch {
      this.data = { ...DEFAULT_SETTINGS };
    }
    return this.getAll();
  }

  _sanitize(obj) {
    const clean = { ...DEFAULT_SETTINGS };
    clean.x = typeof obj.x === 'number' && Number.isFinite(obj.x) ? Math.round(obj.x) : null;
    clean.y = typeof obj.y === 'number' && Number.isFinite(obj.y) ? Math.round(obj.y) : null;
    clean.size = VALID_SIZES.has(obj.size) ? obj.size : DEFAULT_SETTINGS.size;
    clean.alwaysOnTop = Boolean(obj.alwaysOnTop);
    clean.clickThrough = Boolean(obj.clickThrough);
    clean.hudPinned = Boolean(obj.hudPinned);
    clean.genreOverride = VALID_GENRE_OVERRIDES.has(obj.genreOverride) ? obj.genreOverride : 'auto';
    clean.palette = VALID_PALETTES.has(obj.palette) ? obj.palette : DEFAULT_SETTINGS.palette;
    clean.albumGlow = Boolean(obj.albumGlow);
    clean.audioSync = Boolean(obj.audioSync);
    clean.demoMode = Boolean(obj.demoMode);
    clean.demoGenre =
      VALID_GENRE_OVERRIDES.has(obj.demoGenre) && obj.demoGenre !== 'auto'
        ? obj.demoGenre
        : DEFAULT_SETTINGS.demoGenre;
    clean.launchAtStartup = Boolean(obj.launchAtStartup);
    return clean;
  }

  getAll() {
    return { ...this.data };
  }

  get(key) {
    return this.data[key];
  }

  update(patch) {
    if (!patch || typeof patch !== 'object') return this.getAll();
    this.data = this._sanitize({ ...this.data, ...patch });
    this.save();
    return this.getAll();
  }

  save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
    } catch {
      // Ignore write failures
    }
  }
}

module.exports = {
  SettingsStore,
  DEFAULT_SETTINGS,
};
