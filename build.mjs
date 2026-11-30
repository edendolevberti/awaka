// Dani Awaka — phone repair lab, Yavne. Static site generator (https://awaka.vercel.app)
// Content: ./data/*.json · Images: ./media · Design: ./src · Output: ./dist (Vercel runs `npm run build`).
// Usage: node build.mjs   (see README.md for how to edit the content)
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { icon, hasIcon } from './src/icons.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');
const MEDIA = path.join(ROOT, 'media');
const readJson = async (f) => {
  try { return JSON.parse(await fs.readFile(path.join(ROOT, 'data', f), 'utf8')); }
  catch (e) { throw new Error(`data/${f}: ${e.message} — check for a missing comma or quote`); }
};

const SITE = await readJson('site.json');
const SERVICES = (await readJson('services.json')).services.filter((s) => !s.hidden);
const BRANDS = (await readJson('brands.json')).brands.filter((b) => !b.hidden);
const SYMPTOMS = (await readJson('symptoms.json')).symptoms.filter((s) => !s.hidden);
const GUIDES = (await readJson('guides.json')).guides.filter((g) => !g.hidden);
const FAQ = (await readJson('faq.json')).faq;
const REVIEWS_DATA = await readJson('reviews.json');
const REVIEWS = REVIEWS_DATA.reviews.filter((r) => !r.hidden);
const B = SITE.business;
const ORIGIN = SITE.seo.origin.replace(/\/$/, '');
const warnings = [];

// ---------- Helpers ----------
const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const waLink = (text) => `https://wa.me/${B.whatsapp}?text=${encodeURIComponent(text)}`;
const ext = 'target="_blank" rel="noopener"';
const svcBySlug = Object.fromEntries(SERVICES.map((s) => [s.slug, s]));
const nis = (n) => `₪${Number(n).toLocaleString('he-IL')}`;
const priceLabel = (p) => (p == null || p === '' ? 'מחיר לפי דגם' : `החל מ־${nis(p)}`);
const lowestPrice = (slug) => {
  const all = [svcBySlug[slug]?.priceFrom, ...BRANDS.map((b) => b.prices?.[slug])].filter((v) => typeof v === 'number');
  return all.length ? Math.min(...all) : null;
};
const anyPrice = () => SERVICES.some((s) => lowestPrice(s.slug) != null);
const two = (i) => String(i + 1).padStart(2, '0');

// Logo: the brand's lion/phone/stethoscope mark, recolored to blue neon by tools/media.mjs (media/site/logo.png)
let LOGO; // set in main() before pages render
const logoSvg = (cls = '') => `<img class="logo-mark ${cls}" src="${LOGO.src}" srcset="${LOGO.srcset}" sizes="48px" alt="" width="${LOGO.w}" height="${LOGO.h}" decoding="async">`;

// ---------- Images: responsive WebP variants → /img/<name>-<hash>-<w>.webp ----------
const imgMemo = new Map();
const imgGenerated = new Set();
function mediaFile(u) {
  const f = path.join(MEDIA, u);
  if (!fss.existsSync(f)) throw new Error(`Missing image: media/${u} — add the file or fix the path in data/*.json`);
  return f;
}
async function img(u, widths) {
  const key = u + widths.join(',');
  if (imgMemo.has(key)) return imgMemo.get(key);
  const job = (async () => {
    const file = mediaFile(u);
    const meta = await sharp(file).metadata();
    const base = path.basename(file).replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '').slice(0, 40) || 'img';
    const st = fss.statSync(file);
    const hash = crypto.createHash('md5').update(u + ':' + st.size + ':' + st.mtimeMs).digest('hex').slice(0, 8);
    const ws = [...new Set(widths.map((w) => Math.min(w, meta.width)))];
    const out = [];
    for (const w of ws) {
      const name = `${base}-${hash}-${w}.webp`;
      const dest = path.join(OUT, 'img', name);
      if (!fss.existsSync(dest)) {
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await sharp(file).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toFile(dest);
      }
      imgGenerated.add(name);
      out.push({ w, url: `/img/${name}` });
    }
    const big = out[out.length - 1];
    return { src: out[Math.min(1, out.length - 1)].url, srcset: out.map((o) => `${o.url} ${o.w}w`).join(', '), w: big.w, h: Math.round(big.w * (meta.height / meta.width)) };
  })();
  imgMemo.set(key, job);
  return job;
}
async function asset(u) {
  const file = mediaFile(u);
  const buf = await fs.readFile(file);
  const ext = path.extname(file);
  const name = `${path.basename(file, ext)}.${crypto.createHash('md5').update(buf).digest('hex').slice(0, 8)}${ext}`;
  await write('assets/' + name, buf);
  return '/assets/' + name;
}
const picture = (im, { alt = '', sizes = '100vw', cls = '', eager = false } = {}) =>
  `<img class="${cls}" src="${im.src}" srcset="${im.srcset}" sizes="${sizes}" alt="${esc(alt)}" width="${im.w}" height="${im.h}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;

// ---------- Validation (editing mistakes fail with a clear message) ----------
function validate() {
  const need = (obj, keys, where) => { for (const k of keys) if (obj[k] == null || obj[k] === '') throw new Error(`${where}: missing "${k}"`); };
  const slugOk = (s, where) => { if (!/^[a-z0-9-]+$/.test(s)) throw new Error(`${where}: "slug" may only contain a-z, 0-9 and "-" (it is the page address)`); };
  const iconOk = (n, where) => { if (!hasIcon(n)) throw new Error(`${where}: unknown icon "${n}" (see src/icons.mjs for the list)`); };
  const seen = new Set();
  for (const [i, s] of SERVICES.entries()) {
    const w = `data/services.json → #${i + 1}${s.name ? ` (${s.name})` : ''}`;
    need(s, ['slug', 'name', 'short', 'icon', 'intro'], w); slugOk(s.slug, w); iconOk(s.icon, w);
    if (seen.has(s.slug)) throw new Error(`${w}: duplicate slug "${s.slug}"`); seen.add(s.slug);
    if (s.priceFrom != null && typeof s.priceFrom !== 'number') throw new Error(`${w}: "priceFrom" must be a number (e.g. 290) or null`);
  }
  const bseen = new Set();
  for (const [i, b] of BRANDS.entries()) {
    const w = `data/brands.json → #${i + 1}${b.name ? ` (${b.name})` : ''}`;
    need(b, ['slug', 'name', 'nameEn', 'intro'], w); slugOk(b.slug, w);
    if (bseen.has(b.slug)) throw new Error(`${w}: duplicate slug "${b.slug}"`); bseen.add(b.slug);
    for (const [k, v] of Object.entries(b.prices || {})) {
      if (!svcBySlug[k]) throw new Error(`${w} → prices: unknown service "${k}" (use one of: ${SERVICES.map((s) => s.slug).join(', ')})`);
      if (v != null && typeof v !== 'number') throw new Error(`${w} → prices.${k}: must be a number or null`);
    }
  }
  for (const [i, s] of SYMPTOMS.entries()) {
    const w = `data/symptoms.json → #${i + 1}`;
    need(s, ['id', 'label', 'icon', 'service'], w); iconOk(s.icon, w);
    if (!svcBySlug[s.service]) throw new Error(`${w}: unknown service "${s.service}"`);
  }
  for (const [i, g] of GUIDES.entries()) {
    const w = `data/guides.json → #${i + 1}`;
    need(g, ['slug', 'title', 'excerpt', 'icon', 'sections'], w); slugOk(g.slug, w); iconOk(g.icon, w);
    if (g.service && !svcBySlug[g.service]) throw new Error(`${w}: unknown service "${g.service}"`);
  }
  for (const p of SITE.pillars) iconOk(p.icon, 'data/site.json → pillars');
  for (const t of SITE.lab.tools) iconOk(t.icon, 'data/site.json → lab.tools');
  for (const [i, r] of REVIEWS.entries()) need(r, ['name', 'text'], `data/reviews.json → #${i + 1}`);
  for (const [i, f] of FAQ.entries()) need(f, ['q', 'a'], `data/faq.json → #${i + 1}`);
  if (!B.address) warnings.push('business.address is empty — the site shows only the city. Add the street address in data/site.json');
  if (!B.hours?.length) warnings.push('business.hours is empty — the site asks visitors to coordinate on WhatsApp. Add opening hours in data/site.json');
  if (!anyPrice()) warnings.push('No prices yet — every repair shows "מחיר לפי דגם" and the /prices/ page is not built. Add priceFrom in data/services.json or prices in data/brands.json');
  if (!REVIEWS.length) warnings.push('No reviews yet — the reviews section is hidden until you add real ones to data/reviews.json');
}

// ---------- Page parts ----------
const FONTS = 'https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&family=Rubik:wght@500;600;700;800&display=swap';
let CSS_URL, JS_URL, OG_URL, PORTRAIT;
// ---------- Designs ----------
// data/site.json → "design": { "live": "v1", "preview": "v2" }
//   live    = the design served at the root (https://awaka.vercel.app/)
//   preview = an extra design served under /<name>/ (noindex), or null for none
// Promote v2: set "live": "v2" (and "preview": "v1" to keep the old design at /v1/, or null).
const DESIGNS = { v1: ['style.css'], v2: ['style.css', 'style-v2.css'] };
const DESIGN = { live: 'v1', preview: 'v2', ...(SITE.design || {}) };
let CUR_DESIGN = DESIGN.live, PREVIEW = false;
const SOCIAL = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok']].filter(([k]) => B.social[k]);
const NAV = () => [['/#services', 'תיקונים'], ['/#check', 'מה קרה לטלפון?'], ['/#brands', 'יצרנים'], ...(anyPrice() ? [['/prices/', 'מחירון']] : []), ['/guides/', 'מדריכים'], ['/#about', 'על דני'], ['/#contact', 'צור קשר']];
const navHref = (h, home) => (home && h.startsWith('/#') ? h.slice(1) : h);
const addressText = () => [B.address, B.city].filter(Boolean).join(', ');
const mapsUrl = () => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(B.address ? addressText() : B.mapQuery || B.city)}`;
const wazeUrl = () => `https://waze.com/ul?q=${encodeURIComponent(B.address ? addressText() : B.mapQuery || B.city)}&navigate=yes`;

