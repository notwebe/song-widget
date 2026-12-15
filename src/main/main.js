const path = require('path');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  screen,
  session,
  desktopCapturer,
  globalShortcut,
  nativeImage,
} = require('electron');

const { SmtcService } = require('./smtc-service');
const { GenreDetector } = require('./genre-detector');
const { SettingsStore } = require('./settings-store');
const { createHeadphoneIconPng } = require('./tray-icon');

const SIZE_PRESETS = {
  S: { width: 252, height: 288 },
  M: { width: 304, height: 344 },
  L: { width: 372, height: 416 },
};

const GENRE_LABELS = [
  ['auto', 'Auto (Smart Detect)'],
  ['lofi', 'Lo-Fi / Chill'],
  ['pop', 'Pop / J-Pop / K-Pop'],
  ['hiphop', 'Hip-Hop / R&B / Phonk'],
  ['rock', 'Rock / Metal'],
  ['edm', 'EDM / Electronic'],
  ['jazz', 'Jazz / Acoustic'],
  ['ballad', 'Ballad / Classical'],
];

const PALETTE_LABELS = [
  ['midnight', 'Midnight Lo-Fi'],
  ['sakura', 'Pastel Sakura'],
  ['cyber', 'Cyber Neon'],
  ['autumn', 'Cozy Autumn'],
];

const isSmokeTest = process.env.VIBEBUDDY_SMOKE_TEST === '1';

let mainWindow = null;
let tray = null;
let trayImage = null;
let smtcService = null;
let genreDetector = null;
let settingsStore = null;

let currentMedia = {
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

let currentGenre = {
  genre: 'lofi',
  confidence: 'unknown',
  source: 'fallback',
  rawGenre: '',
};

let lastTrackLookupKey = '';
let lookupSeq = 0;

if (!isSmokeTest) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  }
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

function getWindowSize(sizeKey) {
  return SIZE_PRESETS[sizeKey] || SIZE_PRESETS.M;
}

function getDefaultPosition(width, height) {
  const primary = screen.getPrimaryDisplay();
  const wa = primary.workArea;
  return {
    x: Math.round(wa.x + wa.width - width - 24),
    y: Math.round(wa.y + wa.height - height - 24),
  };
}

function isPointVisibleOnAnyDisplay(x, y, width, height) {
  const displays = screen.getAllDisplays();
  const cx = x + width / 2;
  const cy = y + height / 2;
  return displays.some((d) => {
    const wa = d.workArea;
    return cx >= wa.x && cx <= wa.x + wa.width && cy >= wa.y && cy <= wa.y + wa.height;
  });
}

function getSafeInitialBounds() {
  const settings = settingsStore.getAll();
  const { width, height } = getWindowSize(settings.size);
  if (
    typeof settings.x === 'number' &&
    typeof settings.y === 'number' &&
    isPointVisibleOnAnyDisplay(settings.x, settings.y, width, height)
  ) {
    return { x: settings.x, y: settings.y, width, height };
  }
  const pos = getDefaultPosition(width, height);
  return { x: pos.x, y: pos.y, width, height };
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents) {
    mainWindow.webContents.send(channel, payload);
  }
}

