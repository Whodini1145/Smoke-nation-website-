// Renders every card side + finish mask to PNG (600 dpi) and a print PDF per person.
// Usage: node tools/render.mjs   (run from business-cards/)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const people = JSON.parse(fs.readFileSync('people.json', 'utf8'));
const root = process.cwd();
const types = { '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/card.html`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 336, height: 216 }, deviceScaleFactor: 600 / 96 });
const page = await ctx.newPage();
const open = async (q) => {
  await page.goto(`${base}?${new URLSearchParams(q)}`);
  await page.waitForSelector('body[data-ready]');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
};

fs.mkdirSync('print', { recursive: true });
const modes = ['color', 'foil', 'uv', 'raised', 'guides'];
for (const m of modes) {
  await open({ side: 'front', mode: m });
  await page.screenshot({ path: `print/front-${m}.png` });
}
for (const person of people) {
  for (const m of modes) {
    await open({ side: 'back', mode: m, ...person });
    await page.screenshot({ path: `print/${person.slug}-back-${m}.png` });
  }
}
// One 2-page PDF per person (page 1 front, page 2 back), colour only.
const { PDFDocument } = await import('pdf-lib').catch(() => ({}));
for (const person of people) {
  const parts = [];
  for (const side of ['front', 'back']) {
    await open({ side, mode: 'color', ...person });
    parts.push(await page.pdf({ width: '3.5in', height: '2.25in', printBackground: true, pageRanges: '1' }));
  }
  if (PDFDocument) {
    const out = await PDFDocument.create();
    for (const b of parts) {
      const src = await PDFDocument.load(b);
      const [pg] = await out.copyPages(src, [0]);
      out.addPage(pg);
    }
    fs.writeFileSync(`print/${person.slug}-card.pdf`, await out.save());
  } else {
    parts.forEach((b, i) => fs.writeFileSync(`print/${person.slug}-${i ? 'back' : 'front'}.pdf`, b));
  }
}
await browser.close();
server.close();
console.log('done');
