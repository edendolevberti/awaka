// Full-page screenshots of the local preview, cut into viewport-height slices for review.
// Usage: node tools/shots.mjs <outDir> [path=/] [desktop|mobile]
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
const [out, p = '/', view = 'desktop'] = process.argv.slice(2);
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((c) => fs.existsSync(c));
const V = view === 'mobile' ? { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true } : { width: 1440, height: 900, deviceScaleFactor: 1 };
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--hide-scrollbars'] });
const pg = await b.newPage(); await pg.setViewport(V);
await pg.goto('http://localhost:4330' + p, { waitUntil: 'networkidle0' });
await pg.evaluate(() => { document.documentElement.classList.add('a11y-motion'); document.querySelectorAll('.reveal').forEach((e) => e.classList.add('is-in')); document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; }); });
await pg.evaluate(() => Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
await new Promise((r) => setTimeout(r, 400));
const buf = await pg.screenshot({ fullPage: true });
await b.close();
fs.mkdirSync(out, { recursive: true });
const meta = await sharp(buf).metadata();
const sliceH = view === 'mobile' ? 1400 : 1100;
const name = (p.replace(/\//g, '_') || '_') + '-' + view;
let i = 0;
for (let y = 0; y < meta.height; y += sliceH, i++) {
  const h = Math.min(sliceH, meta.height - y);
  await sharp(buf).extract({ left: 0, top: y, width: meta.width, height: h }).jpeg({ quality: 72 }).toFile(path.join(out, `${name}-${i}.jpg`));
}
console.log(`${name}: ${meta.height}px → ${i} slices`);
