// Prepares the brand media from the originals in ../media (not committed) into media/site/ (committed).
//   profile.jpg  → media/site/dani.jpg (square face, avatars/OG) + media/site/dani-portrait.jpg (4:5, about)
//   logo.jpg     → media/site/logo.png (transparent, blue-neon recolor + glow)
//   cert.jpg     → media/site/cert.jpg (ID number blurred)
//   labvideo.mp4 → media/site/lab.mp4 (muted, compressed) + media/site/lab-poster.jpg  (needs ffmpeg on PATH)
// Usage: node tools/media.mjs
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const SRC = path.resolve('..', 'media');
const OUT = 'media/site';
const src = (f) => path.join(SRC, f);
const NAVY = '#06122A';

const vignette = (w, h, { cy = '42%', r = '68%' } = {}) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs><radialGradient id="v" cx="50%" cy="${cy}" r="${r}">
    <stop offset="50%" stop-color="${NAVY}" stop-opacity="0"/>
    <stop offset="82%" stop-color="${NAVY}" stop-opacity=".5"/>
    <stop offset="100%" stop-color="${NAVY}" stop-opacity=".88"/></radialGradient>
  <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="72%" stop-color="${NAVY}" stop-opacity="0"/><stop offset="100%" stop-color="${NAVY}" stop-opacity=".7"/></linearGradient>
  <linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2EE6FF" stop-opacity=".10"/><stop offset="60%" stop-color="#3D7BFF" stop-opacity="0"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#t)"/><rect width="100%" height="100%" fill="url(#v)"/><rect width="100%" height="100%" fill="url(#b)"/></svg>`);

async function portrait(region, w, h, out, opts) {
  // the gray wall is tinted slightly toward navy so the photo sits in the brand palette
  const base = await sharp(src('profile.jpg')).rotate().extract(region).resize(w, h, { kernel: 'lanczos3' })
    .modulate({ brightness: 1.02, saturation: 0.95 }).linear(1.06, -6).sharpen({ sigma: 0.7, m1: 0.3, m2: 1 })
    .toBuffer();
  const tint = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#0B2A5C"/></svg>`);
  await sharp(base).composite([{ input: tint, blend: 'soft-light' }, { input: vignette(w, h, opts) }])
    .jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(OUT, out));
  console.log('wrote', out);
}

// profile.jpg is 2268×4032; face centre ≈ x1090, crown ≈ y780, beard bottom ≈ y2260
await portrait({ left: 150, top: 470, width: 1880, height: 1880 }, 720, 720, 'dani.jpg', { cy: '45%', r: '66%' });
await portrait({ left: 100, top: 330, width: 2000, height: 2500 }, 960, 1200, 'dani-portrait.jpg', { cy: '36%', r: '72%' });

// Logo → blue neon: alpha from "ink" (distance from white), fill with a cyan→blue gradient, add an outer glow
{
  const { data, info } = await sharp(src('logo.jpg')).trim({ background: '#ffffff', threshold: 30 }).extend({ top: 40, bottom: 40, left: 40, right: 40, background: '#ffffff' })
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const alpha = Buffer.alloc(W * H);
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const ink = 255 - Math.min(r, g, b);              // white → 0, saturated blue → high
    alpha[i] = Math.max(0, Math.min(255, (ink - 28) * 1.9));
  }
  const rgba = (col) => { const b = Buffer.alloc(W * H * 4); for (let i = 0; i < W * H; i++) { const c = col(i % W, (i / W) | 0); b[i * 4] = c[0]; b[i * 4 + 1] = c[1]; b[i * 4 + 2] = c[2]; b[i * 4 + 3] = alpha[i]; } return sharp(b, { raw: { width: W, height: H, channels: 4 } }); };
  const lerp = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
  const C1 = [125, 243, 255], C2 = [46, 230, 255], C3 = [61, 123, 255];
  const fill = await rgba((x, y) => { const t = (x / W + y / H) / 2; return t < 0.45 ? lerp(C1, C2, t / 0.45) : lerp(C2, C3, (t - 0.45) / 0.55); }).png().toBuffer();
  const glow = await rgba(() => [46, 184, 255]).blur(14).png().toBuffer();
  const glowWide = await rgba(() => [46, 140, 255]).blur(40).png().toBuffer();
  const out = await sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: glowWide }, { input: glow }, { input: fill }]).png().toBuffer();
  await sharp(out).resize({ width: 640 }).png({ compressionLevel: 9 }).toFile(path.join(OUT, 'logo.png'));
  // also a version without glow, for small sizes (favicon)
  await sharp(fill).resize({ width: 512 }).png({ compressionLevel: 9 }).toFile(path.join(OUT, 'logo-flat.png'));
  console.log('wrote logo.png, logo-flat.png', W, H);
}

// Certificate: blur the ID number (ת.ז) — region measured on the 1932×2755 original, with margin
{
  const box = { left: 1150, top: 740, width: 420, height: 100 };
  const tiny = await sharp(src('cert.jpg')).extract(box).resize(12, 3).toBuffer();
  const cut = await sharp(tiny).resize(box.width, box.height, { kernel: 'nearest' }).blur(10).toBuffer();
  const blurred = await sharp(src('cert.jpg')).composite([{ input: cut, left: box.left, top: box.top }]).toBuffer(); // composite runs after resize in one sharp pipeline, so split it
  await sharp(blurred)
    .resize({ width: 1400 }).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(OUT, 'cert.jpg'));
  console.log('wrote cert.jpg');
}

if (process.argv.includes('--no-video')) process.exit(0);
// Lab video: muted, 30fps, 540×960, H.264 (faststart) + poster
try {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src('labvideo.mp4'), '-an', '-vf', 'scale=540:-2,fps=30', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '27', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, 'lab.mp4')], { stdio: 'inherit' });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '4', '-i', src('labvideo.mp4'), '-frames:v', '1', '-vf', 'scale=720:-2', '-q:v', '3', path.join(OUT, 'lab-poster.jpg')], { stdio: 'inherit' });
  console.log('wrote lab.mp4, lab-poster.jpg');
} catch (e) { console.warn('⚠ ffmpeg step failed:', e.message); }