function head({ title, description, canonical, jsonld = [], preload = '', noindex = false }) {
  return `<!doctype html>
<html lang="he" dir="rtl" data-design="${CUR_DESIGN}">
<head>
<meta charset="utf-8">
<script>(function(){var d=document.documentElement,c=d.classList;c.add('js');var t=null;try{t=localStorage.getItem('da-theme')}catch(e){}if(t!=='light'&&t!=='dark')t=window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';d.setAttribute('data-theme',t);try{var a=JSON.parse(localStorage.getItem('da-a11y')||'{}');for(var k in a)if(a[k]&&k!=='font')c.add('a11y-'+k);if(a.font)document.documentElement.style.setProperty('--fs-scale',a.font)}catch(e){}})();</script>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex || PREVIEW ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical)}">`}
<meta name="theme-color" content="#050C1C" data-theme-color><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><link rel="manifest" href="/site.webmanifest">
<meta property="og:type" content="website"><meta property="og:locale" content="he_IL"><meta property="og:site_name" content="${esc(B.name)} | ${esc(B.nameEn)}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${OG_URL}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(B.name)} — ${esc(B.role)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${OG_URL}">
<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png"><link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
${preload}
<link rel="stylesheet" href="${CSS_URL}">
<script src="${JS_URL}" defer></script>
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n')}
</head>`;
}

function header({ home = false } = {}) {
  const nav = NAV();
  return `<a class="skip-link" href="#main">דלג לתוכן הראשי</a>
<header class="site-header" data-header>
  <div class="container header-row">
    <a class="brand" href="${home ? '#top' : '/'}" aria-label="${esc(B.name)}, ${esc(B.role)}: לעמוד הבית">${logoSvg()}<span class="brand-text"><b>${esc(B.name)}</b><small>${esc(B.role)}</small></span></a>
    <nav class="main-nav" aria-label="ניווט ראשי"><ul>${nav.map(([h, t]) => `<li><a href="${navHref(h, home)}">${t}</a></li>`).join('')}</ul></nav>
    <a class="btn btn-ghost btn-sm header-call" href="tel:${B.phoneIntl}" aria-label="התקשרו: ${esc(B.phone)}">${icon('phone', { size: 18 })}<span dir="ltr">${esc(B.phone)}</span></a>
    <a class="btn btn-cyan btn-sm header-cta" href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 18 })}<span>וואטסאפ</span></a>
    <button class="icon-btn theme-toggle" type="button" data-theme-toggle aria-label="מעבר למצב בהיר">${icon('sun', { size: 20, cls: 'i-sun' })}${icon('moon', { size: 20, cls: 'i-moon' })}</button>
    <button class="icon-btn menu-btn" type="button" aria-label="פתיחת תפריט" aria-controls="drawer" aria-expanded="false" data-menu-open>${icon('menu')}</button>
  </div>
</header>
<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="תפריט" hidden data-drawer>
  <div class="drawer-backdrop" data-menu-close></div>
  <div class="drawer-panel">
    <div class="drawer-head"><span class="brand">${logoSvg()}<b>${esc(B.name)}</b></span><button class="icon-btn" type="button" aria-label="סגירת תפריט" data-menu-close>${icon('x')}</button></div>
    <ul class="drawer-nav">${nav.map(([h, t], i) => `<li><a href="${navHref(h, home)}"><span>${two(i)}</span>${t}</a></li>`).join('')}</ul>
    <a class="btn btn-cyan btn-block" href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 20 })} שלחו הודעה בוואטסאפ</a>
    <a class="btn btn-ghost btn-block" href="tel:${B.phoneIntl}">${icon('phone', { size: 18 })} <span dir="ltr">${esc(B.phone)}</span></a>
  </div>
</div>`;
}

const socialLinks = (cls = '') => (SOCIAL.length ? `<ul class="social ${cls}">${SOCIAL.map(([k, n]) => `<li><a href="${esc(B.social[k])}" ${ext} aria-label="${n}">${icon(k, { size: 20 })}</a></li>`).join('')}</ul>` : '');

function footer({ home = false } = {}) {
  return `<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <a class="brand" href="${home ? '#top' : '/'}">${logoSvg()}<span class="brand-text"><b>${esc(B.name)}</b><small>${esc(B.role)}</small></span></a>
      <p>מעבדת תיקוני סלולר ב${esc(B.city)}. מתקנים את כל סוגי הטלפונים במחירים נוחים לכל כיס, עם אבחון שקוף ו${esc(B.warranty)}.</p>
      ${socialLinks()}
    </div>
    <nav aria-label="תיקונים"><h2>תיקונים</h2><ul>${SERVICES.map((s) => `<li><a href="/services/${s.slug}/">${esc(s.name)}</a></li>`).join('')}</ul></nav>
    <nav aria-label="יצרנים ומדריכים"><h2>יצרנים</h2><ul>${BRANDS.map((b) => `<li><a href="/brands/${b.slug}/">תיקון ${esc(b.name)}</a></li>`).join('')}<li><a href="/guides/">מדריכים וטיפים</a></li>${anyPrice() ? '<li><a href="/prices/">מחירון</a></li>' : ''}</ul></nav>
    <div><h2>יצירת קשר</h2><ul>
      <li><a href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 18 })} וואטסאפ</a></li>
      <li><a href="tel:${B.phoneIntl}">${icon('phone', { size: 18 })} <span dir="ltr">${esc(B.phone)}</span></a></li>
      <li><a href="${mapsUrl()}" ${ext}>${icon('mapPin', { size: 18 })} ${esc(addressText())}</a></li>
    </ul></div>
  </div>
  <div class="container footer-bottom">
    <p>© ${new Date().getFullYear()} ${esc(B.name)} · ${esc(B.nameEn)}. כל הזכויות שמורות.</p>
    <a href="/accessibility/">הצהרת נגישות</a>
  </div>
</footer>
<nav class="action-bar" aria-label="יצירת קשר מהירה">
  <a href="tel:${B.phoneIntl}">${icon('phone', { size: 20 })}<span>חייגו</span></a>
  <a class="is-wa" href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 22 })}<span>וואטסאפ</span></a>
</nav>
<a class="wa-fab" href="${waLink(SITE.whatsappMessages.default)}" ${ext} aria-label="שלחו הודעה בוואטסאפ">${icon('whatsapp', { size: 30 })}</a>
<button class="a11y-fab" type="button" aria-label="תפריט נגישות" aria-controls="a11y-panel" aria-expanded="false" data-a11y-open>${icon('accessibility', { size: 24 })}</button>
<dialog class="lightbox" data-lightbox-dialog aria-label="תצוגה מוגדלת"><button class="icon-btn lightbox-close" type="button" aria-label="סגירה" data-lightbox-close>${icon('x')}</button><img alt=""></dialog>
<div class="a11y-panel" id="a11y-panel" role="dialog" aria-label="תפריט נגישות" hidden data-a11y>
  <div class="a11y-head"><h2>נגישות</h2><button class="icon-btn" type="button" aria-label="סגירת תפריט נגישות" data-a11y-close>${icon('x', { size: 20 })}</button></div>
  <div class="a11y-row"><span>גודל טקסט</span><div><button type="button" class="a11y-btn" data-a11y-font="-1" aria-label="הקטנת טקסט">א-</button><button type="button" class="a11y-btn" data-a11y-font="1" aria-label="הגדלת טקסט">א+</button></div></div>
  <button type="button" class="a11y-toggle" data-a11y-toggle="contrast" aria-pressed="false">ניגודיות גבוהה</button>
  <button type="button" class="a11y-toggle" data-a11y-toggle="links" aria-pressed="false">הדגשת קישורים</button>
  <button type="button" class="a11y-toggle" data-a11y-toggle="motion" aria-pressed="false">עצירת אנימציות</button>
  <button type="button" class="a11y-toggle" data-a11y-toggle="readable" aria-pressed="false">גופן קריא</button>
  <button type="button" class="a11y-reset" data-a11y-reset>איפוס הגדרות</button>
  <a href="/accessibility/">הצהרת נגישות</a>
