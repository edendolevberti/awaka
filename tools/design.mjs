// Switch which design is live at the root.
//   node tools/design.mjs v2          → v2 at /, the old v1 kept at /v1/ (noindex)
//   node tools/design.mjs v2 --only   → v2 at /, no preview folder
//   node tools/design.mjs v1          → back to v1 at /, v2 at /v2/
// Then: node build.mjs && git commit -am "Switch design" && git push   (Vercel deploys automatically)
import fs from 'node:fs';
const [live, flag] = process.argv.slice(2);
if (!/^v\d+$/.test(live || '')) { console.error('Usage: node tools/design.mjs <v1|v2> [--only]'); process.exit(1); }
const file = 'data/site.json';
const site = JSON.parse(fs.readFileSync(file, 'utf8'));
const prev = site.design?.live || 'v1';
site.design = { live, preview: flag === '--only' ? null : (live === prev ? site.design?.preview ?? null : prev) };
fs.writeFileSync(file, JSON.stringify(site, null, 2) + '\n');
console.log(`design → live: ${site.design.live}${site.design.preview ? `, preview: /${site.design.preview}/` : ' (no preview)'}`);
