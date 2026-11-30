# דני אווקה — מעבדת תיקוני סלולר ביבנה (awaka.vercel.app)

A static site generated from JSON files and deployed to Vercel (`npm run build` → `dist/`).

```
data/site.json      ← phone, address, hours, hero texts, trust pillars, lab tools, part grades, about, course, contact
data/services.json  ← the repairs catalog (one page per repair)
data/brands.json    ← brands (one page per brand) + per-brand prices
data/symptoms.json  ← the "מה קרה לטלפון?" checker
data/guides.json    ← professional guides (one page per guide)
data/faq.json       ← home page FAQ
data/reviews.json   ← real customer reviews (section hidden while empty)
media/site/         ← brand media: logo.png (neon), dani.jpg (square face), dani-portrait.jpg (4:5),
                      cert.jpg (ID blurred), lab.mp4 + lab-poster.jpg — all made by tools/media.mjs
src/                ← design: style.css, app.js, icons.mjs
build.mjs           ← generator → dist/
```

## Build & preview
```bash
npm install
node build.mjs            # validates the data and builds dist/ (prints ⚠ for missing info)
node tools/serve.mjs 4330 # preview on http://localhost:4330
```
The build stops with a clear message if something is wrong (missing comma, unknown icon, duplicate slug, unknown service).

## Editing — the common tasks

**Prices** — two levels, both optional:
- `services.json → priceFrom`: one "starting from" price for the repair, e.g. `"priceFrom": 249`.
- `brands.json → prices`: per-brand prices, e.g. `"prices": { "screen": 390, "battery": 249 }` (keys are service slugs: `screen, battery, charging-port, water-damage, board-repair, back-glass, camera, audio, data-recovery`).
- `null` (or no price) shows "מחיר לפי דגם". The `/prices/` page and its menu item appear automatically once at least one price exists.

**Address & hours** (`site.json → business`):
```json
"address": "רחוב הדוגמה 12",
"mapQuery": "רחוב הדוגמה 12, יבנה",
"hours": [
  { "days": "א׳–ה׳", "time": "10:00–20:00", "schema": "Su-Th 10:00-20:00" },
  { "days": "ו׳", "time": "09:00–14:00", "schema": "Fr 09:00-14:00" }
]
```

**A repair** (`services.json`): `slug` (the URL, a-z/0-9/-), `name`, `short`, `icon`, `priceFrom`, `duration`, `featured` (first in the grid), `intro`, `symptoms[]`, `includes[]`, `notes[{title,text}]`, `faq[{q,a}]`, `hidden: true` to remove it without deleting.

**A review** (`reviews.json`): `{ "name": "משה כ.", "text": "...", "stars": 5, "device": "iPhone 13", "source": "Google" }`. Real reviews only.

**Social links** (`site.json → business.social`): instagram / facebook / tiktok. An empty string hides the icon.

**Icons**: names come from `src/icons.mjs` (smartphone, battery, plug, droplet, cpu, layers, camera, volume, database, search, eye, clock, shield, microscope, flame, gauge, thermometer, alert, power, refresh, scale, list, award, bookOpen, info, wrench, zap, tag…).

## Media (logo, photos, certificate, lab video)
The originals live in `../media/` (outside the repo, not uploaded): `profile.jpg`, `logo.jpg`, `cert.jpg`, `labvideo.mp4`.
To replace one, overwrite the original and run `node tools/media.mjs` (needs ffmpeg for the video), then build.
- The logo is recolored to blue neon automatically and used in the header, footer, favicons and share image.
- The certificate's ID number is blurred at a fixed position. Check the result if you replace the certificate.
- The video plays muted, inline and only while on screen (required for iPhone autoplay).

**Hours** support a closed day (`{ "days": "שבת", "time": "סגור", "closed": true }`) and an "open now" badge, using `open` (0 = Sunday), `from` and `to`.

## Designs (v1 live, v2 preview)
Two designs are built from the same content and data:
- **v1** (`src/style.css`): the original neon design, live at https://awaka.vercel.app/
- **v2** (`src/style.css` + `src/style-v2.css`): the clean design, previewed at https://awaka.vercel.app/v2/ (noindex, not in Google)

Which one is live is set in `data/site.json → design`. To make v2 live:
```bash
npm run live:v2      # v2 at /, the old design kept at /v1/
git commit -am "Make v2 live" && git push
```
To go back: `npm run live:v1` and push. Design changes for v2 go only in `src/style-v2.css`.

## Deploy
Push to GitHub → Vercel builds automatically (`vercel.json`: build `npm run build`, output `dist`).