</div>
</body>
</html>`;
}

const sectionHead = (kicker, title, lead = '', id = '') =>
  `<div class="section-head reveal"><span class="kicker">${esc(kicker)}</span><h2${id ? ` id="${id}"` : ''}>${title}</h2>${lead ? `<p>${esc(lead)}</p>` : ''}</div>`;

const crumbs = (items) => `<nav class="crumbs" aria-label="פירורי לחם"><ol>${items.map(([href, t], i) => i === items.length - 1 ? `<li aria-current="page">${esc(t)}</li>` : `<li><a href="${href}">${esc(t)}</a></li>`).join('')}</ol></nav>`;
const breadcrumbLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([href, t], i) => ({ '@type': 'ListItem', position: i + 1, name: t, item: ORIGIN + href })) });
const faqLd = (list) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: list.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });

const faqList = (list, { openFirst = true } = {}) => `<div class="faq-list">${list.map((f, i) => `<details class="faq-item reveal"${openFirst && i === 0 ? ' open' : ''}><summary><span>${esc(f.q)}</span><span class="faq-ic" aria-hidden="true">${icon('plus', { size: 22 })}</span></summary><div class="faq-a"><p>${esc(f.a)}</p></div></details>`).join('')}</div>`;

// Bento rows on a 12-column grid: 2 wide, then 3, then rows of 4 (a short last row stretches to fill)
function bentoSizes(n) {
  const rows = [];
  let left = n;
  for (const per of [2, 3]) { if (left <= 0) break; rows.push(Math.min(per, left)); left -= per; }
  while (left > 0) { rows.push(Math.min(4, left)); left -= 4; }
  return rows.flatMap((k) => Array(k).fill(12 / k));
}
function serviceCard(s, i, { size = 0 } = {}) {
  const big = size === 6;
  const price = lowestPrice(s.slug);
  return `<li class="svc-card reveal${big ? ' is-big' : ''}${size === 3 ? ' is-small' : ''}"${size ? ` style="--span:${size}"` : ''}>
    <a href="/services/${s.slug}/">
      <span class="svc-num" aria-hidden="true">${two(i)}</span>
      <span class="svc-icon">${icon(s.icon, { size: big ? 30 : 26 })}</span>
      <h3>${esc(s.name)}</h3>
      <p>${esc(s.short)}</p>
      <span class="svc-meta">${s.duration ? `<span>${icon('clock', { size: 15 })}${esc(s.duration)}</span>` : ''}<span class="${price != null ? 'is-price' : ''}">${icon('tag', { size: 15 })}${esc(priceLabel(price))}</span></span>
      <span class="svc-go">לכל הפרטים ${icon('arrowLeft', { size: 18 })}</span>
    </a>
  </li>`;
}

// The hero "x-ray" phone: line-art of the inside of a phone with a diagnostic scan beam
function xrayPhone() {
  return `<svg class="xray" viewBox="0 0 300 560" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="xr-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2EE6FF" stop-opacity="0"/><stop offset=".85" stop-color="#2EE6FF" stop-opacity=".28"/><stop offset="1" stop-color="#2EE6FF" stop-opacity=".95"/></linearGradient>
    <pattern id="xr-grid" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0v14" fill="none" stroke="#2EE6FF" stroke-opacity=".07"/></pattern>
    <filter id="xr-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <clipPath id="xr-clip"><rect x="14" y="14" width="272" height="532" rx="44"/></clipPath>
  </defs>
  <rect x="6" y="6" width="288" height="548" rx="52" class="xr-body"/>
  <rect x="14" y="14" width="272" height="532" rx="44" fill="url(#xr-grid)"/>
  <g class="xr-lines">
    <rect x="114" y="24" width="72" height="20" rx="10"/>
    <path d="M36 70h108a10 10 0 0 1 10 10v118a10 10 0 0 1-10 10H46a10 10 0 0 1-10-10z" class="xr-board"/>
    <rect x="52" y="86" width="50" height="50" rx="6" class="xr-chip"/><rect x="62" y="96" width="30" height="30" rx="3"/>
    <rect x="112" y="86" width="26" height="18" rx="3"/><rect x="112" y="112" width="26" height="24" rx="3"/>
    <rect x="52" y="150" width="22" height="14" rx="2"/><rect x="80" y="150" width="22" height="14" rx="2"/><rect x="108" y="150" width="30" height="14" rx="2"/>
    <rect x="52" y="174" width="86" height="18" rx="3"/>
    <circle cx="206" cy="98" r="26"/><circle cx="206" cy="98" r="14"/><circle cx="252" cy="80" r="16"/><circle cx="252" cy="80" r="8"/><circle cx="252" cy="122" r="16"/><circle cx="252" cy="122" r="8"/>
    <rect x="44" y="230" width="212" height="218" rx="16" class="xr-batt"/>
    <path d="M150 300v-14m-7 7h14M140 380h20" class="xr-batt-sign"/>
    <path d="M154 208c0 10 4 14 14 14h52" /><path d="M76 448v30" />
    <rect x="56" y="476" width="70" height="40" rx="8"/><rect x="116" y="508" width="68" height="18" rx="9" class="xr-port"/>
    <rect x="196" y="476" width="52" height="40" rx="8"/><path d="M204 486h36M204 496h36M204 506h36"/>
  </g>
  <g clip-path="url(#xr-clip)"><rect class="xr-beam" x="14" y="-90" width="272" height="90" fill="url(#xr-beam)"><animateTransform attributeName="transform" type="translate" values="0 0;0 650" keyTimes="0;1" calcMode="spline" keySplines=".45 0 .55 1" dur="4.2s" repeatCount="indefinite"/></rect></g>
  <g class="xr-dots" filter="url(#xr-glow)">${[[77, 111, 0], [150, 339, 0.6], [150, 517, 1.2], [206, 98, 1.8]].map(([x, y, d]) => `<circle cx="${x}" cy="${y}" r="4"><animate attributeName="opacity" values="1;.25;1" dur="2.4s" begin="-${d}s" repeatCount="indefinite"/></circle>`).join('')}</g>
</svg>`;
}

function expertStrip(topic = '') {
  return `<section class="section section-sm" aria-label="מי מתקן">
    <div class="container"><div class="expert reveal">
      <span class="expert-photo">${picture(PORTRAIT, { alt: SITE.about.photoAlt, sizes: '84px' })}</span>
      <div class="expert-copy"><small>${topic ? `מי מבצע את ה${esc(topic)}` : 'מי מתקן לכם את הטלפון'}</small><b>${esc(B.name)}, טכנאי סלולר</b><p>${esc(SITE.course.label)} · ${esc(B.warranty)} · ${esc(addressText())}</p></div>
      <div class="expert-links"><a class="btn btn-ghost btn-sm" href="/#about">${icon('award', { size: 16 })} התעודה</a><a class="btn btn-ghost btn-sm" href="/#lab">${icon('play', { size: 16 })} צפו במעבדה</a></div>
    </div></div>
  </section>`;
}

// WhatsApp quote form (also works as a plain WhatsApp link without JS via the fallback button)
function quoteForm({ title = 'הצעת מחיר בוואטסאפ', id = 'q' } = {}) {
  return `<form class="quote-form reveal" data-wa-form novalidate>
    <h3>${esc(title)}</h3>
    <div class="field-row">
      <div class="field"><label for="${id}-brand">יצרן</label><select id="${id}-brand" name="brand"><option value="">בחרו יצרן…</option>${BRANDS.filter((b) => b.quoteName).map((b) => `<option>${esc(b.quoteName)}</option>`).join('')}<option>אחר</option></select></div>
      <div class="field"><label for="${id}-model">דגם</label><input id="${id}-model" name="model" placeholder="למשל: iPhone 13 Pro" autocomplete="off"></div>
    </div>
    <div class="field"><label for="${id}-fault">מה קרה?</label><select id="${id}-fault" name="fault"><option value="">בחרו תקלה…</option>${SITE.contact.faults.map((f) => `<option>${esc(f)}</option>`).join('')}</select></div>
    <div class="field"><label for="${id}-name">שם</label><input id="${id}-name" name="name" autocomplete="name" required></div>
    <div class="field"><label for="${id}-msg">פרטים נוספים <small>(לא חובה)</small></label><textarea id="${id}-msg" name="message" rows="2"></textarea></div>
    <p class="form-error" role="alert" data-form-error hidden>נא לכתוב שם ודגם, כדי שדני יוכל לתת מחיר מדויק</p>
    <button class="btn btn-cyan btn-lg btn-block" type="submit">${icon('whatsapp', { size: 22 })} שליחה לדני בוואטסאפ</button>
    <p class="form-note">הלחיצה פותחת את וואטסאפ עם הודעה מוכנה. רק לשלוח, ואפשר לצרף תמונה.</p>
  </form>`;
}

function ctaBand(title, text, msg, { btn = 'שלחו הודעה לדני' } = {}) {
  return `<section class="cta-band" aria-label="יצירת קשר">
    <div class="container cta-band-inner reveal">
      <h2>${esc(title)}</h2>
      <p>${esc(text)}</p>
      <div class="cta-row"><a class="btn btn-ink btn-lg" href="${waLink(msg)}" ${ext}>${icon('whatsapp', { size: 22 })} ${esc(btn)}</a><a class="btn btn-ink-line btn-lg" href="tel:${B.phoneIntl}">${icon('phone', { size: 20 })} <span dir="ltr">${esc(B.phone)}</span></a></div>
    </div>
  </section>`;
}

function localBusinessLd() {
  const ld = {
    '@context': 'https://schema.org', '@type': 'LocalBusiness', '@id': ORIGIN + '/#business',
    name: `${B.name} — מעבדת תיקוני סלולר`, alternateName: B.nameEn, description: SITE.seo.description, url: ORIGIN + '/',
    telephone: B.phoneIntl, image: OG_URL, priceRange: '₪₪',
    address: { '@type': 'PostalAddress', addressLocality: B.city, addressCountry: 'IL', ...(B.address ? { streetAddress: B.address } : {}) },
    areaServed: B.city, sameAs: SOCIAL.map(([k]) => B.social[k]),
    founder: { '@type': 'Person', name: B.name, alternateName: B.nameEn, jobTitle: 'טכנאי סלולר' },
    hasOfferCatalog: { '@type': 'OfferCatalog', name: 'תיקוני סלולר', itemListElement: SERVICES.map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.name, description: s.short, url: `${ORIGIN}/services/${s.slug}/` }, ...(lowestPrice(s.slug) != null ? { priceSpecification: { '@type': 'PriceSpecification', minPrice: lowestPrice(s.slug), priceCurrency: 'ILS' } } : {}) })) },
  };
  if (B.hours?.length) ld.openingHours = B.hours.map((h) => h.schema).filter(Boolean);
  ld.founder = { '@type': 'Person', name: B.name, jobTitle: 'טכנאי סלולר', hasCredential: { '@type': 'EducationalOccupationalCredential', name: SITE.course.title, credentialCategory: 'certificate' } };
  return ld;
}

// JSON for the live "open now" badge (Israel time, computed in app.js)
const hoursData = () => esc(JSON.stringify((B.hours || []).filter((h) => h.open).map((h) => ({ d: h.open, f: h.from, t: h.to }))));
const openBadge = (cls = '') => (B.hours?.some((h) => h.open) ? `<span class="open-badge ${cls}" data-open-hours="${hoursData()}" hidden><i aria-hidden="true"></i><span></span></span>` : '');
const hoursList = () => (B.hours?.length
  ? `<ul class="hours">${B.hours.map((h) => `<li${h.closed ? ' class="is-closed"' : ''}><span>${esc(h.days)}</span><b${h.closed ? '' : ' dir="ltr"'}>${esc(h.time)}</b></li>`).join('')}</ul>`
  : `<p class="hours-empty">תיאום הגעה בוואטסאפ או בטלפון</p>`);

// ---------- Home ----------
async function pageHome() {
  const H = SITE.hero;
  const portrait = PORTRAIT;
  const tall = await img(SITE.about.portrait || 'site/dani.jpg', [360, 640, 960]);
  const V = SITE.lab.video;
  const video = V ? { src: await asset(V.src), poster: await img(V.poster, [360, 720]) } : null;
  const cert = SITE.course.certImage ? await img(SITE.course.certImage, [360, 720, 1400]) : null;
  const titleLines = H.titleLines.map((l, i) => i === H.highlight ? `<span class="hl">${esc(l)}</span>` : `<span>${esc(l)}</span>`).join(' ');
  const featured = SERVICES.filter((s) => s.featured);
  const rest = SERVICES.filter((s) => !s.featured);
  const ordered = [...featured, ...rest];

  const body = `<body id="top" class="page-home">
