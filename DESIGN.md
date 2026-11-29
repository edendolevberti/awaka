# Dani Awaka — Design System (MASTER)

Built from the **ui-ux-pro-max** skill data: product rows *Home Services (repair)* and *Hyperlocal Services*, style rows *Dark Mode (OLED)* (midnight blue + electric accents) and *Bento Box Grid*, and the landing pattern *Conversion-Optimized + Trust*. Then adapted, at the owner's request, to the EDV look: a dark site with a neon glow, here dark navy with electric cyan.

## Must-haves from the skill (and where they are)
- **Emergency contact always visible:** WhatsApp and call in the header, a sticky bottom bar on mobile, and a floating button on desktop.
- **Certifications display:** the course card in "על דני".
- **Price transparency:** a "מחיר לפי דגם" or "החל מ־₪" chip on every repair, and a price table on every brand page. `/prices/` is built as soon as there is a price.
- **Map + reviews (hyperlocal):** a map, Waze and Google Maps links in the contact section. Reviews appear once real ones are added.
- **Anti-patterns avoided:** hidden contact info, no certifications, hidden reviews, and fake reviews (none are generated).

## Page pattern
Hero (x-ray phone + technician card) → brand marquee → 4 trust pillars → repairs bento (2 / 3 / 4) → **symptom checker** → process → CTA band → brands → part grades (Original / OLED / LCD) → lab tools → about + course → reviews (only when present) → guides → FAQ → contact + quote form.
Inner pages: `/services/<slug>/`, `/brands/<slug>/`, `/guides/`, `/guides/<slug>/`, `/prices/` (once prices exist), `/accessibility/`.

## Tokens
| Token | Value | Use |
|---|---|---|
| `--bg` / `--bg-2` | `#050C1C` / `#071229` | Page background, tinted sections |
| `--surface` / `--surface-2` | `#0B1A36` / `#102347` | Cards, inputs |
| `--line` / `--line-2` | `#1A2E58` / `#284277` | Borders |
| `--text` / `--text-2` | `#EEF4FF` / `#D3DEF3` | Text (≈17:1) |
| `--muted` | `#A3B3D1` | Secondary text (≈8:1 on surface) |
| `--cyan` | `#2EE6FF` | CTAs, highlights, glow. Text on it is `--cyan-ink` `#00141C` |
| `--blue` | `#3D7BFF` | Battery / tips accents |
| `--amber` | `#FFC94D` | Course, warnings, stars |
| `--danger` | `#FF6B7D` | Urgent symptoms (swollen battery, water) |

## Typography
Rubik 600–800 for headings and Google Sans 400–700 for body (the same pairing as EDV). Base 16px, line height 1.65, fluid headings with `clamp()`.

## Rules applied (skill priority order)
1. Accessibility: AA contrast, focus rings, skip link, ARIA tabs for the checker (arrow keys, Home/End), labelled icon buttons, accessibility menu and statement (ת"י 5568).
2. Touch: targets ≥ 44px, mobile action bar with 50px buttons.
3. Performance: static HTML, no framework, one responsive WebP portrait, hashed CSS/JS with immutable caching, lazy map iframe.
4. Layout: mobile-first, RTL logical properties, no horizontal scroll (checked at 375px).
5. Motion: scan beam and blinking points in SMIL (inside the SVG, so they also run on iPhone Safari), floating callouts, a marquee and reveals of 200–600ms. No CSS filter on animated SVG (WebKit stops repainting), and `-webkit-backdrop-filter` everywhere. The "עצירת אנימציות" toggle stops everything, including SVG and video.
6. SEO: LocalBusiness + Service + FAQPage + Article + Breadcrumb JSON-LD, one page per repair and brand ("<repair> ביבנה"), sitemap, generated OG image.
