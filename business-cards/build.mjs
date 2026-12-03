import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';
import { Delaunay } from 'd3-delaunay';
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');

const here = path.dirname(new URL(import.meta.url).pathname);
const out = process.argv[2];
fs.mkdirSync(out, { recursive: true });
const font = (pkg, f) => 'data:font/woff2;base64,' + fs.readFileSync(`${here}/node_modules/@fontsource/${pkg}/files/${f}`).toString('base64');

// Units: 1 = 0.01 in. Card 3.5x2 in + 0.125 in bleed each side.
const W = 375, H = 225, B = 12.5;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const defs = `
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#fbe9a6"/><stop offset=".28" stop-color="#e2b955"/>
  <stop offset=".55" stop-color="#b8862b"/><stop offset=".75" stop-color="#e9c86d"/>
  <stop offset="1" stop-color="#a87422"/></linearGradient>
<linearGradient id="goldH" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#a87422"/><stop offset=".3" stop-color="#f3d98a"/>
  <stop offset=".5" stop-color="#c9973a"/><stop offset=".7" stop-color="#f3d98a"/>
  <stop offset="1" stop-color="#a87422"/></linearGradient>
<linearGradient id="goldBar" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#7a5418"/><stop offset=".35" stop-color="#e9c977"/>
  <stop offset=".55" stop-color="#c9973a"/><stop offset="1" stop-color="#6e4b14"/></linearGradient>
<linearGradient id="barFade" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="1"/>
  <stop offset="1" stop-color="#fff" stop-opacity=".55"/></linearGradient>
<mask id="barMask"><rect width="${W}" height="${H}" fill="url(#barFade)"/></mask>
<filter id="emboss" x="-5%" y="-10%" width="110%" height="130%">
  <feDropShadow dx="0" dy=".9" stdDeviation=".7" flood-color="#000" flood-opacity=".85"/></filter>
<filter id="soft" x="-5%" y="-10%" width="110%" height="130%">
  <feDropShadow dx="0" dy=".5" stdDeviation=".9" flood-color="#000" flood-opacity=".9"/></filter>
<filter id="pop" x="-5%" y="-20%" width="110%" height="140%">
  <feMorphology in="SourceAlpha" operator="dilate" radius=".45" result="d"/><feGaussianBlur in="d" stdDeviation="1.1" result="b"/>
  <feFlood flood-color="#000" flood-opacity=".95"/><feComposite in2="b" operator="in" result="h"/>
  <feMerge><feMergeNode in="h"/><feMergeNode in="h"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

const frame = (inset) => `
<rect x="${inset}" y="${inset}" width="${W - 2 * inset}" height="${H - 2 * inset}" fill="none" stroke="url(#goldH)" stroke-width="1.6"/>
<rect x="${inset + 3}" y="${inset + 3}" width="${W - 2 * inset - 6}" height="${H - 2 * inset - 6}" fill="none" stroke="url(#goldH)" stroke-width=".45" opacity=".9"/>`;

const inset = B + 10; // frame 0.1in inside trim

function front(variant) {
  // bars: thick bar + hairline, mirrored on each side, none in the centre
  const bar = (x, w, o = 1) => `<rect x="${x}" y="${inset + 3}" width="${w}" height="${H - 2 * inset - 6}" fill="url(#goldBar)" opacity="${o}" mask="url(#barMask)"/>`;
  let bars = '';
  if (variant === 'A') {
    const l = inset + 22, r = W - inset - 22;
    bars = bar(l - 4.5, 4.5) + bar(l + 3, 1.1, .8) + bar(r, 4.5) + bar(r - 4.1, 1.1, .8);
  } else {
    const q1 = W * .25, q3 = W * .75;
    bars = bar(q1 - 3, 6, .35) + bar(q3 - 3, 6, .35);
  }
  return `
<rect width="${W}" height="${H}" fill="#070707"/>
<radialGradient id="vig" cx=".5" cy=".5" r=".65"><stop offset="0" stop-color="#1b1b1b"/><stop offset="1" stop-color="#050505"/></radialGradient>
<rect width="${W}" height="${H}" fill="url(#vig)"/>
${frame(inset)}
${bars}
<g filter="url(#emboss)" font-family="Cinzel" font-weight="900" text-anchor="middle" fill="url(#gold)">
  <text x="${W / 2}" y="104" font-size="41" letter-spacing="1">SMOKE</text>
  <text x="${W / 2}" y="146" font-size="41" letter-spacing="1">NATION</text>