${header({ home: true })}
<main id="main">
  <section class="hero" aria-labelledby="hero-title">
    <div class="container hero-grid">
      <div class="hero-copy">
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${esc(H.eyebrow)}</p>
        <h1 id="hero-title">${titleLines}</h1>
        <p class="sr-only">${esc(B.name)}: ${esc(B.role)}</p>
        <p class="hero-lead">${esc(H.lead)}</p>
        <div class="hero-ctas">
          <a class="btn btn-cyan btn-lg" href="${waLink(SITE.whatsappMessages.hero)}" ${ext}>${icon('whatsapp', { size: 22 })} ${esc(H.ctaPrimary)}</a>
          <a class="btn btn-ghost btn-lg" href="#services">${esc(H.ctaSecondary)} ${icon('arrowLeft', { size: 20 })}</a>
        </div>
        <ul class="hero-proof">${H.proof.map((x) => `<li>${icon('check', { size: 16 })}${esc(x)}</li>`).join('')}</ul>
      </div>
      <div class="hero-visual">
        <div class="xray-wrap">${xrayPhone()}
          <span class="callout co-1" aria-hidden="true">${icon('cpu', { size: 16 })} לוח אם</span>
          <span class="callout co-2" aria-hidden="true">${icon('battery', { size: 16 })} סוללה</span>
          <span class="callout co-3" aria-hidden="true">${icon('plug', { size: 16 })} שקע טעינה</span>
          <span class="callout co-4" aria-hidden="true">${icon('camera', { size: 16 })} מצלמות</span>
        </div>
        <div class="tech-card">
          <span class="tech-photo">${picture(portrait, { alt: SITE.about.photoAlt, sizes: '64px', eager: true })}</span>
          <span class="tech-info"><b>${esc(B.name)}</b><small>טכנאי סלולר · בוגר ${esc(SITE.course.school || 'קורס מקצועי')}</small></span>
          ${openBadge('tech-status')}
        </div>
        <div class="diag-card" aria-hidden="true">
          <small>אבחון מכשיר</small>
          <ul><li><span>מסך</span><b class="ok">תקין</b></li><li><span>סוללה</span><b class="warn">71%</b></li><li><span>טעינה</span><b class="ok">תקין</b></li></ul>
        </div>
      </div>
    </div>
  </section>

  <div class="marquee" aria-hidden="true"><div class="marquee-track">${[0, 1].map(() => `<div class="marquee-group">${SITE.marquee.map((m) => `<span>${esc(m)}</span><i></i>`).join('')}</div>`).join('')}</div></div>

  <section class="pillars-sec" aria-label="למה אצלנו">
    <ul class="container pillars">${SITE.pillars.map((p) => `<li class="pillar reveal"><span class="pillar-ic">${icon(p.icon, { size: 24 })}</span><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></li>`).join('')}</ul>
  </section>

  <section class="section" id="services" aria-labelledby="services-title">
    <div class="container">
      ${sectionHead('מה מתקנים במעבדה', 'כל תקלה, כל דגם, <span class="neon">מחיר הוגן</span>', 'מהחלפת סוללה פשוטה ועד עבודה על לוח האם. לחצו על תיקון כדי לראות מה כולל, כמה זמן לוקח ומה חשוב לדעת.', 'services-title')}
      <ul class="svc-grid svc-bento">${ordered.map((s, i) => serviceCard(s, i, { size: bentoSizes(ordered.length)[i] })).join('')}</ul>
    </div>
  </section>

  <section class="section section-tint" id="check" aria-labelledby="check-title">
    <div class="container">
      ${sectionHead('אבחון ראשוני', 'מה קרה לטלפון?', 'בחרו מה קורה למכשיר, ותקבלו את הסיבות הנפוצות וטיפ שאפשר לנסות כבר עכשיו. זה בדיוק מה שדני היה אומר לכם בטלפון.', 'check-title')}
      <div class="checker" data-checker>
        <div class="checker-tabs" role="tablist" aria-label="בחירת תקלה">${SYMPTOMS.map((s, i) => `<button type="button" role="tab" id="tab-${s.id}" aria-controls="panel-${s.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" class="checker-tab${s.urgent ? ' is-urgent' : ''}">${icon(s.icon, { size: 18 })}<span>${esc(s.label)}</span></button>`).join('')}</div>
        <div class="checker-panels">${SYMPTOMS.map((s, i) => {
          const svc = svcBySlug[s.service];
          return `<div class="checker-panel${s.urgent ? ' is-urgent' : ''}" role="tabpanel" id="panel-${s.id}" aria-labelledby="tab-${s.id}"${i === 0 ? '' : ' data-inactive'}>
            <h3 class="cp-title">${icon(s.icon, { size: 22 })} ${esc(s.label)}${s.urgent ? '<span class="urgent-tag">דחוף</span>' : ''}</h3>
            <div class="cp-grid">
              <div><p class="cp-label">סיבות נפוצות</p><ul class="cp-causes">${s.causes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
              <div class="cp-tip"><p class="cp-label">${icon('info', { size: 16 })} מה אפשר לעשות עכשיו</p><p>${esc(s.tip)}</p></div>
            </div>
            <div class="cp-actions"><a class="btn btn-cyan" href="${waLink(`היי דני, ${s.label} — הדגם שלי: `)}" ${ext}>${icon('whatsapp', { size: 20 })} לשלוח לדני את התקלה</a><a class="btn btn-ghost" href="/services/${svc.slug}/">${esc(svc.name)}: כל הפרטים ${icon('arrowLeft', { size: 18 })}</a></div>
          </div>`;
        }).join('')}</div>
      </div>
    </div>
  </section>

  <section class="section" id="process" aria-labelledby="process-title">
    <div class="container">
      ${sectionHead('איך זה עובד', 'מההודעה הראשונה ועד שהטלפון חוזר אליכם', '', 'process-title')}
      <ol class="process">${SITE.process.map((s, i) => `<li class="step reveal"><span class="step-num" aria-hidden="true">${two(i)}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('')}</ol>
    </div>
  </section>

  ${ctaBand('הטלפון נשבר? אל תחכו שזה יחמיר.', 'שלחו לדני את הדגם ומה קרה, וקבלו אבחון ראשוני והערכת מחיר. בלי התחייבות.', SITE.whatsappMessages.quote, { btn: 'הצעת מחיר בוואטסאפ' })}

  <section class="section" id="brands" aria-labelledby="brands-title">
    <div class="container">
      ${sectionHead('כל סוגי הסלולר', 'מתקנים את כל היצרנים, לא רק אייפון', 'לכל יצרן יש את הדקויות שלו: חלקים מקושרים, מסכים עם מסגרת, חיישנים בתוך התצוגה. בחרו יצרן כדי לקרוא מה חשוב לדעת.', 'brands-title')}
      <ul class="brand-grid">${BRANDS.map((b) => `<li class="brand-card reveal"><a href="/brands/${b.slug}/"><span class="brand-en" dir="ltr">${esc(b.nameEn)}</span><h3>תיקון ${esc(b.name)}</h3><p>${esc(b.tagline || '')}</p><span class="svc-go">למידע ולדגמים ${icon('arrowLeft', { size: 18 })}</span></a></li>`).join('')}</ul>
    </div>
  </section>

  <section class="section section-tint" id="parts" aria-labelledby="grades-title">
    <div class="container">
      ${sectionHead('שקיפות בחלקים', esc(SITE.grades.title), SITE.grades.lead, 'grades-title')}
      <ul class="grades">${SITE.grades.items.map((g) => `<li class="grade reveal"><span class="grade-tag" dir="ltr">${esc(g.tag)}</span><h3>${esc(g.name)}</h3><div class="grade-meter" role="img" aria-label="רמת איכות ${g.level} מתוך 5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < g.level ? 'on' : ''}"></i>`).join('')}</div><p>${esc(g.text)}</p></li>`).join('')}</ul>
      <p class="grades-note reveal">${icon('info', { size: 20 })}<span>${esc(SITE.grades.note)}</span></p>
    </div>
  </section>

  <section class="section" id="lab" aria-labelledby="lab-title">
    <div class="container">
      ${sectionHead('המעבדה', esc(SITE.lab.title), SITE.lab.lead, 'lab-title')}
      ${video ? `<div class="lab-layout">
        <figure class="lab-video reveal">
          <div class="lab-frame"><video data-autoplay muted loop playsinline preload="none" poster="${video.poster.src}" aria-label="${esc(V.alt)}" width="540" height="960"><source src="${video.src}" type="video/mp4"></video>
            <button class="lab-play" type="button" data-video-toggle aria-label="הפעלת הסרטון" aria-pressed="false">${icon('play', { size: 22 })}<span class="pause-ic" aria-hidden="true"><i></i><i></i></span></button>
            <span class="lab-live" aria-hidden="true"><i></i>LAB · YAVNE</span></div>
          <figcaption>${icon('mapPin', { size: 16 })} ${esc(V.caption)}, ${esc(addressText())}</figcaption>
        </figure>
        <ul class="lab-grid lab-grid-2">${SITE.lab.tools.map((t) => `<li class="lab-item reveal"><span class="lab-ic">${icon(t.icon, { size: 24 })}</span><div><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div></li>`).join('')}</ul>
      </div>` : `<ul class="lab-grid">${SITE.lab.tools.map((t) => `<li class="lab-item reveal"><span class="lab-ic">${icon(t.icon, { size: 24 })}</span><div><h3>${esc(t.title)}</h3><p>${esc(t.text)}</p></div></li>`).join('')}</ul>`}
    </div>
  </section>

  <section class="section section-tint" id="about" aria-labelledby="about-title">
    <div class="container about-grid">
      <div class="about-photo reveal">
        <div class="photo-frame">${picture(tall, { alt: SITE.about.photoAlt, sizes: '(min-width: 900px) 400px, 80vw' })}</div>
        <span class="sticker st-about">${logoSvg()} ${esc(B.nameEn)}</span>
        <span class="sticker st-cert">${icon('graduation', { size: 18 })} בוגר ${esc(SITE.course.school || 'קורס')}</span>
      </div>
      <div class="about-copy reveal">
        <span class="kicker">מי מתקן לכם את הטלפון</span>
        <h2 id="about-title">${esc(SITE.about.title)}</h2>
        ${SITE.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
        <ul class="about-points">${SITE.about.points.map((x) => `<li>${icon('check', { size: 18 })}${esc(x)}</li>`).join('')}</ul>
        <div class="course-card">
          <div class="course-head"><span class="course-ic">${icon('award', { size: 26 })}</span><div><small>${esc(SITE.course.label || 'הכשרה מקצועית')}</small><h3>${esc(SITE.course.title)}</h3></div></div>
          <p>${esc(SITE.course.text)}</p>
          ${SITE.course.stats?.length ? `<ul class="course-stats">${SITE.course.stats.map((x) => `<li><b>${esc(x.v)}</b><span>${esc(x.l)}</span></li>`).join('')}</ul>` : ''}
          ${cert ? `<a class="cert-thumb" href="${cert.srcset.split(', ').pop().split(' ')[0]}" data-lightbox>${picture(cert, { alt: SITE.course.certAlt, sizes: '(min-width: 900px) 160px, 36vw' })}<span>${icon('maximize', { size: 16 })} לצפייה בתעודה</span></a>` : ''}
          <ul class="chips">${SITE.course.topics.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          ${SITE.course.link ? `<a class="text-link" href="${esc(SITE.course.link)}" ${ext}>${esc(SITE.course.linkText)} ${icon('externalLink', { size: 16 })}<span class="sr-only">(נפתח בלשונית חדשה)</span></a>` : ''}
        </div>
      </div>
    </div>
  </section>

  ${REVIEWS.length ? `<section class="section" id="reviews" aria-labelledby="reviews-title">
    <div class="container">
      ${sectionHead('לקוחות מספרים', 'מה אומרים על דני', '', 'reviews-title')}
      <ul class="t-grid">${REVIEWS.map((r) => `<li class="t-card reveal"><span class="t-quote-ic">${icon('quote', { size: 26 })}</span><div class="stars" role="img" aria-label="${r.stars || 5} מתוך 5 כוכבים">${icon('star', { size: 18 }).repeat(r.stars || 5)}</div><blockquote><p>${esc(r.text)}</p></blockquote><p class="t-who"><b>${esc(r.name)}</b><span>${esc([r.device, r.source].filter(Boolean).join(' · '))}</span></p></li>`).join('')}</ul>
      ${REVIEWS_DATA.googleReviewsUrl ? `<p class="center"><a class="btn btn-ghost" href="${esc(REVIEWS_DATA.googleReviewsUrl)}" ${ext}>לכל הביקורות בגוגל ${icon('externalLink', { size: 18 })}</a></p>` : ''}
    </div>
  </section>` : ''}

  <section class="section" id="guides" aria-labelledby="guides-title">
    <div class="container">
      ${sectionHead('מדריכים מהמעבדה', 'דברים שכל בעל טלפון צריך לדעת', 'טיפים מקצועיים שחוסכים כסף, וידע שעוזר לכם להחליט נכון לפני תיקון.', 'guides-title')}
      <ul class="guide-grid">${GUIDES.slice(0, 3).map(guideCard).join('')}</ul>
      <p class="center"><a class="btn btn-ghost" href="/guides/">לכל המדריכים ${icon('arrowLeft', { size: 18 })}</a></p>
    </div>
  </section>

  <section class="section section-tint" id="faq" aria-labelledby="faq-title">
    <div class="container faq-grid">
      <div class="faq-side reveal">
        <span class="kicker">שאלות נפוצות</span>
        <h2 id="faq-title">שואלים אותנו הרבה</h2>
        <p>לא מצאתם תשובה? שלחו הודעה, דני עונה.</p>
        <a class="btn btn-cyan" href="${waLink('היי דני, יש לי שאלה:')}" ${ext}>${icon('whatsapp', { size: 20 })} לשאול בוואטסאפ</a>
      </div>
      ${faqList(FAQ)}
    </div>
  </section>

  ${contactSection()}
</main>
${footer({ home: true })}`;
  const jsonld = [localBusinessLd(), faqLd(FAQ)];
  return head({ title: SITE.seo.title, description: SITE.seo.description, canonical: ORIGIN + '/', jsonld }) + body;
}

function guideCard(g) {
  return `<li class="guide-card reveal"><a href="/guides/${g.slug}/"><span class="guide-ic">${icon(g.icon, { size: 24 })}</span><h3>${esc(g.title)}</h3><p>${esc(g.excerpt)}</p><span class="guide-meta">${icon('bookOpen', { size: 15 })} ${g.readMin || 3} דקות קריאה</span></a></li>`;
}

function contactSection() {
  const mapQ = encodeURIComponent(B.address ? addressText() : B.mapQuery || B.city);
  return `<section class="section contact" id="contact" aria-labelledby="contact-title">
    <div class="container contact-grid">
      <div class="contact-copy reveal">
        <span class="kicker">יצירת קשר</span>
        <h2 id="contact-title">${esc(SITE.contact.title)}</h2>
        <p>${esc(SITE.contact.lead)}</p>
        <ul class="contact-list">
          <li><a href="${waLink(SITE.whatsappMessages.default)}" ${ext}><span class="ci">${icon('whatsapp', { size: 22 })}</span><span><small>וואטסאפ</small><b>שלחו הודעה לדני</b></span></a></li>
          <li><a href="tel:${B.phoneIntl}"><span class="ci">${icon('phone', { size: 22 })}</span><span><small>טלפון</small><b dir="ltr">${esc(B.phone)}</b></span></a></li>
          <li><a href="${mapsUrl()}" ${ext}><span class="ci">${icon('mapPin', { size: 22 })}</span><span><small>המעבדה</small><b>${esc(addressText())}</b></span></a></li>
        </ul>
        <div class="hours-box"><h3>${icon('clock', { size: 20 })} שעות פעילות ${openBadge()}</h3>${hoursList()}</div>
        <div class="map-box">
          <iframe title="מפה: ${esc(B.name)}, ${esc(B.city)}" src="https://maps.google.com/maps?q=${mapQ}&z=14&hl=iw&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
          <div class="map-links"><a class="btn btn-ghost btn-sm" href="${wazeUrl()}" ${ext}>${icon('navigation', { size: 16 })} ניווט בוויז</a><a class="btn btn-ghost btn-sm" href="${mapsUrl()}" ${ext}>${icon('mapPin', { size: 16 })} Google Maps</a></div>
        </div>
        ${SOCIAL.length ? `<p class="follow">עקבו אחרי דני</p>${socialLinks()}` : ''}
      </div>
      ${quoteForm({ title: 'הצעת מחיר מהירה', id: 'c' })}
    </div>
  </section>`;
}

// ---------- Service page ----------
function pageService(s) {
  const price = lowestPrice(s.slug);
  const related = SERVICES.filter((x) => x.slug !== s.slug).slice(0, 3);
  const guides = GUIDES.filter((g) => g.service === s.slug);
  const trail = [['/', 'דף הבית'], ['/#services', 'תיקונים'], [`/services/${s.slug}/`, s.name]];
  const body = `<body class="page-inner">
${header()}
<main id="main">
  <section class="inner-hero" aria-labelledby="page-title">
    <div class="container">
      ${crumbs(trail)}
      <div class="inner-hero-grid">
        <div>
          <span class="inner-icon">${icon(s.icon, { size: 34 })}</span>
          <h1 id="page-title">${esc(s.name)} <span class="neon">ב${esc(B.city)}</span></h1>
          <p class="inner-lead">${esc(s.intro)}</p>
          <div class="hero-ctas">
            <a class="btn btn-cyan btn-lg" href="${waLink(`היי דני, אני צריך/ה ${s.name}. הדגם שלי: `)}" ${ext}>${icon('whatsapp', { size: 22 })} הצעת מחיר ל${esc(s.name)}</a>
            <a class="btn btn-ghost btn-lg" href="tel:${B.phoneIntl}">${icon('phone', { size: 20 })} <span dir="ltr">${esc(B.phone)}</span></a>
          </div>
        </div>
        <dl class="facts reveal">
          <div><dt>${icon('tag', { size: 18 })} מחיר</dt><dd>${esc(priceLabel(price))}</dd></div>
          ${s.duration ? `<div><dt>${icon('clock', { size: 18 })} זמן תיקון</dt><dd>${esc(s.duration)}</dd></div>` : ''}
          <div><dt>${icon('shield', { size: 18 })} אחריות</dt><dd>${esc(B.warranty)}</dd></div>
          <div><dt>${icon('smartphone', { size: 18 })} דגמים</dt><dd>כל היצרנים</dd></div>
        </dl>
      </div>
    </div>
  </section>

  <section class="section section-sm" aria-label="מתי צריך ומה כולל">
    <div class="container two-col">
      <div class="panel reveal">
        <h2>${icon('search', { size: 22 })} מתי צריך ${esc(s.name)}?</h2>
        <ul class="check-list">${(s.symptoms || []).map((x) => `<li>${icon('alert', { size: 18 })}${esc(x)}</li>`).join('')}</ul>
      </div>
      <div class="panel reveal">
        <h2>${icon('wrench', { size: 22 })} מה כולל התיקון אצלנו</h2>
        <ol class="steps-list">${(s.includes || []).map((x, i) => `<li><span>${two(i)}</span>${esc(x)}</li>`).join('')}</ol>
      </div>
    </div>
  </section>

  ${s.notes?.length ? `<section class="section section-sm" aria-label="חשוב לדעת">
    <div class="container">
      <ul class="notes">${s.notes.map((n) => `<li class="note reveal"><span class="note-ic">${icon('info', { size: 20 })}</span><h3>${esc(n.title)}</h3><p>${esc(n.text)}</p></li>`).join('')}</ul>
    </div>
  </section>` : ''}

  ${s.slug === 'screen' ? `<section class="section section-sm" aria-labelledby="grades-title">
    <div class="container">
      <h2 class="h-sub reveal" id="grades-title">${esc(SITE.grades.title)}</h2>
      <ul class="grades">${SITE.grades.items.map((g) => `<li class="grade reveal"><span class="grade-tag" dir="ltr">${esc(g.tag)}</span><h3>${esc(g.name)}</h3><div class="grade-meter" role="img" aria-label="רמת איכות ${g.level} מתוך 5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < g.level ? 'on' : ''}"></i>`).join('')}</div><p>${esc(g.text)}</p></li>`).join('')}</ul>
    </div>
  </section>` : ''}

  <section class="section section-sm" aria-labelledby="brands-title">
    <div class="container">
      <h2 class="h-sub reveal" id="brands-title">${esc(s.name)} לכל היצרנים</h2>
      <ul class="brand-chips reveal">${BRANDS.map((b) => { const p = b.prices?.[s.slug]; return `<li><a href="/brands/${b.slug}/"><b>${esc(b.name)}</b><span>${esc(priceLabel(typeof p === 'number' ? p : s.priceFrom))}</span></a></li>`; }).join('')}</ul>
    </div>
  </section>

  ${s.faq?.length ? `<section class="section section-sm" aria-labelledby="sfaq-title">
    <div class="container narrow">
      <h2 class="h-sub reveal" id="sfaq-title">שאלות על ${esc(s.name)}</h2>
      ${faqList(s.faq)}
    </div>
  </section>` : ''}

  ${guides.length ? `<section class="section section-sm" aria-labelledby="sg-title"><div class="container"><h2 class="h-sub reveal" id="sg-title">מדריכים קשורים</h2><ul class="guide-grid">${guides.map(guideCard).join('')}</ul></div></section>` : ''}

  ${expertStrip(s.name)}

  ${ctaBand(`צריכים ${s.name}?`, 'שלחו את הדגם בוואטסאפ, וקבלו הערכת מחיר וזמן תיקון.', `היי דני, אני צריך/ה ${s.name}. הדגם שלי: `)}

  <section class="section section-sm" aria-labelledby="rel-title">
    <div class="container">
      <h2 class="h-sub reveal" id="rel-title">תיקונים נוספים</h2>
      <ul class="svc-grid svc-grid-3">${related.map((x) => serviceCard(x, SERVICES.indexOf(x))).join('')}</ul>
    </div>
  </section>
</main>
${footer()}`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'Service', name: `${s.name} ב${B.city}`, description: s.intro, serviceType: s.name, areaServed: B.city, provider: { '@id': ORIGIN + '/#business', '@type': 'LocalBusiness', name: B.name, telephone: B.phoneIntl }, url: `${ORIGIN}/services/${s.slug}/`, ...(price != null ? { offers: { '@type': 'Offer', priceCurrency: 'ILS', price, priceSpecification: { '@type': 'PriceSpecification', minPrice: price, priceCurrency: 'ILS' } } } : {}) },
    breadcrumbLd(trail),
    ...(s.faq?.length ? [faqLd(s.faq)] : []),
  ];
  return head({ title: `${s.name} ב${B.city} | ${B.name} — מעבדת תיקוני סלולר`, description: `${s.short} ${s.name} לכל סוגי הטלפונים ב${B.city}: ${priceLabel(price)}, ${B.warranty}.`.slice(0, 170), canonical: `${ORIGIN}/services/${s.slug}/`, jsonld }) + body;
}

