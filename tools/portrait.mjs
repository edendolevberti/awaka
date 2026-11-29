// Crops Dani's face from media/site/dani-original.jpeg into media/site/dani.jpg (square, graded, navy vignette).
// Usage: node tools/portrait.mjs [left top size]
import sharp from 'sharp';
const [l = 205, t = 0, s = 450] = process.argv.slice(2).map(Number);
const SRC = 'media/site/dani-original.jpeg', OUT = 'media/site/dani.jpg', SIZE = 720;
const face = await sharp(SRC).extract({ left: l, top: t, width: s, height: s })
  .resize(SIZE, SIZE, { kernel: 'lanczos3' })
  .modulate({ brightness: 1.03, saturation: 0.9 })
  .linear(1.08, -8)
  .sharpen({ sigma: 0.8, m1: 0.4, m2: 1.2 })
  .toBuffer();
// navy vignette: hides the busy background and the other person's edges
const vignette = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
  <defs><radialGradient id="v" cx="48%" cy="46%" r="60%">
    <stop offset="55%" stop-color="#06122A" stop-opacity="0"/>
    <stop offset="85%" stop-color="#06122A" stop-opacity=".55"/>
    <stop offset="100%" stop-color="#06122A" stop-opacity=".9"/></radialGradient>
  <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="70%" stop-color="#06122A" stop-opacity="0"/><stop offset="100%" stop-color="#06122A" stop-opacity=".75"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#v)"/><rect width="100%" height="100%" fill="url(#b)"/></svg>`);
await sharp(face).composite([{ input: vignette }]).jpeg({ quality: 90, mozjpeg: true }).toFile(OUT);
console.log('wrote', OUT);
