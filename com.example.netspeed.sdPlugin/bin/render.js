'use strict';

function fmt(bytesPerSec, bits, base) {
  let v = bits ? bytesPerSec * 8 : bytesPerSec;
  const units = bits
    ? ['bit/s', 'Kbit/s', 'Mbit/s', 'Gbit/s', 'Tbit/s']
    : ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s'];
  let i = 0;
  while (Math.round(v) >= base && i < units.length - 1) { v /= base; i++; }
  const dec = i === 0 ? 0 : v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return { value: v.toFixed(dec), unit: units[i] };
}

function arrow(cx, cy, s, dir, color) {
  // dir: +1 = Pfeil hoch (Upload), -1 = Pfeil runter (Download)
  const p = [
    [0, -s], [s, 0], [s * 0.45, 0], [s * 0.45, s], [-s * 0.45, s], [-s * 0.45, 0], [-s, 0]
  ].map(([x, y]) => `${(cx + x).toFixed(1)},${(cy + dir * y).toFixed(1)}`).join(' ');
  return `<polygon points="${p}" fill="${color}"/>`;
}

const FONT = "font-family=\"Segoe UI, Arial, sans-serif\"";

function row(cy, f, color, label, showArrows, dir) {
  let s = '';
  if (showArrows) s += arrow(18, cy, 11, dir, color);
  const cx = showArrows ? 86 : 72;
  s += `<text x="${cx}" y="${cy + 4}" ${FONT} font-size="38" font-weight="700" fill="${color}" text-anchor="middle">${f.value}</text>`;
  s += `<text x="${cx}" y="${cy + 26}" ${FONT} font-size="17" fill="${color}" fill-opacity="0.8" text-anchor="middle">${f.unit}</text>`;
  return s;
}

function buildSvg(rates, st) {
  const bits = st.unit === 'bits';
  const base = Number(st.base) === 1024 ? 1024 : 1000;
  let body = '';
  if (!rates) {
    body = `<text x="72" y="82" ${FONT} font-size="22" fill="#888" text-anchor="middle">…</text>`;
  } else if (st.mode === 'both') {
    body += row(34, fmt(rates.rx, bits, base), st.dlColor, 'DL', st.arrows, -1);
    body += `<line x1="14" y1="72" x2="130" y2="72" stroke="#ffffff" stroke-opacity="0.15"/>`;
    body += row(108, fmt(rates.tx, bits, base), st.ulColor, 'UL', st.arrows, +1);
  } else {
    const isDl = st.mode === 'download';
    const f = fmt(isDl ? rates.rx : rates.tx, bits, base);
    const color = isDl ? st.dlColor : st.ulColor;
    if (st.arrows) body += arrow(72, 28, 14, isDl ? -1 : 1, color);
    else body += `<text x="72" y="36" ${FONT} font-size="20" fill="${color}" fill-opacity="0.8" text-anchor="middle">${isDl ? 'Download' : 'Upload'}</text>`;
    const size = f.value.length > 4 ? 46 : 56;
    body += `<text x="72" y="92" ${FONT} font-size="${size}" font-weight="700" fill="${color}" text-anchor="middle">${f.value}</text>`;
    body += `<text x="72" y="124" ${FONT} font-size="22" fill="${color}" fill-opacity="0.8" text-anchor="middle">${f.unit}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="${st.bgColor}"/>${body}</svg>`;
}

module.exports = { fmt, buildSvg };
