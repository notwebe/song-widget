const { EventEmitter } = require('events');
const { spawn } = require('child_process');
const path = require('path');

function formatSourceApp(aumid) {
  if (!aumid) return '';
  const lower = aumid.toLowerCase();
  if (lower.includes('spotify')) return 'Spotify';
  if (lower.includes('youtube-music') || lower.includes('youtubemusic') || lower.includes('ytmdesktop')) {
    return 'YT Music';
  }
  if (lower.includes('applemusic') || lower.includes('itunes')) return 'Apple Music';
  if (lower.includes('chrome')) return 'Chrome';
  if (lower.includes('msedge') || lower.includes('edge')) return 'Edge';
  if (lower.includes('firefox') || lower.includes('308046b0af4a39cb')) return 'Firefox';
  if (lower.includes('brave')) return 'Brave';
  if (lower.includes('opera')) return 'Opera';
  if (lower.includes('vivaldi')) return 'Vivaldi';
  if (lower.includes('vlc')) return 'VLC';
  if (lower.includes('tidal')) return 'TIDAL';
  if (lower.includes('soundcloud')) return 'SoundCloud';
  if (lower.includes('foobar')) return 'Foobar2000';
  if (lower.includes('musicbee')) return 'MusicBee';
  if (lower.includes('amazonmusic')) return 'Amazon Music';
  if (lower.includes('deezer')) return 'Deezer';
  if (lower.includes('zunemusic') || lower.includes('mediaplayer')) return 'Media Player';

  // Extract readable basename
  const cleaned = aumid
    .replace(/^.*[!\\\/]/, '')
    .replace(/\.exe$/i, '')
    .replace(/_[a-z0-9]+$/i, '');
  if (!cleaned) return 'Media';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function resolveBridgeScriptPath(isPackaged) {
  if (isPackaged && process.resourcesPath) {
    return path.join(process.resourcesPath, 'smtc-bridge.ps1');
  }
  return path.join(__dirname, '..', '..', 'scripts', 'smtc-bridge.ps1');
}

class SmtcService extends EventEmitter {
  constructor(options = {}) {
    super();
    this.isPackaged = Boolean(options.isPackaged);
    this.scriptPath = options.scriptPath || resolveBridgeScriptPath(this.isPackaged);
    this.child = null;
    this.stopping = false;
    this.buffer = '';
    this.restartCount = 0;
    this.restartTimer = null;
    this.lastState = {
      hasSession: false,
      isPlaying: false,
      status: 'Closed',
      title: '',
      artist: '',
      album: '',
      nativeGenres: [],
      thumbnail: '',
      sourceApp: '',
      rawApp: '',
    };
  }

  start() {
    if (this.child || this.stopping) return;
    this.stopping = false;
    this._spawnBridge();
  }

  _spawnBridge() {
    if (this.stopping) return;
    const args = [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      this.scriptPath,
    ];

    try {
      this.child = spawn('powershell.exe', args, {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (err) {
      this.emit('error', err);
      return;
    }

    this.buffer = '';

    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => {
      this.buffer += chunk;
      let idx = this.buffer.indexOf('\n');
      while (idx !== -1) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (line) this._handleLine(line);
        idx = this.buffer.indexOf('\n');
      }
    });

    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', () => {
      // Suppress transient WinRT stderr noise
    });

    this.child.on('exit', () => {
      this.child = null;
      if (!this.stopping && this.restartCount < 3) {
        this.restartCount += 1;
        this.restartTimer = setTimeout(() => {
          this.restartTimer = null;
          this._spawnBridge();
        }, 2000);
      }
    });

    this.child.on('error', (err) => {
      this.emit('error', err);
    });
  }

  _handleLine(line) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }

    if (msg.type === 'ready') {
      this.restartCount = 0;
      this.emit('ready');
      return;
    }

    if (msg.type === 'state') {
      const nativeGenres = typeof msg.genres === 'string' && msg.genres.trim()
        ? msg.genres.split(',').map((g) => g.trim()).filter(Boolean)
        : [];
      const state = {
        hasSession: Boolean(msg.hasSession),
        isPlaying: msg.status === 'Playing',
        status: msg.status || 'Closed',
        title: msg.title || '',
        artist: msg.artist || '',
        album: msg.album || '',
        nativeGenres,
        thumbnail: msg.thumbnail || '',
        sourceApp: formatSourceApp(msg.app || ''),
        rawApp: msg.app || '',
      };
      this.lastState = state;
      this.emit('state', state);
    }
  }

  _sendCommand(cmd) {
    if (this.child && this.child.stdin && !this.child.stdin.destroyed) {
      try {
        this.child.stdin.write(`${cmd}\n`);
      } catch {
        // Ignore broken pipe
      }
    }
  }

  togglePlayPause() {
    this._sendCommand('toggle');
  }

  next() {
    this._sendCommand('next');
  }

  previous() {
    this._sendCommand('prev');
  }

  refresh() {
    this._sendCommand('refresh');
  }

  stop() {
    this.stopping = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.child) {
      try {
        this._sendCommand('quit');
        if (this.child.stdin && !this.child.stdin.destroyed) {
          this.child.stdin.end();
        }
      } catch {
        // Ignore
      }
      const proc = this.child;
      this.child = null;
      setTimeout(() => {
        try {
          if (!proc.killed) proc.kill();
        } catch {
          // Ignore
        }
      }, 350);
    }
  }
}

module.exports = {
  SmtcService,
  formatSourceApp,
  resolveBridgeScriptPath,
};
