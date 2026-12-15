const zlib = require('zlib');

// Precompute CRC32 table for valid PNG encoding
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(rgba, w, h, x, y, r, g, b, a) {
  if (x < 0 || x >= w || y < 0 || y >= h || a <= 0) return;
  const idx = (y * w + x) * 4;
  const alpha = a / 255;
  const dstA = rgba[idx + 3] / 255;
  const outA = alpha + dstA * (1 - alpha);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * alpha + rgba[idx] * dstA * (1 - alpha)) / outA);
  rgba[idx + 1] = Math.round((g * alpha + rgba[idx + 1] * dstA * (1 - alpha)) / outA);
  rgba[idx + 2] = Math.round((b * alpha + rgba[idx + 2] * dstA * (1 - alpha)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

/**
 * Generates a crisp 32x32 glowing studio-headphones PNG buffer for the tray and app icon.
 */
function createHeadphoneIconPng(size = 32) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Dark circular badge background with soft antialiased edge
      const badgeR = size * 0.47;
      if (dist <= badgeR + 0.8) {
        const edge = Math.max(0, Math.min(1, badgeR + 0.8 - dist));
        const t = y / size;
        const bgR = Math.round(24 + t * 14);
        const bgG = Math.round(22 + t * 12);
        const bgB = Math.round(44 + t * 24);
        blendPixel(rgba, size, size, x, y, bgR, bgG, bgB, Math.round(edge * 245));

        // Subtle rim glow
        if (Math.abs(dist - (badgeR - 0.8)) < 1.1) {
          const rimA = Math.round((1 - Math.abs(dist - (badgeR - 0.8)) / 1.1) * 140);
          blendPixel(rgba, size, size, x, y, 168, 120, 255, rimA);
        }
      }

      // Headband arch (top semicircle)
      const bandCy = cy + size * 0.04;
      const bandDist = Math.hypot(dx, y - bandCy);
      const bandR = size * 0.29;
      if (y <= bandCy + 1 && Math.abs(bandDist - bandR) < size * 0.065) {
        const k = 1 - Math.abs(bandDist - bandR) / (size * 0.065);
        const mix = (x / size);
        const r = Math.round(130 + mix * 80);
        const g = Math.round(215 - mix * 60);
        const b = Math.round(255);
        blendPixel(rgba, size, size, x, y, r, g, b, Math.round(k * 255));
      }

      // Left & Right chunky earcups
      const cupY = cy + size * 0.12;
      const cupOffsetX = size * 0.27;
      const cupRx = size * 0.095;
      const cupRy = size * 0.165;

      for (const side of [-1, 1]) {
        const ex = (x - (cx + side * cupOffsetX)) / cupRx;
        const ey = (y - cupY) / cupRy;
        const ed = Math.hypot(ex, ey);
        if (ed <= 1.15) {
          const alpha = Math.max(0, Math.min(1, (1.15 - ed) * 3.5));
          const isOuter = ed > 0.65;
          const r = isOuter ? 186 : 92;
          const g = isOuter ? 132 : 225;
          const b = isOuter ? 255 : 245;
          blendPixel(rgba, size, size, x, y, r, g, b, Math.round(alpha * 255));
        }
      }

      // Center music sparkle dot
      const dotDist = Math.hypot(dx, y - (cy + size * 0.14));
      if (dotDist < size * 0.085) {
        const a = Math.round((1 - dotDist / (size * 0.085)) * 210);
        blendPixel(rgba, size, size, x, y, 255, 195, 240, a);
      }
    }
  }

  return encodeRgbaToPng(size, size, rgba);
}

module.exports = {
  createHeadphoneIconPng,
};
