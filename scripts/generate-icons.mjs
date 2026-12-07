import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min = 0, max = 255) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function blendPixel(buf, width, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width) return;
  const idx = (y * width + x) * 4;
  if (idx < 0 || idx + 3 >= buf.length) return;
  const alpha = Math.max(0, Math.min(1, a));
  const inv = 1 - alpha;
  buf[idx] = clamp(buf[idx] * inv + r * alpha);
  buf[idx + 1] = clamp(buf[idx + 1] * inv + g * alpha);
  buf[idx + 2] = clamp(buf[idx + 2] * inv + b * alpha);
  buf[idx + 3] = clamp(255 * Math.min(1, buf[idx + 3] / 255 + alpha));
}

// 5x7 crisp bitmap font for "1900"
const FONT = {
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
};

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const pad = maskable ? size * 0.14 : size * 0.04;
  const innerSize = size - pad * 2;
  const radius = maskable ? 0 : size * 0.22;

  // Lightning bolt polygon in normalized [0..1] inner box
  const bolt = [
    [0.54, 0.14],
    [0.36, 0.48],
    [0.50, 0.48],
    [0.43, 0.72],
    [0.66, 0.40],
    [0.52, 0.40],
  ].map(([nx, ny]) => [pad + nx * innerSize, pad + ny * innerSize]);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Rounded-rect signed distance for non-maskable icon
      let bgAlpha = 1;
      if (!maskable) {
        const half = size / 2 - size * 0.02;
        const qx = Math.abs(x + 0.5 - cx) - (half - radius);
        const qy = Math.abs(y + 0.5 - cy) - (half - radius);
        const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
        bgAlpha = Math.max(0, Math.min(1, 0.5 - dist));
      }
      if (bgAlpha <= 0) continue;

      // Deep indigo -> electric blue diagonal gradient + soft radial glow
      const gx = x / size;
      const gy = y / size;
      const distCenter = Math.hypot((x - cx) / size, (y - cy * 0.85) / size);
      const glow = Math.max(0, 1 - distCenter * 1.9);

      let r = 13 + gx * 20 + gy * 12 + glow * 34;
      let g = 21 + gx * 30 + gy * 18 + glow * 64;
      let b = 46 + gx * 58 + gy * 34 + glow * 115;

      // Subtle outer target ring (buzzer button motif)
      const ringDist = Math.abs(Math.hypot(x - cx, y - cy * 0.94) - innerSize * 0.41);
      const ringWidth = size * 0.026;
      if (ringDist < ringWidth) {
        const t = 1 - ringDist / ringWidth;
        r = r * (1 - t * 0.75) + 56 * (t * 0.75);
        g = g * (1 - t * 0.75) + 189 * (t * 0.75);
        b = b * (1 - t * 0.75) + 248 * (t * 0.75);
      }

      // Inner amber-cyan buzzer glow behind bolt
      const innerR = Math.hypot(x - cx, y - (pad + innerSize * 0.43));
      const innerGlow = Math.max(0, 1 - innerR / (innerSize * 0.28));
      r += innerGlow * 48;
      g += innerGlow * 36;
      b += innerGlow * 12;

      // Lightning bolt fill (vivid gold -> cyan-white tip)
      if (pointInPoly(x + 0.5, y + 0.5, bolt)) {
        const bt = Math.max(0, Math.min(1, (y - (pad + innerSize * 0.14)) / (innerSize * 0.58)));
        r = 255;
        g = 225 - bt * 55;
        b = 95 - bt * 65;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = clamp(r);
      rgba[idx + 1] = clamp(g);
      rgba[idx + 2] = clamp(b);
      rgba[idx + 3] = clamp(255 * bgAlpha);
    }
  }

  // Draw crisp "1900" badge at bottom
  const text = '1900';
  const pxScale = Math.max(2, Math.floor((innerSize * 0.14) / 7));
  const charW = 5 * pxScale;
  const charGap = Math.max(2, Math.floor(pxScale * 1.1));
  const totalW = text.length * charW + (text.length - 1) * charGap;
  const startX = Math.floor(cx - totalW / 2);
  const startY = Math.floor(pad + innerSize * 0.74);

  // Pill backdrop behind "1900"
  const pillPadX = Math.floor(pxScale * 2.4);
  const pillPadY = Math.floor(pxScale * 1.4);
  const pillX0 = startX - pillPadX;
  const pillY0 = startY - pillPadY;
  const pillX1 = startX + totalW + pillPadX;
  const pillY1 = startY + 7 * pxScale + pillPadY;
  const pillR = Math.floor((pillY1 - pillY0) / 2);

  for (let y = pillY0; y <= pillY1; y++) {
    for (let x = pillX0; x <= pillX1; x++) {
      const qx = Math.max(pillX0 + pillR - x, 0, x - (pillX1 - pillR));
      const qy = y - (pillY0 + pillY1) / 2;
      if (Math.hypot(qx, qy) <= pillR) {
        blendPixel(rgba, size, x, y, 15, 23, 42, 0.85);
      }
    }
  }

  for (let ci = 0; ci < text.length; ci++) {
    const glyph = FONT[text[ci]];
    const ox = startX + ci * (charW + charGap);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] !== '1') continue;
        for (let dy = 0; dy < pxScale; dy++) {
          for (let dx = 0; dx < pxScale; dx++) {
            blendPixel(rgba, size, ox + col * pxScale + dx, startY + row * pxScale + dy, 241, 245, 249, 1);
          }
        }
      }
    }
  }

  return encodePNG(size, size, rgba);
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });

const targets = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: false },
];

for (const t of targets) {
  const png = renderIcon(t.size, t.maskable);
  const full = path.join(outDir, t.name);
  fs.writeFileSync(full, png);
  console.log(`Generated ${t.name} (${t.size}x${t.size}, ${png.length} bytes)`);
}