// ---------- Brand page ----------
function pageBrand(b) {
  const trail = [['/', 'דף הבית'], ['/#brands', 'יצרנים'], [`/brands/${b.slug}/`, `תיקון ${b.name}`]];
  const body = `<body class="page-inner">
${header()}
<main id="main">
  <section class="inner-hero" aria-labelledby="page-title">
    <div class="container">
      ${crumbs(trail)}
      <span class="brand-en big" dir="ltr">${esc(b.nameEn)}</span>
      <h1 id="page-title">תיקון ${esc(b.name)} <span class="neon">ב${esc(B.city)}</span></h1>
      <p class="inner-lead">${esc(b.intro)}</p>
      <div class="hero-ctas">
        <a class="btn btn-cyan btn-lg" href="${waLink(`היי דני, יש לי ${(b.quoteName || b.name)} שצריך תיקון. הדגם: `)}" ${ext}>${icon('whatsapp', { size: 22 })} הצעת מחיר לתיקון ${esc(b.name)}</a>
        <a class="btn btn-ghost btn-lg" href="tel:${B.phoneIntl}">${icon('phone', { size: 20 })} <span dir="ltr">${esc(B.phone)}</span></a>
      </div>
    </div>
  </section>

  <section class="section section-sm" aria-labelledby="pr-title">
    <div class="container two-col two-col-wide">
      <div class="panel reveal">
        <h2 id="pr-title">${icon('tag', { size: 22 })} תיקונים ומחירים ל${esc(b.name)}</h2>
        <table class="price-table"><thead><tr><th scope="col">תיקון</th><th scope="col">זמן</th><th scope="col">מחיר</th></tr></thead><tbody>
          ${SERVICES.map((s) => { const p = b.prices?.[s.slug]; return `<tr><th scope="row"><a href="/services/${s.slug}/">${icon(s.icon, { size: 18 })} ${esc(s.name)}</a></th><td>${esc(s.duration || '')}</td><td class="${typeof p === 'number' || s.priceFrom != null ? 'is-price' : ''}">${esc(priceLabel(typeof p === 'number' ? p : s.priceFrom))}</td></tr>`; }).join('')}
        </tbody></table>
        <p class="table-note">המחיר הסופי נקבע לפי הדגם וסוג החלק, ותמיד מאושר מראש.</p>
      </div>
      <div class="panel reveal">
        <h2>${icon('smartphone', { size: 22 })} דגמים שמתקנים</h2>
        <ul class="series">${b.series.map((x) => `<li dir="auto">${esc(x)}</li>`).join('')}</ul>
        <p class="table-note">לא מצאתם את הדגם? כנראה שגם אותו מתקנים. שלחו הודעה.</p>
      </div>
    </div>
  </section>

  ${b.notes?.length ? `<section class="section section-sm" aria-labelledby="bn-title">
    <div class="container">
      <h2 class="h-sub reveal" id="bn-title">מה חשוב לדעת על תיקון ${esc(b.name)}</h2>
      <ul class="notes">${b.notes.map((n) => `<li class="note reveal"><span class="note-ic">${icon('info', { size: 20 })}</span><h3>${esc(n.title)}</h3><p>${esc(n.text)}</p></li>`).join('')}</ul>
    </div>
  </section>` : ''}

  ${b.faq?.length ? `<section class="section section-sm" aria-labelledby="bf-title"><div class="container narrow"><h2 class="h-sub reveal" id="bf-title">שאלות נפוצות</h2>${faqList(b.faq)}</div></section>` : ''}

  ${expertStrip()}

  ${ctaBand(`ה-${(b.quoteName || b.name)} שלכם צריך תיקון?`, 'כתבו את הדגם ומה קרה, ודני יחזור אליכם עם אבחון ראשוני ומחיר.', `היי דני, יש לי ${(b.quoteName || b.name)} שצריך תיקון. הדגם: `)}

  <section class="section section-sm" aria-labelledby="ob-title">
    <div class="container">
      <h2 class="h-sub reveal" id="ob-title">יצרנים נוספים</h2>
      <ul class="brand-chips reveal">${BRANDS.filter((x) => x !== b).map((x) => `<li><a href="/brands/${x.slug}/"><b>${esc(x.name)}</b><span dir="ltr">${esc(x.nameEn)}</span></a></li>`).join('')}</ul>
    </div>
  </section>
</main>
${footer()}`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'Service', name: `תיקון ${b.name} ב${B.city}`, description: b.intro, areaServed: B.city, provider: { '@id': ORIGIN + '/#business', '@type': 'LocalBusiness', name: B.name, telephone: B.phoneIntl }, url: `${ORIGIN}/brands/${b.slug}/` },
    breadcrumbLd(trail), ...(b.faq?.length ? [faqLd(b.faq)] : []),
  ];
  return head({ title: `תיקון ${b.name} ב${B.city} | ${b.nameEn} | ${B.name}`, description: b.intro.slice(0, 165), canonical: `${ORIGIN}/brands/${b.slug}/`, jsonld }) + body;
}

