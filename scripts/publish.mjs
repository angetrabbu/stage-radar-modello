// Legge l'archivio dell'agente e scrive i dati CIFRATI per l'app:
//   site/data.enc.json   opportunità + profili aziende + esito ricerca
//   site/logos.enc.json  loghi (riscritto solo quando cambiano)
// e il riepilogo in chiaro per la notifica (state/summary.json, privato).
//
// Uso:  node scripts/publish.mjs
// Dev:  node scripts/publish.mjs --state dev/sample-opportunities.json --companies dev/sample-companies.json
//         --last-run dev/sample-last-run.json --logos-dir dev/logos --out dev/data.enc.json
//         --logos-out dev/logos.enc.json --pass dev/passphrase.txt --summary dev/summary.json
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  P, ROOT, readJSON, writeJSON, readText, todayRome, daysBetween, parseArgs, encryptJSON, cleanDomain, normalizeTipo,
} from './lib.mjs';

const args = parseArgs();
const abs = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));

const stateFile = abs(args.state || 'state/opportunities.json');
const companiesFile = abs(args.companies || 'state/companies.json');
const lastRunFile = abs(args['last-run'] || 'state/last_run.json');
const logosDir = abs(args['logos-dir'] || 'state/logos');
// --plain: dati in chiaro per l'app in un repository PRIVATO (GitHub Actions): app-data/.
const plain = !!args.plain;
const outFile = abs(args.out || (plain ? 'app-data/data.json' : 'site/data.enc.json'));
const logosOut = abs(args['logos-out'] || path.join(path.dirname(outFile), plain ? 'logos.json' : 'logos.enc.json'));
const passFile = abs(args.pass || 'secrets/passphrase.txt');
const summaryFile = abs(args.summary || 'state/summary.json');
const today = args.today || todayRome();
const failReason = typeof args.failed === 'string' ? args.failed : null;

// Protezione: niente in chiaro dentro la cartella pubblicata.
for (const f of [summaryFile, path.join(logosDir, 'x')]) {
  if (path.resolve(f).startsWith(path.resolve(P.site))) {
    console.error(`ERRORE: ${f} non può stare dentro site/ (è in chiaro).`);
    process.exit(2);
  }
}

const all = readJSON(stateFile, []);
if (!Array.isArray(all)) {
  console.error(`ERRORE: ${stateFile} non contiene un array.`);
  process.exit(1);
}
const companies = readJSON(companiesFile, {});
const lastRun = readJSON(lastRunFile, null);
const isISO = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// Normalizza: tipo, dominio pulito, scadute marcate come tali (solo nei dati pubblicati).
const items = all
  .filter((o) => o && o.stato !== 'sotto_soglia')
  .map((o) => {
    const item = { ...o, tipo: normalizeTipo(o), dominio: cleanDomain(o.dominio) };
    if (item.settore === 'evento') item.settore = null;
    if (item.stato === 'aperta' && isISO(item.scadenza) && daysBetween(today, item.scadenza) < 0) item.stato = 'scaduta';
    return item;
  });

const open = items.filter((o) => o.stato === 'aperta');
const fresh = open.filter((o) => o.prima_vista === today).sort((a, b) => (b.punteggio || 0) - (a.punteggio || 0));
const withDays = open
  .filter((o) => isISO(o.scadenza))
  .map((o) => ({ o, days: daysBetween(today, o.scadenza) }))
  .filter((x) => x.days >= 0)
  .sort((a, b) => a.days - b.days);
const due7 = withDays.filter((x) => x.days <= 7);
const updated = open.filter((o) => o.ultimo_aggiornamento && o.ultimo_aggiornamento.data === today);

const runOk = !failReason && !!lastRun && lastRun.data === today && lastRun.completata !== false;
let runError = failReason;
if (!runError && (!lastRun || lastRun.data !== today)) runError = "L'agente non ha registrato l'esecuzione di oggi";
if (!runError && lastRun && lastRun.completata === false) runError = (lastRun.errori && lastRun.errori[0]) || 'Ricerca interrotta a metà';

