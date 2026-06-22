/**
 * generate_icons.js
 * Run once with: node icons/generate_icons.js
 * Creates icon16.png, icon48.png, icon128.png in the icons/ folder.
 * Uses only Node.js built-ins (zlib + fs) — no npm packages needed.
 */
'use strict';

const zlib = require('zlib');
const fs   = require('fs');
const path = require('path');

// ─── CRC32 ────────────────────────────────────────────────────────────────────

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// ─── PNG builder ──────────────────────────────────────────────────────────────

function u32be(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const d = Buffer.isBuffer(data) ? data : Buffer.from(data);
  const crc = u32be(crc32(Buffer.concat([t, d])));
  return Buffer.concat([u32be(d.length), t, d, crc]);
}

/**
 * Build a minimal RGB PNG from a pixel array (Uint8Array of R,G,B triplets).
 */
function buildPNG(w, h, pixels) {
  const sig  = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = chunk('IHDR', Buffer.concat([u32be(w), u32be(h), Buffer.from([8,2,0,0,0])]));

  // Raw scanlines with filter byte 0 (None) per row
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter None
    for (let x = 0; x < w; x++) {
      const src = (y * w + x) * 3;
      const dst = y * (1 + w * 3) + 1 + x * 3;
      raw[dst]   = pixels[src];
      raw[dst+1] = pixels[src+1];
      raw[dst+2] = pixels[src+2];
    }
  }

  const idat = chunk('IDAT', zlib.deflateSync(raw));
  const iend = chunk('IEND', Buffer.alloc(0));
  return Buffer.concat([sig, ihdr, idat, iend]);
}

// ─── Icon drawing ─────────────────────────────────────────────────────────────

/**
 * Draw a simple "A" icon: indigo-to-purple gradient background + white letter.
 * We simulate font rendering with a hand-drawn pixel bitmap scaled per size.
 */
function drawIcon(size) {
  const pixels = new Uint8Array(size * size * 3);

  // Draw background with gradient (top-left = indigo, bottom-right = purple)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t   = (x + y) / (size * 2);
      const r   = Math.round(99  + (139 - 99)  * t); // 6366F1 → 8B5CF6
      const g   = Math.round(102 + (92  - 102) * t);
      const b   = Math.round(241 + (246 - 241) * t);
      const off = (y * size + x) * 3;
      pixels[off]   = r;
      pixels[off+1] = g;
      pixels[off+2] = b;
    }
  }

  // Draw a simple rounded rectangle border (2px) by lightening edge pixels
  const border = Math.max(1, Math.round(size * 0.04));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (x < border || x >= size - border || y < border || y >= size - border) {
        const off = (y * size + x) * 3;
        pixels[off]   = Math.min(255, pixels[off]   + 40);
        pixels[off+1] = Math.min(255, pixels[off+1] + 40);
        pixels[off+2] = Math.min(255, pixels[off+2] + 40);
      }
    }
  }

  // Draw a white "+" (cross) as the icon symbol
  const cx  = Math.floor(size / 2);
  const arm = Math.floor(size * 0.28);
  const thk = Math.max(1, Math.floor(size * 0.13));

  function setWhite(px, py) {
    if (px < 0 || py < 0 || px >= size || py >= size) return;
    const off = (py * size + px) * 3;
    pixels[off] = pixels[off+1] = pixels[off+2] = 255;
  }

  // Horizontal bar
  for (let x = cx - arm; x <= cx + arm; x++)
    for (let t2 = -Math.floor(thk/2); t2 <= Math.floor(thk/2); t2++)
      setWhite(x, cx + t2);

  // Vertical bar
  for (let y = cx - arm; y <= cx + arm; y++)
    for (let t2 = -Math.floor(thk/2); t2 <= Math.floor(thk/2); t2++)
      setWhite(cx + t2, y);

  return buildPNG(size, size, pixels);
}

// ─── Generate ─────────────────────────────────────────────────────────────────

const outDir = __dirname;

[16, 48, 128].forEach(size => {
  const png  = drawIcon(size);
  const file = path.join(outDir, `icon${size}.png`);
  fs.writeFileSync(file, png);
  console.log(`✓ Created ${file}`);
});

console.log('\nAll icons generated successfully!');