// ---------- Guides ----------
function pageGuides() {
  const trail = [['/', 'דף הבית'], ['/guides/', 'מדריכים']];
  const body = `<body class="page-inner">
${header()}
<main id="main">
  <section class="inner-hero" aria-labelledby="page-title"><div class="container">${crumbs(trail)}<h1 id="page-title">מדריכים <span class="neon">מהמעבדה</span></h1><p class="inner-lead">ידע מקצועי בשפה פשוטה: מה עושים כשהטלפון נרטב, איך בוחרים מסך, איך שומרים על הסוללה, ומתי לא שווה לתקן.</p></div></section>
  <section class="section section-sm"><div class="container"><ul class="guide-grid">${GUIDES.map(guideCard).join('')}</ul></div></section>
  ${ctaBand('יש לכם שאלה שלא כתובה כאן?', 'דני עונה בוואטסאפ, גם אם אתם רק רוצים לדעת אם שווה לתקן.', 'היי דני, יש לי שאלה על הטלפון:')}
</main>
${footer()}`;
  return head({ title: `מדריכים וטיפים לטלפון | ${B.name} — מעבדת תיקוני סלולר ב${B.city}`, description: 'מדריכים מקצועיים מהמעבדה: נזקי מים, סוגי מסכים, מצב סוללה, ומתי שווה לתקן טלפון.', canonical: `${ORIGIN}/guides/`, jsonld: [breadcrumbLd(trail)] }) + body;
}

