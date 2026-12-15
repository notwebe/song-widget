(function (root) {
  const PALETTES = {
    midnight: {
      id: 'midnight',
      name: 'Midnight Lo-Fi',
      swatch: '#5b58a8',
      hairMain: '#282548',
      hairShadow: '#191632',
      hairHighlight: '#55508f',
      skin: '#ffe3d2',
      skinShadow: '#f2bfa6',
      blush: 'rgba(255, 128, 146, 0.55)',
      hoodieMain: '#3c3966',
      hoodieShadow: '#262445',
      hoodieAccent: '#7f78c9',
      headphoneShell: '#232338',
      headphoneBand: '#31314d',
      headphoneCushion: '#161626',
      eyeIris: '#6c63ff',
      eyeDeep: '#261f5c',
    },
    sakura: {
      id: 'sakura',
      name: 'Pastel Sakura',
      swatch: '#f49ac1',
      hairMain: '#f29bc0',
      hairShadow: '#c76c95',
      hairHighlight: '#ffd2e7',
      skin: '#ffebe0',
      skinShadow: '#f5cbb8',
      blush: 'rgba(255, 118, 152, 0.58)',
      hoodieMain: '#f5edf4',
      hoodieShadow: '#dfd0e0',
      hoodieAccent: '#ff8ec6',
      headphoneShell: '#ffffff',
      headphoneBand: '#f1e4f0',
      headphoneCushion: '#e8c7dc',
      eyeIris: '#e85d9e',
      eyeDeep: '#692248',
    },
    cyber: {
      id: 'cyber',
      name: 'Cyber Neon',
      swatch: '#4be8ff',
      hairMain: '#d9e7f5',
      hairShadow: '#93adc9',
      hairHighlight: '#ffffff',
      skin: '#ffe6dc',
      skinShadow: '#edc2b4',
      blush: 'rgba(255, 118, 178, 0.5)',
      hoodieMain: '#1e2433',
      hoodieShadow: '#121621',
      hoodieAccent: '#00e6ff',
      headphoneShell: '#171c28',
      headphoneBand: '#2a3347',
      headphoneCushion: '#0f131c',
      eyeIris: '#00d9ff',
      eyeDeep: '#0c3f63',
    },
    autumn: {
      id: 'autumn',
      name: 'Cozy Autumn',
      swatch: '#c47b52',
      hairMain: '#6e4532',
      hairShadow: '#492b1e',
      hairHighlight: '#a16b50',
      skin: '#ffe2cc',
      skinShadow: '#eec09f',
      blush: 'rgba(247, 130, 118, 0.54)',
      hoodieMain: '#527362',
      hoodieShadow: '#385245',
      hoodieAccent: '#e6b88a',
      headphoneShell: '#382c26',
      headphoneBand: '#54433a',
      headphoneCushion: '#261d19',
      eyeIris: '#c97b36',
      eyeDeep: '#4f290e',
    },
  };

  function getPalette(id) {
    return PALETTES[id] || PALETTES.midnight;
  }

  function hexToRgb(hex) {
    const clean = String(hex || '#ffffff').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  }

  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      '#' +
      [clamp(r), clamp(g), clamp(b)]
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')
    );
  }

  function extractDominantColor(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof document === 'undefined') {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 24;
          canvas.height = 24;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, 24, 24);
          const pixels = ctx.getImageData(0, 0, 24, 24).data;

          let bestScore = -1;
          let bestRgb = null;

          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i];
            const g = pixels[i + 1];
            const b = pixels[i + 2];
            const a = pixels[i + 3];
            if (a < 180) continue;

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const lum = (max + min) / 510; // 0..1
            const sat = max === 0 ? 0 : (max - min) / max;

            // Favor vibrant, readable mid-bright colors for neon headphone glow
            if (lum < 0.16 || lum > 0.92) continue;
            const score = sat * 1.6 + (1 - Math.abs(lum - 0.58)) * 0.7;
            if (score > bestScore) {
              bestScore = score;
              bestRgb = { r, g, b };
            }
          }

          if (!bestRgb) {
            resolve(null);
            return;
          }
          // Slightly brighten if muted so headphone LED pops cleanly
          const boost = Math.max(1, 210 / Math.max(1, bestRgb.r, bestRgb.g, bestRgb.b));
          resolve(rgbToHex(bestRgb.r * boost, bestRgb.g * boost, bestRgb.b * boost));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  root.VibePalettes = {
    PALETTES,
    getPalette,
    hexToRgb,
    rgbToHex,
    extractDominantColor,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
