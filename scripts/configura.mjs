// Configura l'agente dal CV e dalle preferenze caricate dall'app (GitHub Actions).
// Legge profilo/cv.pdf e profilo/preferenze.json, fa riscrivere a Claude MASTER_PROMPT.md,
// profilo-app.json e profilo/riepilogo.md seguendo CONFIGURA.md, poi controlla il risultato.
// Esito in state/config_run.json (l'app lo mostra).
//
// Uso (in .github/workflows/configura.yml):  node scripts/configura.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, P, readJSON, writeJSON, todayRome, runClaude } from './lib.mjs';

const FILES = ['MASTER_PROMPT.md', 'profilo-app.json', path.join('profilo', 'riepilogo.md')];
const backup = Object.fromEntries(FILES.map((f) => {
  const p = path.join(ROOT, f);
  return [f, fs.existsSync(p) ? fs.readFileSync(p) : null];
}));
const restore = () => {
  for (const [f, buf] of Object.entries(backup)) {
    const p = path.join(ROOT, f);
    if (buf) fs.writeFileSync(p, buf); else fs.rmSync(p, { force: true });
  }
};
const finish = (ok, error) => {
  writeJSON(path.join(P.state, 'config_run.json'), { data: todayRome(), at: new Date().toISOString(), ok, error: ok ? null : error });
  console.log(ok ? 'Profilo configurato.' : `ERRORE: ${error}`);
  process.exit(ok ? 0 : 1);
};

const hasCV = fs.existsSync(path.join(P.profilo, 'cv.pdf'));
const prefs = readJSON(path.join(P.profilo, 'preferenze.json'), null);
if (!hasCV && !prefs) finish(false, "Carica il CV o compila le preferenze dall'app");
if (!process.env.CLAUDE_CODE_OAUTH_TOKEN && !process.env.ANTHROPIC_API_KEY && !process.env.STAGE_RADAR_LOCAL) {
  finish(false, 'Manca il codice di Claude: aggiungi il segreto CLAUDE_CODE_OAUTH_TOKEN nel repository');
}

const res = await runClaude(
  `Data di oggi: ${todayRome()}. Leggi il file CONFIGURA.md in questa cartella ed esegui le istruzioni per Claude. Non fare domande: nessuno può risponderti, usa CV e preferenze.`,
  {
    tools: 'Read,Write,Edit',
    allowed: 'Read(./**),Edit(./MASTER_PROMPT.md),Edit(./profilo-app.json),Edit(./profilo/riepilogo.md)',
    disallowed: 'Read(./.git/**),Read(./push/**),Edit(./scripts/**),Edit(./.github/**),Edit(./state/**),Edit(./app-data/**),Edit(./push/**)',
    timeoutMin: 15,
  },
);
fs.mkdirSync(P.logs, { recursive: true });
fs.writeFileSync(path.join(P.logs, `configura-${todayRome()}.txt`), res.out, 'utf8');

// Le sezioni 2, 7, 9, 9-bis, 10 e 11 (fonti, formato dei dati, contratto di output) non
// devono cambiare: rimettiamo quelle originali, qualunque cosa abbia scritto Claude.
const PROTECTED = new Set(['2', '7', '9', '9-bis', '10', '11']);
const secKey = (s) => { const m = s.match(/^## (\d+(?:-bis|-ter)?)[.\s]/); return m ? m[1] : null; };
const mpPath = path.join(ROOT, 'MASTER_PROMPT.md');
if (backup['MASTER_PROMPT.md'] && fs.existsSync(mpPath)) {
  const orig = new Map(backup['MASTER_PROMPT.md'].toString('utf8').split(/\n(?=## )/).map((s) => [secKey(s), s]));
  const parts = fs.readFileSync(mpPath, 'utf8').split(/\n(?=## )/);
  const seen = new Set();
  const merged = parts.map((s) => {
    const k = secKey(s);
    if (k && PROTECTED.has(k) && orig.has(k)) { seen.add(k); return orig.get(k); }
    return s;
  });
  for (const k of PROTECTED) if (orig.has(k) && !seen.has(k)) console.log(`Attenzione: sezione ${k} mancante nel nuovo prompt.`);
  fs.writeFileSync(mpPath, merged.join('\n'), 'utf8');
}

// Controlli: il prompt è stato riscritto e ha ancora la struttura che serve agli script.
const problems = [];
if (res.code !== 0) problems.push(/usage limit|rate limit/i.test(res.out) ? 'limite di utilizzo di Claude raggiunto, riprova più tardi' : 'Claude ha terminato con un errore');
const mp = fs.existsSync(path.join(ROOT, 'MASTER_PROMPT.md')) ? fs.readFileSync(path.join(ROOT, 'MASTER_PROMPT.md'), 'utf8') : '';
if (mp.includes('MODELLO DA CONFIGURARE')) problems.push('il profilo non è stato riscritto');
for (const h of ['## 0. ', '## 3. ', '## 7. ', '## 11. ']) if (!mp.includes(h)) problems.push(`manca la sezione "${h.trim()}"`);
try { JSON.parse(fs.readFileSync(path.join(ROOT, 'profilo-app.json'), 'utf8')); } catch { problems.push('profilo-app.json non valido'); }
if (problems.length) {
  restore();
  finish(false, `Configurazione non riuscita: ${problems.join('; ')}`);
}
finish(true);
