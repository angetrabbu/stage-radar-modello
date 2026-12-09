// Scarica (una volta per azienda) il logo dal sito ufficiale indicato in "dominio".
// Accetta solo PNG, JPEG o WebP verificati dai primi byte, mai SVG o altro.
// I file restano in state/logos/ (privato) e vengono poi cifrati da publish.mjs.
//
// Uso:  node scripts/fetch-logos.mjs [--state <file>] [--companies <file>] [--dir <cartella>] [--max 25]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON, writeJSON, parseArgs, todayRome, daysBetween, cleanDomain, sniffImage } from './lib.mjs';

const args = parseArgs();
const abs = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));
const stateFile = abs(args.state || 'state/opportunities.json');
const companiesFile = abs(args.companies || 'state/companies.json');
const dir = abs(args.dir || 'state/logos');
const maxPerRun = Number(args.max || 25);
const RETRY_DAYS = 14;
const MAX_BYTES = 300 * 1024;
const today = todayRome();

fs.mkdirSync(dir, { recursive: true });
const indexFile = path.join(dir, '_index.json');
const index = readJSON(indexFile, {});

async function get(url, accept) {
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; StageRadar/2.0; logo fetch)', Accept: accept },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!res.url.startsWith('https://')) throw new Error('non https');
  return res;
}

async function tryImage(url) {
  const res = await get(url, 'image/png,image/jpeg,image/webp;q=0.9');
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_BYTES) throw new Error('troppo grande');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('troppo grande');
  const kind = sniffImage(buf);
  if (!kind || !kind.ok) throw new Error('formato non accettato');
  return { buf, kind };
}

// Cerca nell'HTML della home i <link rel="apple-touch-icon"> o rel="icon" con un'immagine raster grande.
function iconLinks(html, baseUrl) {
  const out = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (tag.match(/\brel\s*=\s*["']([^"']+)["']/i) || [])[1] || '';
    if (!/apple-touch-icon|(^|\s)icon(\s|$)/i.test(rel)) continue;
    const href = (tag.match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1];
    if (!href || /\.svg(\?|$)/i.test(href) || href.startsWith('data:')) continue;
    const sizes = (tag.match(/\bsizes\s*=\s*["'](\d+)x\d+["']/i) || [])[1];
    try {
      const u = new URL(href, baseUrl);
      if (u.protocol === 'https:') out.push({ url: u.href, score: (/apple/i.test(rel) ? 1000 : 0) + Number(sizes || 0) });
    } catch { /* href non valido */ }
  }
  return out.sort((a, b) => b.score - a.score).map((x) => x.url);
}

async function fetchLogo(domain) {
  const candidates = [`https://${domain}/apple-touch-icon.png`, `https://www.${domain}/apple-touch-icon.png`];
  try {
    const res = await get(`https://www.${domain}/`, 'text/html');
    const html = (await res.text()).slice(0, 400000);
    candidates.unshift(...iconLinks(html, res.url));
  } catch { /* la home può bloccare: restano i tentativi diretti */ }
  for (const url of [...new Set(candidates)].slice(0, 6)) {
    try { return { ...(await tryImage(url)), url }; } catch { /* prova il successivo */ }
  }
  return null;
}

// Domini da coprire: profili aziende + voci dell'archivio.
const items = readJSON(stateFile, []);
const companies = readJSON(companiesFile, {});
const domains = new Set();
for (const c of Object.values(companies)) { const d = cleanDomain(c && c.dominio); if (d) domains.add(d); }
for (const o of Array.isArray(items) ? items : []) { const d = cleanDomain(o && o.dominio); if (d) domains.add(d); }

const todo = [...domains].filter((d) => {
  const e = index[d];
  if (!e) return true;
  if (e.file && fs.existsSync(path.join(dir, e.file))) return false;
  return !e.tried || daysBetween(e.tried, today) >= RETRY_DAYS;
});

let ok = 0;
let ko = 0;
for (const domain of todo.slice(0, maxPerRun)) {
  const r = await fetchLogo(domain);
  if (r) {
    const file = `${domain}.${r.kind.ext}`;
    fs.writeFileSync(path.join(dir, file), r.buf);
    index[domain] = { file, mime: r.kind.mime, source: r.url, tried: today };
    ok++;
  } else {
    index[domain] = { file: null, tried: today };
    ko++;
  }
}
writeJSON(indexFile, index);
console.log(`Loghi: ${ok} scaricati, ${ko} non trovati (riprovo tra ${RETRY_DAYS} giorni), ${Math.max(0, todo.length - maxPerRun)} rimandati. Totale in archivio: ${Object.values(index).filter((e) => e.file).length}.`);
