(function () {
  const { GENRES, GENRE_ORDER, getGenreConfig } = window.VibeGenres;
  const { PALETTES, extractDominantColor } = window.VibePalettes;
  const AudioAnalyzer = window.VibeAudioAnalyzer;
  const CharacterRenderer = window.VibeCharacterRenderer;

  // DOM References
  const rootEl = document.getElementById('widget-root');
  const stageEl = document.getElementById('stage');
  const canvas = document.getElementById('character-canvas');
  const hudEl = document.getElementById('hud');
  const albumArtEl = document.getElementById('album-art');
  const albumFallbackEl = document.getElementById('album-fallback');
  const titleClipEl = document.getElementById('title-clip');
  const trackTitleEl = document.getElementById('track-title');
  const trackArtistEl = document.getElementById('track-artist');
  const sourceBadgeEl = document.getElementById('source-badge');

  const btnPin = document.getElementById('btn-pin');
  const btnSettings = document.getElementById('btn-settings');
  const btnMenu = document.getElementById('btn-menu');
  const genrePillBtn = document.getElementById('genre-pill');
  const genreIconEl = document.getElementById('genre-icon');
  const genreNameEl = document.getElementById('genre-name');
  const genreModeEl = document.getElementById('genre-mode');
  const visualizerEl = document.getElementById('mini-visualizer');

  const btnPrev = document.getElementById('btn-prev');
  const btnPlay = document.getElementById('btn-play');
  const btnNext = document.getElementById('btn-next');
  const syncStatusEl = document.getElementById('sync-status');

  const genrePopoverEl = document.getElementById('genre-popover');
  const genreChipsEl = document.getElementById('genre-chips');
  const settingsPopoverEl = document.getElementById('settings-popover');
  const paletteSwatchesEl = document.getElementById('palette-swatches');

  const optAlbumGlow = document.getElementById('opt-album-glow');
  const optAudioSync = document.getElementById('opt-audio-sync');
  const optDemoMode = document.getElementById('opt-demo-mode');
  const optAlwaysOnTop = document.getElementById('opt-always-on-top');
  const optClickThrough = document.getElementById('opt-click-through');

  // Create 12 visualizer bars
  const vizBars = [];
  for (let i = 0; i < 12; i++) {
    const bar = document.createElement('div');
    bar.className = 'viz-bar';
    visualizerEl.appendChild(bar);
    vizBars.push(bar);
  }

  // Application state
  let settings = {
    size: 'M',
    alwaysOnTop: true,
    clickThrough: false,
    hudPinned: false,
    genreOverride: 'auto',
    palette: 'midnight',
    albumGlow: true,
    audioSync: true,
    demoMode: false,
    demoGenre: 'lofi',
  };

  let media = {
    hasSession: false,
    isPlaying: false,
    status: 'Closed',
    title: '',
    artist: '',
    album: '',
    thumbnail: '',
    sourceApp: '',
  };

  let detectedGenre = {
    genre: 'lofi',
    confidence: 'unknown',
    source: 'fallback',
    rawGenre: '',
  };

  let currentAlbumColor = null;
  let lastThumbSeen = '';
  let lastActiveGenreId = 'idle';
  let openPopover = null; // null | 'genre' | 'settings'
  let isPointerOverWidget = false;
  let hudHideTimer = null;
  let lastIgnoreMouse = null;
  let notifiedReady = false;

  // Dragging & Click-to-Pet state
  let pointerDown = false;
  let isDragging = false;
  let dragStartScreenX = 0;
  let dragStartScreenY = 0;
  let dragStartWinX = 0;
  let dragStartWinY = 0;
  let pendingMovePos = null;
  let moveRafScheduled = false;

  const analyzer = new AudioAnalyzer();
  const character = new CharacterRenderer(canvas);

  function buildPopovers() {
    // Genre chips: Auto + 7 genres
    genreChipsEl.innerHTML = '';
    const autoBtn = document.createElement('button');
    autoBtn.className = 'genre-chip';
    autoBtn.dataset.genre = 'auto';
    autoBtn.innerHTML = `<span class="chip-dot" style="background:#ffffff"></span><span>✨ Auto</span>`;
    autoBtn.addEventListener('click', () => {
      window.vibeAPI.updateSettings({ genreOverride: 'auto', demoMode: false });
      closePopovers();
    });
    genreChipsEl.appendChild(autoBtn);

    for (const id of GENRE_ORDER) {
      const cfg = GENRES[id];
      const chip = document.createElement('button');
      chip.className = 'genre-chip';
      chip.dataset.genre = id;
      chip.innerHTML = `<span class="chip-dot" style="background:${cfg.primaryColor}"></span><span>${cfg.icon} ${cfg.shortLabel}</span>`;
      chip.addEventListener('click', () => {
        if (settings.demoMode) {
          window.vibeAPI.updateSettings({ demoGenre: id });
        } else {
          window.vibeAPI.updateSettings({ genreOverride: id });
        }
        closePopovers();
      });
      genreChipsEl.appendChild(chip);
    }

    // Palette swatches
    paletteSwatchesEl.innerHTML = '';
    for (const pal of Object.values(PALETTES)) {
      const btn = document.createElement('button');
      btn.className = 'swatch-btn';
      btn.dataset.palette = pal.id;
      btn.title = pal.name;
      btn.style.background = pal.swatch;
      btn.addEventListener('click', () => {
        window.vibeAPI.updateSettings({ palette: pal.id });
      });
      paletteSwatchesEl.appendChild(btn);
    }

    // Size buttons
    settingsPopoverEl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.vibeAPI.updateSettings({ size: btn.dataset.size });
      });
    });

    // Toggle switches
    optAlbumGlow.addEventListener('change', () => {
      window.vibeAPI.updateSettings({ albumGlow: optAlbumGlow.checked });
    });
    optAudioSync.addEventListener('change', () => {
      window.vibeAPI.updateSettings({ audioSync: optAudioSync.checked });
    });
    optDemoMode.addEventListener('change', () => {
      window.vibeAPI.updateSettings({ demoMode: optDemoMode.checked });
    });
    optAlwaysOnTop.addEventListener('change', () => {
      window.vibeAPI.updateSettings({ alwaysOnTop: optAlwaysOnTop.checked });
    });
    optClickThrough.addEventListener('change', () => {
      window.vibeAPI.updateSettings({ clickThrough: optClickThrough.checked });
      if (optClickThrough.checked) closePopovers();
    });
  }

  function closePopovers() {
    openPopover = null;
    genrePopoverEl.classList.add('hidden');
    settingsPopoverEl.classList.add('hidden');
    btnSettings.classList.remove('active');
    updateHudVisibility();
  }

  function togglePopover(which) {
    if (openPopover === which) {
      closePopovers();
      return;
    }
    openPopover = which;
    genrePopoverEl.classList.toggle('hidden', which !== 'genre');
    settingsPopoverEl.classList.toggle('hidden', which !== 'settings');
    btnSettings.classList.toggle('active', which === 'settings');
    updateHudVisibility();
  }

  function syncCanvasSize() {
    const rect = stageEl.getBoundingClientRect();
    const w = Math.max(180, Math.round(rect.width || window.innerWidth));
    const h = Math.max(160, Math.round(rect.height || window.innerHeight * 0.68));
    character.resize(w, h);
  }

  function updateHudVisibility() {
    const shouldShow = settings.hudPinned || isPointerOverWidget || openPopover !== null;
    hudEl.classList.toggle('pinned', settings.hudPinned);
    hudEl.classList.toggle('visible', shouldShow);
  }

  function applyThemeCss(genreCfg) {
    const primary =
      settings.albumGlow && currentAlbumColor && genreCfg.id !== 'idle'
        ? currentAlbumColor
        : genreCfg.primaryColor;
    document.documentElement.style.setProperty('--accent', primary);
    document.documentElement.style.setProperty('--accent-secondary', genreCfg.secondaryColor);
    document.documentElement.style.setProperty('--accent-soft', genreCfg.glowColor);
  }

  function updateMarquee() {
    trackTitleEl.classList.remove('marquee');
    const overflow = trackTitleEl.scrollWidth - titleClipEl.clientWidth;
    if (overflow > 6) {
      trackTitleEl.style.setProperty('--marquee-dist', `${-(overflow + 16)}px`);
      trackTitleEl.classList.add('marquee');
    }
  }

  function refreshHudDisplay(activeGenreId, audioMode) {
    const cfg = getGenreConfig(activeGenreId);
    applyThemeCss(cfg);

    // Track info (Demo Mode vs real SMTC session)
    if (settings.demoMode) {
      const demoCfg = getGenreConfig(settings.demoGenre || 'lofi');
      trackTitleEl.textContent = demoCfg.demoTrack.title;
      trackArtistEl.textContent = demoCfg.demoTrack.artist;
      sourceBadgeEl.textContent = 'Demo';
      sourceBadgeEl.classList.remove('hidden');
      albumArtEl.classList.add('hidden');
      albumFallbackEl.classList.remove('hidden');
      albumFallbackEl.textContent = demoCfg.icon;
      btnPlay.textContent = '⏸';
    } else if (media.hasSession && (media.title || media.artist)) {
      trackTitleEl.textContent = media.title || 'Unknown Track';
      trackArtistEl.textContent = media.artist || media.album || 'Unknown Artist';
      if (media.sourceApp) {
        sourceBadgeEl.textContent = media.sourceApp;
        sourceBadgeEl.classList.remove('hidden');
      } else {
        sourceBadgeEl.classList.add('hidden');
      }
      if (media.thumbnail) {
        if (albumArtEl.src !== media.thumbnail) {
          albumArtEl.src = media.thumbnail;
        }
        albumArtEl.classList.remove('hidden');
        albumFallbackEl.classList.add('hidden');
      } else {
        albumArtEl.classList.add('hidden');
        albumFallbackEl.classList.remove('hidden');
        albumFallbackEl.textContent = '♪';
      }
      btnPlay.textContent = media.isPlaying ? '⏸' : '▶';
    } else {
      trackTitleEl.textContent = 'Waiting for music…';
      trackArtistEl.textContent = 'Play Spotify, YouTube Music, or try Demo';
      sourceBadgeEl.classList.add('hidden');
      albumArtEl.classList.add('hidden');
      albumFallbackEl.classList.remove('hidden');
      albumFallbackEl.textContent = '♪';
      btnPlay.textContent = '▶';
    }

    updateMarquee();

    // Genre pill
    genreIconEl.textContent = cfg.icon;
    genreNameEl.textContent = cfg.shortLabel;
    if (settings.demoMode) {
      genreModeEl.textContent = 'Demo';
    } else if (settings.genreOverride !== 'auto') {
      genreModeEl.textContent = 'Lock';
    } else if (activeGenreId === 'idle') {
      genreModeEl.textContent = 'Idle';
    } else if (detectedGenre.confidence === 'unknown' && audioMode === 'live') {
      genreModeEl.textContent = 'Audio';
    } else {
      genreModeEl.textContent = 'Auto';
    }

    // Sync status badge
    if (audioMode === 'demo') syncStatusEl.textContent = '✨ Demo';
    else if (audioMode === 'live') syncStatusEl.textContent = '🔊 Beat Sync';
    else if (audioMode === 'synth') syncStatusEl.textContent = '🎵 Rhythm';
    else syncStatusEl.textContent = '💤 Idle';
  }

  function applySettingsToUi() {
    rootEl.className = `size-${settings.size || 'M'}`;
    btnPin.classList.toggle('active', settings.hudPinned);
    character.setPalette(settings.palette);
    character.setAlbumColor(currentAlbumColor, settings.albumGlow);
    analyzer.setEnabled(settings.audioSync);

    // Popover highlights
    const activeChipKey = settings.demoMode ? settings.demoGenre : settings.genreOverride;
    genreChipsEl.querySelectorAll('.genre-chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.genre === activeChipKey);
    });
    paletteSwatchesEl.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.palette === settings.palette);
    });
    settingsPopoverEl.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.size === settings.size);
    });

    optAlbumGlow.checked = settings.albumGlow;
    optAudioSync.checked = settings.audioSync;
    optDemoMode.checked = settings.demoMode;
    optAlwaysOnTop.checked = settings.alwaysOnTop;
    optClickThrough.checked = settings.clickThrough;

    updateHudVisibility();
    syncCanvasSize();
  }

  function computeActiveGenreId(audioInferredGenre) {
    if (settings.demoMode) {
      return settings.demoGenre || 'lofi';
    }
    if (!media.isPlaying) {
      return 'idle';
    }
    if (settings.genreOverride && settings.genreOverride !== 'auto') {
      return settings.genreOverride;
    }
    if (detectedGenre.confidence !== 'unknown' && detectedGenre.genre) {
      return detectedGenre.genre;
    }
    // Metadata unavailable -> use live audio vibe classification!
    if (audioInferredGenre && audioInferredGenre !== 'idle') {
      return audioInferredGenre;
    }
    return detectedGenre.genre || 'lofi';
  }

  async function handleThumbnailChange(thumbUrl) {
    if (thumbUrl === lastThumbSeen) return;
    lastThumbSeen = thumbUrl || '';
    if (!thumbUrl) {
      currentAlbumColor = null;
      character.setAlbumColor(null, settings.albumGlow);
      return;
    }
    currentAlbumColor = await extractDominantColor(thumbUrl);
    character.setAlbumColor(currentAlbumColor, settings.albumGlow);
  }

  // Dynamic transparent click-through hit testing
  function isPointInRect(x, y, el) {
    if (!el || el.classList.contains('hidden')) return false;
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  function updateMousePassThrough(clientX, clientY) {
    if (settings.clickThrough) return;
    if (pointerDown || isDragging) {
      setIgnoreMouse(false);
      return;
    }

    const stageRect = stageEl.getBoundingClientRect();
    const onChar = character.isPointOnCharacter(clientX - stageRect.left, clientY - stageRect.top);
    const hudVisible = hudEl.classList.contains('visible') || hudEl.classList.contains('pinned');
    const onHud = hudVisible && isPointInRect(clientX, clientY, hudEl);
    const onGenrePop = isPointInRect(clientX, clientY, genrePopoverEl);
    const onSettingsPop = isPointInRect(clientX, clientY, settingsPopoverEl);

    const interactive = onChar || onHud || onGenrePop || onSettingsPop;
    setIgnoreMouse(!interactive);
    character.setHovered(onChar);

    if (interactive) {
      if (hudHideTimer) {
        clearTimeout(hudHideTimer);
        hudHideTimer = null;
      }
      if (!isPointerOverWidget) {
        isPointerOverWidget = true;
        updateHudVisibility();
      }
    } else if (isPointerOverWidget && !hudHideTimer) {
      hudHideTimer = setTimeout(() => {
        hudHideTimer = null;
        isPointerOverWidget = false;
        character.setHovered(false);
        updateHudVisibility();
      }, 260);
    }
  }

  function setIgnoreMouse(ignore) {
    if (lastIgnoreMouse === ignore) return;
    lastIgnoreMouse = ignore;
    window.vibeAPI.setIgnoreMouse(ignore);
  }

  // Wire UI button interactions
  btnPin.addEventListener('click', (e) => {
    e.stopPropagation();
    window.vibeAPI.updateSettings({ hudPinned: !settings.hudPinned });
  });

  btnSettings.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover('settings');
  });

  genrePillBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopover('genre');
  });

  btnMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    closePopovers();
    window.vibeAPI.showContextMenu();
  });

  btnPrev.addEventListener('click', (e) => {
    e.stopPropagation();
    if (settings.demoMode) {
      const idx = GENRE_ORDER.indexOf(settings.demoGenre);
      const prev = GENRE_ORDER[(idx - 1 + GENRE_ORDER.length) % GENRE_ORDER.length];
      window.vibeAPI.updateSettings({ demoGenre: prev });
    } else {
      window.vibeAPI.mediaControl('prev');
    }
  });

  btnPlay.addEventListener('click', (e) => {
    e.stopPropagation();
    if (settings.demoMode) {
      window.vibeAPI.updateSettings({ demoMode: false });
    } else {
      window.vibeAPI.mediaControl('toggle');
    }
  });

  btnNext.addEventListener('click', (e) => {
    e.stopPropagation();
    if (settings.demoMode) {
      const idx = GENRE_ORDER.indexOf(settings.demoGenre);
      const next = GENRE_ORDER[(idx + 1) % GENRE_ORDER.length];
      window.vibeAPI.updateSettings({ demoGenre: next });
    } else {
      window.vibeAPI.mediaControl('next');
    }
  });

  // Custom DPI-safe drag + click-to-pet on character canvas
  stageEl.addEventListener('pointerdown', async (e) => {
    if (e.button !== 0 || settings.clickThrough) return;
    const rect = stageEl.getBoundingClientRect();
    if (!character.isPointOnCharacter(e.clientX - rect.left, e.clientY - rect.top)) {
      closePopovers();
      return;
    }
    if (openPopover) closePopovers();

    pointerDown = true;
    isDragging = false;
    dragStartScreenX = e.screenX;
    dragStartScreenY = e.screenY;

    try {
      const bounds = await window.vibeAPI.getWindowBounds();
      dragStartWinX = bounds.x;
      dragStartWinY = bounds.y;
    } catch {
      dragStartWinX = window.screenX;
      dragStartWinY = window.screenY;
    }
    stageEl.setPointerCapture(e.pointerId);
  });

  stageEl.addEventListener('pointermove', (e) => {
    if (!pointerDown) return;
    const dx = e.screenX - dragStartScreenX;
    const dy = e.screenY - dragStartScreenY;
    if (!isDragging && Math.hypot(dx, dy) >= 6) {
      isDragging = true;
      stageEl.classList.add('dragging');
    }
    if (isDragging) {
      pendingMovePos = { x: dragStartWinX + dx, y: dragStartWinY + dy };
      if (!moveRafScheduled) {
        moveRafScheduled = true;
        requestAnimationFrame(() => {
          moveRafScheduled = false;
          if (pendingMovePos) {
            window.vibeAPI.moveWindow(pendingMovePos.x, pendingMovePos.y);
            pendingMovePos = null;
          }
        });
      }
    }
  });

  stageEl.addEventListener('pointerup', (e) => {
    if (!pointerDown) return;
    pointerDown = false;
    stageEl.classList.remove('dragging');
    try {
      stageEl.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (isDragging) {
      isDragging = false;
      window.vibeAPI.saveWindowPosition();
    } else {
      // Short click (<6px move) -> Cute click-to-pet reaction!
      character.triggerPet(e.clientX, e.clientY);
    }
  });

  stageEl.addEventListener('pointercancel', () => {
    pointerDown = false;
    isDragging = false;
    stageEl.classList.remove('dragging');
  });

  window.addEventListener('mousemove', (e) => {
    updateMousePassThrough(e.clientX, e.clientY);
  });

  window.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    closePopovers();
    window.vibeAPI.showContextMenu();
  });

  window.addEventListener('resize', () => {
    syncCanvasSize();
  });

  // Main 60fps animation loop
  let lastFrameTime = performance.now();
  let lastAudioMode = '';

  function tick(now) {
    const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    const previewGenre = settings.demoMode
      ? settings.demoGenre
      : settings.genreOverride !== 'auto'
        ? settings.genreOverride
        : detectedGenre.genre || 'lofi';

    const audio = analyzer.sample(
      dtSec,
      getGenreConfig(previewGenre),
      media.isPlaying,
      settings.demoMode
    );

    const activeGenreId = computeActiveGenreId(audio.inferredGenre);
    character.setGenre(activeGenreId);
    character.update(dtSec, audio);
    character.render(audio);

    // Update 12-bar live visualizer in HUD
    if (audio.spectrum12) {
      for (let i = 0; i < vizBars.length; i++) {
        const val = audio.spectrum12[i] || 0;
        const px = Math.max(3, Math.round(3 + val * 13));
        vizBars[i].style.height = `${px}px`;
      }
    }

    if (activeGenreId !== lastActiveGenreId || audio.mode !== lastAudioMode) {
      lastActiveGenreId = activeGenreId;
      lastAudioMode = audio.mode;
      refreshHudDisplay(activeGenreId, audio.mode);
    }

    if (!notifiedReady) {
      notifiedReady = true;
      window.vibeAPI.notifyReady();
    }

    requestAnimationFrame(tick);
  }

  // Bootstrap IPC & start
  async function init() {
    buildPopovers();
    syncCanvasSize();

    const initial = await window.vibeAPI.getInitialState();
    if (initial) {
      settings = { ...settings, ...initial.settings };
      media = { ...media, ...initial.media };
      detectedGenre = { ...detectedGenre, ...initial.genre };
    }

    applySettingsToUi();
    await handleThumbnailChange(media.thumbnail);
    refreshHudDisplay(computeActiveGenreId('idle'), settings.demoMode ? 'demo' : 'idle');

    window.vibeAPI.onMediaUpdate((nextMedia) => {
      media = { ...media, ...nextMedia };
      handleThumbnailChange(media.thumbnail);
      refreshHudDisplay(computeActiveGenreId(analyzer.audioGenre), lastAudioMode);
    });

    window.vibeAPI.onGenreUpdate((nextGenre) => {
      detectedGenre = { ...detectedGenre, ...nextGenre };
      refreshHudDisplay(computeActiveGenreId(analyzer.audioGenre), lastAudioMode);
    });

    window.vibeAPI.onSettingsUpdate((nextSettings) => {
      settings = { ...settings, ...nextSettings };
      applySettingsToUi();
      refreshHudDisplay(computeActiveGenreId(analyzer.audioGenre), lastAudioMode);
    });

    if (settings.audioSync) {
      analyzer.connect();
    }

    requestAnimationFrame(tick);
  }

  init();
})();
