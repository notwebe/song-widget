# VibeBuddy

VibeBuddy is a transparent desktop widget for Windows. The widget shows an animated character that wears glowing headphones.

The widget connects to Spotify, YouTube Music, Apple Music, SoundCloud, VLC, and other Windows media players. You do not need an account login or an API key. The character changes its face, motion, props, light color, and particles to match the music genre and live beat.

## Features

### Media Sync

- The widget reads active playback data through Windows System Media Transport Controls (SMTC).
- The widget shows the track title, artist name, album art, and source app.
- The widget controls Play, Pause, Next, and Previous actions.

### Genre Detection and Beat Sync

- Keyword rules match genre terms in track titles, artist names, and album names.
- Online lookup queries iTunes Search, Deezer, and MusicBrainz without an API key. The widget caches each result locally.
- Live audio analysis captures Windows desktop output through WASAPI loopback. The character moves to the beat and the headphone lights pulse. When metadata is absent, the widget estimates the genre offline.

### Genre Modes and Idle State

- **Lo-Fi / Chill:** Slow sway, warm amber glow, relaxed eyes, and floating notes.
- **Pop / J-Pop / K-Pop:** Bouncy nod, starry eyes, and pastel sparkles.
- **Hip-Hop / R&B / Phonk:** Deep bass nod, sunglasses, and bass rings.
- **Rock / Metal:** Fast headbang, excited eyes, rock-hand gesture, and electric sparks.
- **EDM / Electronic:** Beat-locked bounce, neon visor with a live waveform, and halo equalizer bars.
- **Jazz / Acoustic:** Smooth sway, closed eyes, emerald and gold notes, and soft bokeh.
- **Ballad / Classical:** Gentle sway and drifting petals.
- **Paused / Idle:** Slow blinks that shift to sleepy `z` particles after playback stops.

### Desktop Behavior and Customization

- The widget uses a frameless transparent window and lets clicks pass through empty corners.
- Move the pointer over the character to show the mini HUD, or click the pin button to keep the HUD open.
- Drag the character to move the widget on screen. The widget saves the new position automatically.
- Click the character to trigger a blush reaction and heart particles.
- Choose from four color palettes (*Midnight Lo-Fi*, *Pastel Sakura*, *Cyber Neon*, and *Cozy Autumn*) and optional album-art glow.
- Configure widget size (`S`, `M`, or `L`), Always on Top, Ghost Mode (`Ctrl+Shift+G`), Demo Mode, and Windows startup.

## Quick Start

Install dependencies and start the widget:

```powershell
npm install
npm start
```

## Build a Windows Executable

Build a portable single-file `.exe` in `dist/`:

```powershell
npm run build
```

Build a Windows NSIS installer:

```powershell
npm run build:installer
```

## Run Tests

Run the unit tests:

```powershell
npm test
```

## Troubleshooting

- **Exit Ghost Mode:** Press `Ctrl+Shift+G` anywhere, or click the VibeBuddy icon in the Windows system tray.
- **Browser audio does not appear:** Enable Hardware Media Key Handling in your browser. In Chrome or Edge, open `chrome://flags/#hardware-media-key-handling`. Set the flag to Enabled.
- **Preview genres without active music:** Right-click the character or click the gear icon in the HUD. Enable **Demo Mode**. Use the genre pill or skip buttons to switch genres.