function pageGuide(g) {
  const svc = g.service && svcBySlug[g.service];
  const others = GUIDES.filter((x) => x !== g).slice(0, 3);
  const trail = [['/', 'דף הבית'], ['/guides/', 'מדריכים'], [`/guides/${g.slug}/`, g.title]];
  const body = `<body class="page-inner">
${header()}
<main id="main">
  <article>
    <header class="inner-hero"><div class="container narrow">${crumbs(trail)}<span class="inner-icon">${icon(g.icon, { size: 32 })}</span><h1 id="page-title">${esc(g.title)}</h1><p class="inner-lead">${esc(g.excerpt)}</p><p class="byline"><span class="byline-photo">${picture(PORTRAIT, { alt: '', sizes: '40px' })}</span> ${esc(B.name)}, טכנאי סלולר · ${g.readMin || 3} דקות קריאה</p></div></header>
    <div class="container narrow prose article">
      ${g.sections.map((sec) => `<section><h2>${esc(sec.h)}</h2>${(sec.p || []).map((p) => `<p>${esc(p)}</p>`).join('')}${sec.list?.length ? `<ul>${sec.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section>`).join('')}
      <aside class="article-cta">
        <h2>צריכים עזרה עם זה?</h2>
        <p>שלחו לדני את הדגם ומה קרה, וקבלו תשובה מקצועית.</p>
        <div class="hero-ctas"><a class="btn btn-cyan" href="${waLink(`היי דני, קראתי את המדריך "${g.title}" ויש לי שאלה:`)}" ${ext}>${icon('whatsapp', { size: 20 })} לשאול את דני</a>${svc ? `<a class="btn btn-ghost" href="/services/${svc.slug}/">${esc(svc.name)} ${icon('arrowLeft', { size: 18 })}</a>` : ''}</div>
      </aside>
    </div>
  </article>
  <section class="section section-sm" aria-labelledby="mg-title"><div class="container"><h2 class="h-sub" id="mg-title">מדריכים נוספים</h2><ul class="guide-grid">${others.map(guideCard).join('')}</ul></div></section>
</main>
${footer()}`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.excerpt, inLanguage: 'he', author: { '@type': 'Person', name: B.name, jobTitle: 'טכנאי סלולר' }, publisher: { '@id': ORIGIN + '/#business', '@type': 'LocalBusiness', name: B.name }, mainEntityOfPage: `${ORIGIN}/guides/${g.slug}/`, image: OG_URL },
    breadcrumbLd(trail),
  ];
  return head({ title: `${g.title} | ${B.name}`, description: g.excerpt, canonical: `${ORIGIN}/guides/${g.slug}/`, jsonld }) + body;
}

// ---------- Prices (built only once at least one price is filled in) ----------
function pagePrices() {
  const trail = [['/', 'דף הבית'], ['/prices/', 'מחירון']];
  const body = `<body class="page-inner">