</g>
<rect x="${W / 2 - 32}" y="155" width="64" height=".9" fill="url(#goldH)"/>
<text x="${W / 2}" y="174" text-anchor="middle" font-family="Playfair Display" font-style="italic" font-weight="700" font-size="13" fill="url(#gold)" filter="url(#soft)">Smoke Better, Live Better</text>`;
}

function emerald() {
  // vivid emerald: small facets, deep saturated greens, bright glints
  const pts = [];
  for (let i = 0; i < 700; i++) pts.push([rnd() * (W + 40) - 20, rnd() * (H + 40) - 20]);
  const d = Delaunay.from(pts);
  const t = d.triangles; let s = '', hi = '';
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [pts[t[i]], pts[t[i + 1]], pts[t[i + 2]]];
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3;
    const wave = .5 + .5 * Math.sin(cx * .045 + cy * .06) * Math.cos(cx * .021 - cy * .033);
    const r = rnd();
    const L = r > .88 ? 36 + 30 * rnd() : 3 + 24 * Math.pow(rnd(), 1.5) * (.45 + wave);
    const hue = 124 + rnd() * 20, sat = 92 + rnd() * 8;
    const id = 'f' + i;
    // each facet gets a light-to-dark gradient so it reads as cut glass
    const ang = rnd();
    s += `<linearGradient id="${id}" x1="${ang}" y1="0" x2="${1 - ang}" y2="1"><stop offset="0" stop-color="hsl(${hue},${sat}%,${Math.min(L * 1.6 + 6, 80)}%)"/><stop offset="1" stop-color="hsl(${hue},${sat}%,${L * .6}%)"/></linearGradient>`;
    s += `<path d="M${a}L${b}L${c}Z" fill="url(#${id})" stroke="hsl(${hue},${sat}%,${L * .8}%)" stroke-width=".3" stroke-linejoin="round"/>`;
    if (rnd() < .3) hi += `<path d="M${a}L${b}" stroke="hsl(140,100%,${60 + rnd() * 25}%)" stroke-width="${.2 + rnd() * .3}" opacity="${.3 + rnd() * .5}"/>`;
  }
  let sp = '';
  for (let i = 0; i < 28; i++) {
    const x = rnd() * W, y = rnd() * H, r = 4 + rnd() * 14;
    sp += `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#spark)"/>`;
    if (rnd() < .2) { const k = r * .7; sp += `<path d="M${x - k} ${y}L${x + k} ${y}M${x} ${y - k}L${x} ${y + k}" stroke="#eafff0" stroke-width=".3" opacity=".55"/>`; }
  }
  return `
<radialGradient id="spark"><stop offset="0" stop-color="#f0fff4" stop-opacity=".95"/><stop offset=".2" stop-color="#5dff8f" stop-opacity=".45"/><stop offset="1" stop-color="#0c6" stop-opacity="0"/></radialGradient>
<radialGradient id="dark" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
${s}<g style="mix-blend-mode:screen">${hi}${sp}</g>
<rect width="${W}" height="${H}" fill="url(#dark)"/>`;
}

const icon = {
  globe: `<circle r="5" fill="none" stroke="url(#gold)" stroke-width=".9"/><ellipse rx="2.2" ry="5" fill="none" stroke="url(#gold)" stroke-width=".8"/><path d="M-5 0H5M-4.3-2.5H4.3M-4.3 2.5H4.3" stroke="url(#gold)" stroke-width=".7"/>`,
  phone: `<path transform="translate(-5,-5) scale(.4167)" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" fill="url(#gold)"/>`,
  mail: `<rect x="-5.5" y="-3.8" width="11" height="7.6" rx=".8" fill="url(#gold)"/><path d="M-5.2-3.4L0 .9 5.2-3.4" fill="none" stroke="#0b3a1c" stroke-width=".9"/>`,
};