const passphrase = plain ? '' : readText(passFile);
if (!plain && (!passphrase || passphrase.length < 12)) {
  console.error('ERRORE: passphrase mancante o troppo corta. Esegui prima: node scripts/setup.mjs');
  process.exit(1);
}

// --- Profili aziende (solo quelli che servono) ----------------------------------
const usedNames = new Set(items.map((o) => o.azienda));
const companiesOut = {};
for (const [name, c] of Object.entries(companies || {})) {
  if (usedNames.has(name) && c && typeof c === 'object') companiesOut[name] = { ...c, dominio: cleanDomain(c.dominio) };
}

// --- Dati principali ---------------------------------------------------------------
const payload = {
  v: 2,
  generated_at: new Date().toISOString(),
  date: today,
  run: { ok: runOk, error: runOk ? null : runError, ...(lastRun && lastRun.data === today ? lastRun : {}) },
  items,
  companies: companiesOut,
  // Nomi dei settori e testi delle sezioni nell'app (facoltativo).
  profile: readJSON(abs(args.profile || 'profilo-app.json'), null),
};
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(plain ? payload : await encryptJSON(payload, passphrase)) + '\n', 'utf8');

// --- Loghi: cifrati a parte, riscritti solo se cambiano ---------------------------
const logoIndex = readJSON(path.join(logosDir, '_index.json'), {});
const neededDomains = new Set([
  ...items.map((o) => o.dominio),
  ...Object.values(companiesOut).map((c) => c.dominio),
].filter(Boolean));
const logos = {};
for (const d of [...neededDomains].sort()) {
  const e = logoIndex[d];
  if (!e || !e.file) continue;
  const f = path.join(logosDir, e.file);
  if (!fs.existsSync(f)) continue;
  logos[d] = `data:${e.mime};base64,${fs.readFileSync(f).toString('base64')}`;
}
const logosPlain = JSON.stringify({ v: 1, logos });
const hash = crypto.createHash('sha256').update(logosPlain + passphrase).digest('hex');
const hashFile = path.join(logosDir, plain ? '_published-plain.sha256' : '_published.sha256');
const prevHash = fs.existsSync(hashFile) ? fs.readFileSync(hashFile, 'utf8').trim() : '';
if (hash !== prevHash || !fs.existsSync(logosOut)) {
  fs.mkdirSync(path.dirname(logosOut), { recursive: true });
  fs.writeFileSync(logosOut, (plain ? logosPlain : JSON.stringify(await encryptJSON(JSON.parse(logosPlain), passphrase))) + '\n', 'utf8');
  fs.mkdirSync(logosDir, { recursive: true });
  fs.writeFileSync(hashFile, hash + '\n', 'utf8');
  console.log(`Loghi pubblicati: ${Object.keys(logos).length}.`);
}

// --- Riepilogo per la notifica ----------------------------------------------------
const summary = {
  date: today,
  ok: runOk,
  error: runOk ? null : runError,
  n_new: fresh.length,
  n_new_by_tipo: fresh.reduce((acc, o) => ({ ...acc, [o.tipo]: (acc[o.tipo] || 0) + 1 }), {}),
  n_due7: due7.length,
  n_open: open.length,
  n_updated: updated.length,
  top_new: fresh.slice(0, 3).map((o) => `${o.azienda}${o.sede ? ` (${String(o.sede).split(',')[0]})` : ''}`),
  next_deadline: withDays[0] ? { azienda: withDays[0].o.azienda, days: withDays[0].days } : null,
};
writeJSON(summaryFile, summary);

console.log(
  `Pubblicato ${path.relative(ROOT, outFile)}: ${items.length} voci (${open.length} aperte, ${fresh.length} nuove, ${due7.length} in scadenza ≤7gg), ${Object.keys(companiesOut).length} profili aziende. Esito ricerca: ${runOk ? 'ok' : 'ERRORE - ' + runError}`,
);
