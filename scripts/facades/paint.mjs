/**
 * The procedural facade painter: one crisp SVG-drawn texture per building.
 *
 * Meshy retexture was the wrong brush for a 27-metre flat wall — it paints muddy
 * photo-noise, and the project's own art direction (flat, readable, stylised colour)
 * is exactly what vector drawing does best. Every facade is deterministic from its
 * brief: bright SF Victorian palette by slug hash, a real window grid from the
 * measured storeys and width, a storefront with glass, awnings and right-sized signs
 * where the census says a business trades.
 *
 * Pixel space: the cell is square (cellPx); the front face occupies the full width and
 * the top 80% (v grows downward, roof at y=0, ground at y=frontH). Sides/back/roof
 * live in the bottom 20% as flat colour slivers.
 */

import sharp from 'sharp';

const PALETTES = [
  { wall: '#c9d3b8', trim: '#f4f1e4', dark: '#7d8a6d' }, // sage
  { wall: '#efe3c4', trim: '#fbf7ea', dark: '#b39a6a' }, // cream
  { wall: '#b8c9d8', trim: '#f2f4f4', dark: '#5d7286' }, // powder blue
  { wall: '#e8d391', trim: '#f8f3e2', dark: '#a89050' }, // buttercup
  { wall: '#d9b3a5', trim: '#f6ece4', dark: '#96604e' }, // dusty rose
  { wall: '#cfd2ce', trim: '#f3f3f0', dark: '#75797a' }, // fog grey
  { wall: '#b7d3c6', trim: '#f1f6f1', dark: '#5f8a78' }, // pale aqua
  { wall: '#e4c1a0', trim: '#f8efe2', dark: '#a5714a' }, // apricot
];

const AWNINGS = ['#7d1f2d', '#1f4d3d', '#28415e', '#5e3a1f', '#3d2f52', '#274a4a'];