${header()}
<main id="main">
  <section class="inner-hero" aria-labelledby="page-title"><div class="container">${crumbs(trail)}<h1 id="page-title">מחירון <span class="neon">תיקונים</span></h1><p class="inner-lead">מחירים התחלתיים לפי יצרן. המחיר הסופי תלוי בדגם המדויק ובסוג החלק, ותמיד מאושר מראש.</p></div></section>
  <section class="section section-sm"><div class="container prices-layout">
    <div class="panel table-scroll reveal" tabindex="0" role="region" aria-label="טבלת מחירים, ניתן לגלול לצדדים">
      <table class="price-table price-matrix"><thead><tr><th scope="col">תיקון</th>${BRANDS.map((b) => `<th scope="col"><a href="/brands/${b.slug}/">${esc(b.name)}</a></th>`).join('')}</tr></thead><tbody>
      ${SERVICES.map((s) => `<tr><th scope="row"><a href="/services/${s.slug}/">${esc(s.name)}</a></th>${BRANDS.map((b) => { const p = typeof b.prices?.[s.slug] === 'number' ? b.prices[s.slug] : s.priceFrom; return `<td class="${p != null ? 'is-price' : ''}">${p != null ? `החל מ־${nis(p)}` : 'לפי דגם'}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table>
    </div>
    ${quoteForm({ title: 'הצעת מחיר מדויקת לדגם שלכם', id: 'p' })}
  </div></section>
</main>
${footer()}`;
  return head({ title: `מחירון תיקוני סלולר ב${B.city} | ${B.name}`, description: `מחירון תיקוני סלולר ב${B.city}: מסכים, סוללות, שקעי טעינה ועוד, לאייפון, סמסונג, שיאומי ויצרנים נוספים.`, canonical: `${ORIGIN}/prices/`, jsonld: [breadcrumbLd(trail)] }) + body;
}

function pageAccessibility() {
  const body = `<body class="page-inner">
${header()}
<main id="main">
  <section class="inner-hero"><div class="container narrow"><h1>הצהרת נגישות</h1></div></section>
  <div class="container narrow prose">
    <p>אנו רואים חשיבות רבה בכך שהאתר יהיה נגיש לכל אחד, ופועלים להנגשתו בהתאם לתקן הישראלי ת"י 5568 ולהנחיות WCAG 2.1 ברמה AA.</p>
    <h2>מה נעשה באתר</h2>
    <ul>
      <li>מבנה כותרות היררכי ושימוש ברכיבי HTML סמנטיים.</li>
      <li>ניווט מלא במקלדת, קישור "דלג לתוכן" וסימון פוקוס בולט.</li>
      <li>ניגודיות צבעים של 4.5:1 לפחות לטקסט, וטקסט חלופי לתמונות.</li>
      <li>התאמה מלאה לנייד ולהגדלת טקסט, בלי גלילה אופקית.</li>
      <li>כיבוד ההגדרה "הפחתת תנועה" של מערכת ההפעלה.</li>
      <li>תפריט נגישות: הגדלת טקסט, ניגודיות גבוהה, הדגשת קישורים, עצירת אנימציות וגופן קריא.</li>
    </ul>
    <h2>נתקלתם בבעיה?</h2>
    <p>אם נתקלתם ברכיב שאינו נגיש, נשמח לשמוע ולתקן: <a href="tel:${B.phoneIntl}" dir="ltr">${esc(B.phone)}</a> או <a href="${waLink('היי, רציתי לדווח על בעיית נגישות באתר:')}" ${ext}>בוואטסאפ</a>.</p>
    <p>ההצהרה עודכנה לאחרונה: ${new Date().toLocaleDateString('he-IL')}.</p>
  </div>
</main>
${footer()}`;
  return head({ title: `הצהרת נגישות | ${B.name}`, description: `הצהרת הנגישות של האתר של ${B.name}`, canonical: ORIGIN + '/accessibility/' }) + body;
}

function page404() {
  const body = `<body class="page-inner">
${header()}
<main id="main">
  <section class="inner-hero"><div class="container"><span class="big-404" aria-hidden="true">404</span><h1>העמוד לא נמצא</h1><p class="inner-lead">כנראה שהקישור השתנה. אפשר לחזור לעמוד הבית, או פשוט לשלוח לדני הודעה.</p>
  <div class="hero-ctas"><a class="btn btn-cyan" href="/">לעמוד הבית ${icon('arrowLeft', { size: 18 })}</a><a class="btn btn-ghost" href="${waLink(SITE.whatsappMessages.default)}" ${ext}>${icon('whatsapp', { size: 20 })} וואטסאפ</a></div></div></section>
</main>
${footer()}`;
  return head({ title: `העמוד לא נמצא | ${B.name}`, description: 'העמוד לא נמצא', canonical: ORIGIN + '/', noindex: true }) + body;
}

// ---------- Build ----------
async function write(rel, html) {
  const f = path.join(OUT, rel);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, html);
}

async function brandAssets() {
  // app icons: the neon logo (no glow, crisp at small sizes) centred on a navy tile
  const flat = mediaFile('site/logo-flat.png');
  const tile = async (size, pad, rx) => {
    const inner = Math.round(size * (1 - pad * 2));
    const mark = await sharp(flat).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
    const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><radialGradient id="r" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#0E2A5C"/><stop offset="1" stop-color="#050C1C"/></radialGradient></defs><rect width="${size}" height="${size}" rx="${rx}" fill="url(#r)"/></svg>`);
    return sharp(bg).composite([{ input: mark, gravity: 'center' }]).png();
  };
  await (await tile(48, 0.06, 10)).toFile(path.join(OUT, 'favicon-48.png'));
  await (await tile(32, 0.04, 7)).toFile(path.join(OUT, 'favicon.ico'));
  await (await tile(180, 0.14, 0)).toFile(path.join(OUT, 'apple-touch-icon.png'));
  await (await tile(192, 0.12, 0)).toFile(path.join(OUT, 'icon-192.png'));
  await (await tile(512, 0.14, 0)).toFile(path.join(OUT, 'icon-512.png'));
  // social share image: custom file (seo.ogImage) or generated: navy card, glowing ring portrait, logo and Latin name
  if (SITE.seo.ogImage) {
    const buf = await fs.readFile(mediaFile(SITE.seo.ogImage));
    const name = `og-${crypto.createHash('md5').update(buf).digest('hex').slice(0, 8)}.jpg`;
    await write(name, buf); OG_URL = `${ORIGIN}/${name}`; return;
  }
  const face = await sharp(mediaFile('site/dani.jpg')).resize(380, 380).composite([{ input: Buffer.from('<svg width="380" height="380"><circle cx="190" cy="190" r="190"/></svg>'), blend: 'dest-in' }]).png().toBuffer();
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs><pattern id="g" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0v36" fill="none" stroke="#2EE6FF" stroke-opacity=".08"/></pattern>
    <radialGradient id="r" cx="78%" cy="50%" r="55%"><stop offset="0" stop-color="#2EE6FF" stop-opacity=".28"/><stop offset="1" stop-color="#2EE6FF" stop-opacity="0"/></radialGradient></defs>
    <rect width="1200" height="630" fill="#050C1C"/><rect width="1200" height="630" fill="url(#g)"/><rect width="1200" height="630" fill="url(#r)"/>
    <circle cx="930" cy="315" r="206" fill="none" stroke="#2EE6FF" stroke-width="6"/><circle cx="930" cy="315" r="226" fill="none" stroke="#2EE6FF" stroke-opacity=".25" stroke-width="2"/>
        <text x="80" y="330" font-family="Arial, Helvetica, sans-serif" font-size="84" font-weight="700" fill="#EEF4FF">Dani Awaka</text>
    <text x="82" y="398" font-family="Arial, Helvetica, sans-serif" font-size="38" font-weight="700" fill="#2EE6FF">PHONE REPAIR LAB · YAVNE</text>
    <text x="82" y="470" font-family="Arial, Helvetica, sans-serif" font-size="30" fill="#A3B3D1">iPhone · Samsung · Xiaomi · Pixel · All brands</text>
    <rect x="80" y="510" width="330" height="62" rx="31" fill="#2EE6FF"/><text x="245" y="551" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="700" fill="#00141C">052-741-9500</text>
  </svg>`);
  const ogLogo = await sharp(mediaFile('site/logo.png')).resize({ height: 190 }).toBuffer();
  const og = await sharp(bg).composite([{ input: face, left: 740, top: 125 }, { input: ogLogo, left: 62, top: 58 }]).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  const name = `og-${crypto.createHash('md5').update(og).digest('hex').slice(0, 8)}.jpg`;
  await write(name, og);
  OG_URL = `${ORIGIN}/${name}`;
}

async function main() {
  const t0 = Date.now();
  validate();
  await fs.mkdir(OUT, { recursive: true });
  for (const e of await fs.readdir(OUT)) if (e !== 'img') await fs.rm(path.join(OUT, e), { recursive: true, force: true });

  for (const k of [DESIGN.live, DESIGN.preview].filter(Boolean)) if (!DESIGNS[k]) throw new Error(`data/site.json → design: unknown design "${k}" (available: ${Object.keys(DESIGNS).join(', ')})`);
  if (DESIGN.preview === DESIGN.live) DESIGN.preview = null;
  const js = (await fs.readFile(path.join(ROOT, 'src', 'app.js'), 'utf8')).replace('__WA__', B.whatsapp);
  const h = (s) => crypto.createHash('md5').update(s).digest('hex').slice(0, 8);
  JS_URL = `/assets/app.${h(js)}.js`;
  await write(JS_URL, js);
  const CSS = {};
  for (const k of [DESIGN.live, DESIGN.preview].filter(Boolean)) {
    const css = (await Promise.all(DESIGNS[k].map((n) => fs.readFile(path.join(ROOT, 'src', n), 'utf8')))).join('\n');
    CSS[k] = `/assets/style-${k}.${h(css)}.css`;
    await write(CSS[k], css);
  }
  LOGO = await img('site/logo.png', [96, 192]);
  PORTRAIT = await img('site/dani.jpg', [240, 480, 720]);
  await brandAssets();

  // the same pages for each design; the preview lives under /<name>/ with its internal links rewritten
  const buildPages = async (design, base) => {
    CUR_DESIGN = design; PREVIEW = !!base; CSS_URL = CSS[design];
    const prefix = (html) => (base ? html.replace(/(href|action)="\/(?!\/|assets\/|img\/|favicon|icon-|apple-touch|site\.webmanifest|og-)/g, `$1="/${base}/`) : html);
    const put = async (rel, html) => write((base ? base + '/' : '') + rel, prefix(html));
    const urls = ['/'];
    await put('index.html', await pageHome());
    for (const s of SERVICES) { await put(`services/${s.slug}/index.html`, pageService(s)); urls.push(`/services/${s.slug}/`); }
    for (const b of BRANDS) { await put(`brands/${b.slug}/index.html`, pageBrand(b)); urls.push(`/brands/${b.slug}/`); }
    await put('guides/index.html', pageGuides()); urls.push('/guides/');
    for (const g of GUIDES) { await put(`guides/${g.slug}/index.html`, pageGuide(g)); urls.push(`/guides/${g.slug}/`); }
    if (anyPrice()) { await put('prices/index.html', pagePrices()); urls.push('/prices/'); }
    await put('accessibility/index.html', pageAccessibility()); urls.push('/accessibility/');
    if (!base) await put('404.html', page404());
    return urls;
  };
  const urls = await buildPages(DESIGN.live, '');
  if (DESIGN.preview) await buildPages(DESIGN.preview, DESIGN.preview);
  CUR_DESIGN = DESIGN.live; PREVIEW = false;

  const today = new Date().toISOString().slice(0, 10);
  await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${ORIGIN}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  await write('site.webmanifest', JSON.stringify({ name: `${B.name} — ${B.role}`, short_name: B.name, lang: 'he', dir: 'rtl', start_url: '/', display: 'standalone', theme_color: '#050C1C', background_color: '#050C1C', icons: [{ src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon-192.png', sizes: '192x192', type: 'image/png' }] }, null, 2));
  await write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);

  let removed = 0;
  for (const f of await fs.readdir(path.join(OUT, 'img'))) if (!imgGenerated.has(f)) { await fs.rm(path.join(OUT, 'img', f)); removed++; }
  console.log(`Built ${urls.length} pages × ${DESIGN.preview ? 2 : 1} designs (live: ${DESIGN.live}${DESIGN.preview ? `, preview: /${DESIGN.preview}/` : ''}; ${SERVICES.length} repairs, ${BRANDS.length} brands, ${GUIDES.length} guides, ${REVIEWS.length} reviews) in ${((Date.now() - t0) / 1000).toFixed(1)}s → dist/${removed ? ` (removed ${removed} unused images)` : ''}`);
  for (const w of warnings) console.warn('⚠ ' + w);
}
main().catch((e) => { console.error('\n✖ ' + e.message + '\n'); process.exit(1); });