async function back() {
  const qr = QRCode.create('https://smokenationtx.com', { errorCorrectionLevel: 'M' });
  const n = qr.modules.size; let mods = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(y, x)) mods += `M${x} ${y}h1v1h-1z`;
  const box = 52, qx = W - inset - 10 - box, qy = 113;
  const pad = 4, scale = (box - 2 * pad) / n;
  const rows = [['globe', 'smokenationtx.com'], ['phone', '(903) 646-6758'], ['mail', 'smokenation420wp@gmail.com']];
  const rowY = [125, 145, 165];
  return `
${emerald()}
${frame(inset)}
<g filter="url(#pop)" text-anchor="middle" fill="url(#gold)">
  <text x="${W / 2}" y="68" font-family="Cinzel" font-weight="900" font-size="24" letter-spacing="1.5">SMOKE NATION</text>
</g>
<text x="${W / 2}" y="88" text-anchor="middle" font-family="Playfair Display" font-style="italic" font-weight="700" font-size="14" fill="url(#gold)" filter="url(#pop)">Smoke Better, Live Better</text>
<rect x="${W / 2 - 26}" y="98" width="52" height=".8" fill="url(#goldH)"/>
${rows.map(([ic, txt], i) => `
<g transform="translate(${inset + 18},${rowY[i]}) scale(1.2)" filter="url(#pop)">${icon[ic]}</g>
<text x="${inset + 30}" y="${rowY[i] + 4.2}" font-family="Montserrat" font-weight="700" font-size="11.5" fill="url(#gold)" stroke="#f3d98a" stroke-width=".15" filter="url(#pop)">${txt}</text>`).join('')}
<rect x="${qx - 1.2}" y="${qy - 1.2}" width="${box + 2.4}" height="${box + 2.4}" rx="4.5" fill="url(#gold)" filter="url(#soft)"/>
<rect x="${qx}" y="${qy}" width="${box}" height="${box}" rx="3.6" fill="#fff"/>
<path transform="translate(${qx + pad},${qy + pad}) scale(${scale})" d="${mods}" fill="#0a0a0a" shape-rendering="crispEdges"/>`;
}

const css = `
@font-face{font-family:Cinzel;font-weight:900;src:url(${font('cinzel', 'cinzel-latin-900-normal.woff2')})}
@font-face{font-family:'Playfair Display';font-style:italic;font-weight:700;src:url(${font('playfair-display', 'playfair-display-latin-700-italic.woff2')})}
@font-face{font-family:Montserrat;font-weight:700;src:url(${font('montserrat', 'montserrat-latin-700-normal.woff2')})}
@page{size:3.75in 2.25in;margin:0}html,body{margin:0;background:#000}svg{display:block;width:3.75in;height:2.25in}`;
const page = (body) => `<!doctype html><html><head><style>${css}</style></head><body><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg></body></html>`;

const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: 360, height: 216 }, deviceScaleFactor: 2250 / 360 }); // 3.75in*96=360 css px -> 600 dpi
const cards = { 'front': front('A'), 'back': await back() };
for (const [name, body] of Object.entries(cards)) {
  await pg.setContent(page(body)); await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: `${out}/${name}-print-600dpi.png` });
  await pg.pdf({ path: `${out}/${name}-print.pdf`, width: '3.75in', height: '2.25in', printBackground: true });
}
// preview: both sides trimmed, side by side, at 2x
const prev = await browser.newPage({ viewport: { width: 1400, height: 520 }, deviceScaleFactor: 2 });
const trimmed = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${B} ${B} ${W - 2 * B} ${H - 2 * B}" style="width:630px;height:360px;border-radius:14px;box-shadow:0 10px 40px #000"><defs>${defs}</defs>${body}</svg>`;
for (const [name, f] of [['preview', front('A')]]) {
  await prev.setContent(`<!doctype html><html><head><style>${css} svg{width:630px;height:360px}</style></head><body style="background:#111;display:flex;gap:60px;justify-content:center;align-items:center;height:520px;margin:0">${trimmed(f)}${trimmed(cards.back)}</body></html>`);
  await prev.evaluate(() => document.fonts.ready);
  await prev.screenshot({ path: `${out}/${name}.png` });
}
await browser.close();