/** Stonemill's real storefront reads dark blue-green with a deep awning. */
const STONEMILL = { frame: '#233b3f', awning: '#1d3a44', sign: '#141f24' };

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function paintFacade(brief, cellPx) {
  const W = cellPx;
  const frontH = Math.round(cellPx * 0.8);
  const pxX = W / brief.alongM; // px per metre, horizontal
  const pxY = frontH / brief.heightM; // px per metre, vertical
  const seed = hash(brief.slug);
  const palette = PALETTES[seed % PALETTES.length];
  const businesses = brief.businesses.slice(0, 3);
  const hasShops = businesses.length > 0;

  const parts = [];
  const rect = (x, y, w, h, fill, rx = 0) =>
    parts.push(
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0.5, w).toFixed(1)}" height="${Math.max(0.5, h).toFixed(1)}" fill="${fill}"${rx ? ` rx="${String(rx)}"` : ''}/>`,
    );

  // Wall, and the sliver zones for the other faces.
  rect(0, 0, W, cellPx, palette.dark); // sides/back/roof zone base
  rect(0, 0, W, frontH, palette.wall);
  rect(0, frontH, W, cellPx * 0.08, shade(palette.wall, -18)); // back
  rect(0, cellPx * 0.88, W, cellPx * 0.08, shade(palette.wall, -12)); // sides
  rect(0, cellPx * 0.96, W, cellPx * 0.04, '#6a6a66'); // roof

  // Cornice: trim band with dentils.
  const corniceH = 0.6 * pxY;
  rect(0, 0, W, corniceH, palette.trim);
  for (let x = 2; x < W - 4; x += Math.max(4, 0.55 * pxX)) {
    rect(x, corniceH * 0.55, Math.max(2, 0.28 * pxX), corniceH * 0.45, shade(palette.trim, -25));
  }

  // Pilasters.
  const pilasterW = 0.35 * pxX;
  rect(0, 0, pilasterW, frontH, palette.trim);
  rect(W - pilasterW, 0, pilasterW, frontH, palette.trim);

  // Floors.
  const groundM = hasShops ? Math.min(4.2, brief.heightM * 0.45) : 3.2;
  const upperM = brief.heightM - groundM;
  const storeys = Math.max(0, Math.min(4, Math.round(upperM / 3.2)));
  const groundTop = frontH - groundM * pxY;

  // Upper windows: victorian sash rows.
  const cols = Math.max(2, Math.round(brief.alongM / 2.9));
  const colW = (W - 2 * pilasterW) / cols;
  for (let storey = 0; storey < storeys; storey += 1) {
    const rowTop = corniceH + (storey * (groundTop - corniceH)) / Math.max(1, storeys);
    const rowH = (groundTop - corniceH) / Math.max(1, storeys);
    const winH = Math.min(rowH * 0.62, 2.0 * pxY);
    const winW = Math.min(colW * 0.56, 1.35 * pxX);
    const sillY = rowTop + rowH * 0.78 - winH;
    for (let c = 0; c < cols; c += 1) {
      const cx = pilasterW + c * colW + (colW - winW) / 2;
      rect(
        cx - 0.1 * pxX,
        sillY - 0.12 * pxY,
        winW + 0.2 * pxX,
        winH + 0.24 * pxY,
        palette.trim,
        1,
      );
      rect(cx, sillY, winW, winH, '#3b4650');
      rect(cx, sillY, winW, winH * 0.48, '#4b5762'); // upper pane catches sky
      rect(cx, sillY + winH * 0.48, winW, Math.max(1, 0.06 * pxY * 3), palette.trim); // meeting rail
      rect(
        cx - 0.16 * pxX,
        sillY + winH + 0.12 * pxY,
        winW + 0.32 * pxX,
        Math.max(1.5, 0.14 * pxY),
        shade(palette.trim, -18),
      ); // sill
    }
    if (storey > 0) {
      rect(pilasterW, rowTop, W - 2 * pilasterW, Math.max(1, 0.1 * pxY), shade(palette.wall, -14));
    }
  }

  // Ground floor.
  if (hasShops) {
    const segW = (W - 2 * pilasterW) / businesses.length;
    for (let i = 0; i < businesses.length; i += 1) {
      const name = businesses[i];
      const isStonemill = /stonemill/i.test(name);
      const frame = isStonemill ? STONEMILL.frame : shade(palette.dark, -35);
      const awning = isStonemill ? STONEMILL.awning : AWNINGS[(seed + i * 7) % AWNINGS.length];
      const x0 = pilasterW + i * segW;

      // Storefront frame + bulkhead + glass + door + transom.
      rect(x0, groundTop, segW, frontH - groundTop, frame);
      const inset = 0.12 * pxX;
      const bulkheadH = 0.55 * pxY;
      const transomH = 0.45 * pxY;
      const glassTop = groundTop + 1.15 * pxY;
      rect(x0 + inset, glassTop - transomH, segW - 2 * inset, transomH, '#7c8894'); // transom
      const glassH = frontH - bulkheadH - glassTop;
      const doorW = Math.min(1.0 * pxX, segW * 0.3);
      const doorX = x0 + segW - inset - doorW - 0.15 * pxX;
      rect(x0 + inset, glassTop, segW - 2 * inset, glassH, '#54636f'); // glass
      // Pane divisions + a diagonal-ish light streak per pane.
      const panes = Math.max(2, Math.round(segW / pxX / 1.6));
      for (let pane = 1; pane < panes; pane += 1) {
        rect(
          x0 + inset + (pane * (segW - 2 * inset)) / panes,
          glassTop,
          Math.max(1, 0.08 * pxX),
          glassH,
          frame,
        );
      }
      rect(
        x0 + inset,
        glassTop + glassH * 0.12,
        segW - 2 * inset,
        Math.max(1, glassH * 0.07),
        '#6e7d89',
      );
      rect(x0 + inset, frontH - bulkheadH, segW - 2 * inset, bulkheadH, shade(frame, -12)); // bulkhead
      rect(doorX, glassTop, doorW, glassH + bulkheadH, shade(frame, 14)); // door
      rect(doorX + doorW * 0.12, glassTop + glassH * 0.1, doorW * 0.76, glassH * 0.55, '#46545f'); // door glass

      // Awning: canopy with scalloped hem, spanning the glass, not the whole building.
      const awnH = 0.75 * pxY;
      const awnY = glassTop - transomH - awnH;
      rect(x0 + inset * 0.5, awnY, segW - inset, awnH, awning, 2);
      const scallops = Math.max(3, Math.round(segW / pxX / 0.7));
      for (let sIdx = 0; sIdx < scallops; sIdx += 1) {
        const sw = (segW - inset) / scallops;
        parts.push(
          `<circle cx="${(x0 + inset * 0.5 + sw * (sIdx + 0.5)).toFixed(1)}" cy="${(awnY + awnH).toFixed(1)}" r="${(sw / 2).toFixed(1)}" fill="${awning}"/>`,
        );
      }

      // Sign: sized to the name, never the whole frontage. Real boards are ~4-6 m.
      const signM = Math.min(6, Math.max(2.4, name.length * 0.38 + 1));
      const signW = Math.min(segW * 0.92, signM * pxX);
      const signH = Math.max(8, 0.55 * pxY);
      const signX = x0 + (segW - signW) / 2;
      const signY = awnY - signH - 0.12 * pxY;
      const signBg = isStonemill ? STONEMILL.sign : '#241f1a';
      rect(signX, signY, signW, signH, signBg, 2);
      const fontPx = signH * 0.6;
      parts.push(
        `<text x="${(signX + signW / 2).toFixed(1)}" y="${(signY + signH * 0.72).toFixed(1)}" font-family="Helvetica, Arial" font-size="${fontPx.toFixed(1)}" font-weight="bold" letter-spacing="${(fontPx * 0.08).toFixed(1)}" fill="#efe7d6" text-anchor="middle" textLength="${Math.min(signW * 0.9, name.length * fontPx * 0.66).toFixed(1)}" lengthAdjust="spacingAndGlyphs">${esc(name.toUpperCase())}</text>`,
      );
    }
  } else {
    // Residential/hotel ground: taller windows and a stooped entrance.
    const winW = Math.min(colW * 0.56, 1.35 * pxX);
    const winH = Math.min((frontH - groundTop) * 0.6, 2.4 * pxY);
    const sillY = groundTop + (frontH - groundTop) * 0.72 - winH;
    for (let c = 0; c < cols; c += 1) {
      if (c === Math.floor(cols / 2)) {
        const doorW2 = 1.1 * pxX;
        const doorX2 = pilasterW + c * colW + (colW - doorW2) / 2;
        rect(
          doorX2 - 0.2 * pxX,
          sillY - 0.3 * pxY,
          doorW2 + 0.4 * pxX,
          frontH - sillY + 0.3 * pxY,
          palette.trim,
        );
        rect(doorX2, sillY, doorW2, frontH - sillY, shade(palette.dark, -30));
        continue;
      }
      const cx = pilasterW + c * colW + (colW - winW) / 2;
      rect(
        cx - 0.1 * pxX,
        sillY - 0.12 * pxY,
        winW + 0.2 * pxX,
        winH + 0.24 * pxY,
        palette.trim,
        1,
      );
      rect(cx, sillY, winW, winH, '#3b4650');
      rect(cx, sillY, winW, winH * 0.48, '#4b5762');
    }
    // Base band.
    rect(0, frontH - 0.4 * pxY, W, 0.4 * pxY, shade(palette.wall, -16));
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(W)}" height="${String(cellPx)}">${parts.join('')}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

/** Lightens (+) or darkens (−) a #rrggbb colour by `amount` (0..100-ish). */
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift) =>
    Math.max(0, Math.min(255, ((n >> shift) & 255) + Math.round((amount / 100) * 255)));
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, '0')}`;
}