function applyWindowSettings(prevSettings, nextSettings) {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (!prevSettings || prevSettings.alwaysOnTop !== nextSettings.alwaysOnTop) {
    mainWindow.setAlwaysOnTop(nextSettings.alwaysOnTop, 'floating');
  }

  if (!prevSettings || prevSettings.clickThrough !== nextSettings.clickThrough) {
    if (nextSettings.clickThrough) {
      mainWindow.setIgnoreMouseEvents(true);
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  }

  if (prevSettings && prevSettings.size !== nextSettings.size) {
    const oldBounds = mainWindow.getBounds();
    const { width, height } = getWindowSize(nextSettings.size);
    // Anchor bottom-center when resizing so widget doesn't jump awkwardly
    const newX = Math.round(oldBounds.x + (oldBounds.width - width) / 2);
    const newY = Math.round(oldBounds.y + (oldBounds.height - height));
    mainWindow.setResizable(true);
    mainWindow.setBounds({ x: newX, y: newY, width, height });
    mainWindow.setResizable(false);
    settingsStore.update({ x: newX, y: newY });
  }

  if (!prevSettings || prevSettings.launchAtStartup !== nextSettings.launchAtStartup) {
    try {
      app.setLoginItemSettings({ openAtLogin: nextSettings.launchAtStartup });
    } catch {
      // Ignore in unsupported dev environments
    }
  }

  if (tray) {
    const modeLabel = nextSettings.clickThrough ? ' [Ghost Mode - Ctrl+Shift+G]' : '';
    const trackLabel = currentMedia.title ? ` — ${currentMedia.title}` : '';
    tray.setToolTip(`VibeBuddy${trackLabel}${modeLabel}`.slice(0, 120));
  }
}

async function resolveGenreForCurrentTrack(force = false) {
  const settings = settingsStore.getAll();

  if (settings.demoMode) {
    currentGenre = {
      genre: settings.demoGenre || 'lofi',
      confidence: 'high',
      source: 'override',
      rawGenre: 'Demo Mode',
    };
    sendToRenderer('genre:update', currentGenre);
    refreshTrayMenu();
    return;
  }

  if (settings.genreOverride && settings.genreOverride !== 'auto') {
    currentGenre = {
      genre: settings.genreOverride,
      confidence: 'high',
      source: 'override',
      rawGenre: settings.genreOverride,
    };
    sendToRenderer('genre:update', currentGenre);
    refreshTrayMenu();
    return;
  }

  const trackKey = `${currentMedia.title}|${currentMedia.artist}|${currentMedia.album}|${(currentMedia.nativeGenres || []).join(',')}`;
  if (!force && trackKey === lastTrackLookupKey) return;
  lastTrackLookupKey = trackKey;

  const seq = ++lookupSeq;
  const result = await genreDetector.detect(currentMedia, {
    override: settings.genreOverride,
    offlineOnly: isSmokeTest,
  });
  if (seq !== lookupSeq) return; // stale lookup

  currentGenre = result;
  sendToRenderer('genre:update', currentGenre);
  refreshTrayMenu();
}

function updateAndBroadcastSettings(patch) {
  const prev = settingsStore.getAll();
  const next = settingsStore.update(patch);
  applyWindowSettings(prev, next);
  sendToRenderer('settings:update', next);
  refreshTrayMenu();

  if (
    prev.genreOverride !== next.genreOverride ||
    prev.demoMode !== next.demoMode ||
    prev.demoGenre !== next.demoGenre
  ) {
    resolveGenreForCurrentTrack(true);
  }
  return next;
}

function buildAppMenu() {
  const settings = settingsStore.getAll();
  const headerText = settings.demoMode
    ? `Demo Mode (${settings.demoGenre.toUpperCase()})`
    : currentMedia.title
      ? `${currentMedia.isPlaying ? '▶' : '⏸'} ${currentMedia.title.slice(0, 32)}`
      : 'No Active Music Session';

  return Menu.buildFromTemplate([
    { label: headerText, enabled: false },
    { type: 'separator' },
    {
      label: currentMedia.isPlaying ? 'Pause' : 'Play / Pause',
      click: () => smtcService && smtcService.togglePlayPause(),
    },
    {
      label: 'Next Track',
      click: () => smtcService && smtcService.next(),
    },
    {
      label: 'Previous Track',
      click: () => smtcService && smtcService.previous(),
    },
    { type: 'separator' },
    {
      label: 'Genre Vibe',
      submenu: GENRE_LABELS.map(([id, label]) => ({
        label,
        type: 'radio',
        checked: settings.demoMode ? settings.demoGenre === id : settings.genreOverride === id,
        click: () => {
          if (settings.demoMode && id !== 'auto') {
            updateAndBroadcastSettings({ demoGenre: id });
          } else {
            updateAndBroadcastSettings({ genreOverride: id, demoMode: false });
          }
        },
      })),
    },
    {
      label: 'Character Palette',
      submenu: [
        ...PALETTE_LABELS.map(([id, label]) => ({
          label,
          type: 'radio',
          checked: settings.palette === id,
          click: () => updateAndBroadcastSettings({ palette: id }),
        })),
        { type: 'separator' },
        {
          label: 'Auto Album-Art Glow',
          type: 'checkbox',
          checked: settings.albumGlow,
          click: (item) => updateAndBroadcastSettings({ albumGlow: item.checked }),
        },
      ],
    },
    {
      label: 'Widget Size',
      submenu: ['S', 'M', 'L'].map((sz) => ({
        label: sz === 'S' ? 'Small' : sz === 'M' ? 'Medium' : 'Large',
        type: 'radio',
        checked: settings.size === sz,
        click: () => updateAndBroadcastSettings({ size: sz }),
      })),
    },
    { type: 'separator' },
    {
      label: 'Pin Mini Player HUD',
      type: 'checkbox',
      checked: settings.hudPinned,
      click: (item) => updateAndBroadcastSettings({ hudPinned: item.checked }),
    },
    {
      label: 'Always on Top',
      type: 'checkbox',
      checked: settings.alwaysOnTop,
      click: (item) => updateAndBroadcastSettings({ alwaysOnTop: item.checked }),
    },
    {
      label: 'Click-Through (Ghost Mode)  [Ctrl+Shift+G]',
      type: 'checkbox',
      checked: settings.clickThrough,
      click: (item) => updateAndBroadcastSettings({ clickThrough: item.checked }),
    },
    {
      label: 'Live Audio Beat Sync',
      type: 'checkbox',
      checked: settings.audioSync,
      click: (item) => updateAndBroadcastSettings({ audioSync: item.checked }),
    },
    {
      label: 'Demo Mode (Preview Genres)',
      type: 'checkbox',
      checked: settings.demoMode,
      click: (item) => updateAndBroadcastSettings({ demoMode: item.checked }),
    },
    {
      label: 'Launch with Windows',
      type: 'checkbox',
      checked: settings.launchAtStartup,
      click: (item) => updateAndBroadcastSettings({ launchAtStartup: item.checked }),
    },
    { type: 'separator' },
    {
      label: 'Reset Position',
      click: () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        const { width, height } = getWindowSize(settingsStore.get('size'));
        const pos = getDefaultPosition(width, height);
        mainWindow.setBounds({ x: pos.x, y: pos.y, width, height });
        settingsStore.update({ x: pos.x, y: pos.y });
      },
    },
    {
      label: 'Quit VibeBuddy',
      click: () => app.quit(),
    },
  ]);
}

function refreshTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(buildAppMenu());
}

function setupAudioLoopbackHandler() {
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      if (sources && sources.length > 0) {
        callback({ video: sources[0], audio: 'loopback' });
      } else {
        callback({});
      }
    } catch {
      callback({});
    }
  });
}

function createWindow() {
  const bounds = getSafeInitialBounds();
  const settings = settingsStore.getAll();

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    alwaysOnTop: settings.alwaysOnTop,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    icon: trayImage,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    applyWindowSettings(null, settingsStore.getAll());
    if (!isSmokeTest) {
      mainWindow.show();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  tray = new Tray(trayImage);
  tray.setToolTip('VibeBuddy Music Companion');
  refreshTrayMenu();
  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (settingsStore.get('clickThrough')) {
      updateAndBroadcastSettings({ clickThrough: false });
    }
    mainWindow.show();
  });
}

function registerIpc() {
  ipcMain.handle('app:get-initial-state', () => ({
    settings: settingsStore.getAll(),
    media: currentMedia,
    genre: currentGenre,
  }));

  ipcMain.handle('settings:update', (_event, patch) => {
    return updateAndBroadcastSettings(patch);
  });

  ipcMain.on('media:control', (_event, action) => {
    if (!smtcService) return;
    if (action === 'toggle') smtcService.togglePlayPause();
    else if (action === 'next') smtcService.next();
    else if (action === 'prev') smtcService.previous();
    else if (action === 'refresh') smtcService.refresh();
  });

  ipcMain.handle('window:get-bounds', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return { x: 0, y: 0, width: 304, height: 344 };
    return mainWindow.getBounds();
  });

  ipcMain.on('window:move', (_event, pos) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const { width, height } = getWindowSize(settingsStore.get('size'));
    mainWindow.setBounds({
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      width,
      height,
    });
  });

  ipcMain.on('window:save-position', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const bounds = mainWindow.getBounds();
    settingsStore.update({ x: bounds.x, y: bounds.y });
  });

  ipcMain.on('window:set-ignore-mouse', (_event, ignore) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (settingsStore.get('clickThrough')) {
      mainWindow.setIgnoreMouseEvents(true);
      return;
    }
    if (ignore) {
      mainWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      mainWindow.setIgnoreMouseEvents(false);
    }
  });

  ipcMain.on('window:show-context-menu', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const menu = buildAppMenu();
    menu.popup({ window: mainWindow });
  });

  ipcMain.on('app:ready', () => {
    if (isSmokeTest) {
      console.log('SMOKE_TEST_OK');
      if (smtcService) smtcService.stop();
      app.exit(0);
    }
  });
}

app.whenReady().then(() => {
  const userData = app.getPath('userData');
  settingsStore = new SettingsStore(path.join(userData, 'settings.json'));
  genreDetector = new GenreDetector({
    cachePath: path.join(userData, 'genre-cache.json'),
  });

  trayImage = nativeImage.createFromBuffer(createHeadphoneIconPng(32));

  setupAudioLoopbackHandler();
  registerIpc();
  createWindow();
  createTray();

  try {
    globalShortcut.register('CommandOrControl+Shift+G', () => {
      const current = settingsStore.get('clickThrough');
      updateAndBroadcastSettings({ clickThrough: !current });
    });
  } catch {
    // Ignore shortcut registration conflict
  }

  smtcService = new SmtcService({ isPackaged: app.isPackaged });
  smtcService.on('state', (state) => {
    currentMedia = state;
    sendToRenderer('media:update', state);
    resolveGenreForCurrentTrack(false);
    refreshTrayMenu();
  });
  smtcService.start();

  if (isSmokeTest) {
    setTimeout(() => {
      console.error('SMOKE_TEST_TIMEOUT');
      if (smtcService) smtcService.stop();
      app.exit(1);
    }, 8000);
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (smtcService) smtcService.stop();
});

app.on('window-all-closed', () => {
  // Keep running until explicitly quit via tray/context menu
  if (isSmokeTest) app.quit();
});
