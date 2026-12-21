// Configura l'agente dal CV e dalle preferenze caricate dall'app (GitHub Actions).
// Legge profilo/cv.pdf e profilo/preferenze.json, fa riscrivere all'AI collegato MASTER_PROMPT.md,
// profilo-app.json e profilo/riepilogo.md seguendo CONFIGURA.md, poi controlla il risultato.
// Esito in state/config_run.json (l'app lo mostra).
//
// Uso (in .github/workflows/configura.yml):  node scripts/configura.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, P, readJSON, writeJSON, todayRome } from './lib.mjs';
import { aiEngine, aiError, runAI, ACCESS, NO_AI } from './ai.mjs';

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
const engine = aiEngine();
if (!engine) finish(false, NO_AI);

// Codex non legge i PDF: gli diamo il testo del CV, o le pagine come immagini se è una scansione.
const CV_TXT = path.join(P.profilo, 'cv.txt');
const cvImages = [];
let cvNote = '';
if (engine === 'codex' && hasCV) {
  const pdf = path.join(P.profilo, 'cv.pdf');
  spawnSync('pdftotext', ['-layout', pdf, CV_TXT], { stdio: 'inherit' });
  const text = fs.existsSync(CV_TXT) ? fs.readFileSync(CV_TXT, 'utf8') : '';
  if (text.replace(/\s/g, '').length > 200) cvNote = ' Il testo del CV è in profilo/cv.txt: leggi quello al posto del PDF.';
  else {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-'));
    spawnSync('pdftoppm', ['-r', '110', '-png', '-l', '4', pdf, path.join(dir, 'cv')], { stdio: 'inherit' });
    cvImages.push(...fs.readdirSync(dir).sort().map((f) => path.join(dir, f)));
    if (!cvImages.length) { fs.rmSync(CV_TXT, { force: true }); finish(false, 'Non riesco a leggere il CV: ricaricalo in PDF dall\'app'); }
    cvNote = ' Le pagine del CV sono le immagini allegate.';
  }
}
fs.mkdirSync(P.profilo, { recursive: true });

// Oltre ai tre file previsti non deve cambiare niente: fotografiamo la cartella principale e
// profilo/, le uniche dove Codex può scrivere, e dopo rimettiamo tutto com'era.
const snapshot = ['.', 'profilo'].map((dir) => [dir, new Map(fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
  .map((e) => [e.name, e.isFile() ? fs.readFileSync(path.join(ROOT, dir, e.name)) : null]))]);
const undoExtras = () => {
  for (const [dir, before] of snapshot) {
    const at = (n) => path.join(ROOT, dir, n);
    for (const n of fs.readdirSync(path.join(ROOT, dir))) {
      if (!before.has(n) && !FILES.includes(path.join(dir, n))) fs.rmSync(at(n), { recursive: true, force: true });
    }
    for (const [n, buf] of before) {
      if (!buf || FILES.includes(path.join(dir, n))) continue;
      if (!fs.existsSync(at(n)) || !fs.statSync(at(n)).isFile() || !fs.readFileSync(at(n)).equals(buf)) {
        fs.rmSync(at(n), { recursive: true, force: true });
        fs.writeFileSync(at(n), buf);
      }
    }
  }
};

const res = await runAI(
  engine,
  `Data di oggi: ${todayRome()}. Leggi il file CONFIGURA.md in questa cartella ed esegui le istruzioni per Claude. Non fare domande: nessuno può risponderti, usa CV e preferenze.${cvNote}`,
  {
    claude: {
      tools: 'Read,Write,Edit',
      allowed: 'Read(./**),Edit(./MASTER_PROMPT.md),Edit(./profilo-app.json),Edit(./profilo/riepilogo.md)',
      disallowed: 'Read(./.git/**),Read(./push/**),Edit(./scripts/**),Edit(./.github/**),Edit(./state/**),Edit(./app-data/**),Edit(./push/**)',
    },
    codex: {
      search: false,
      images: cvImages,
      access: ACCESS.configura,
    },
    timeoutMin: 15,
  },
);
undoExtras();
fs.rmSync(CV_TXT, { force: true });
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
if (res.code !== 0) problems.push(aiError(engine, res.out));
const mp = fs.existsSync(path.join(ROOT, 'MASTER_PROMPT.md')) ? fs.readFileSync(path.join(ROOT, 'MASTER_PROMPT.md'), 'utf8') : '';
if (mp.includes('MODELLO DA CONFIGURARE')) problems.push('il profilo non è stato riscritto');
for (const h of ['## 0. ', '## 3. ', '## 7. ', '## 11. ']) if (!mp.includes(h)) problems.push(`manca la sezione "${h.trim()}"`);
try { JSON.parse(fs.readFileSync(path.join(ROOT, 'profilo-app.json'), 'utf8')); } catch { problems.push('profilo-app.json non valido'); }
if (problems.length) {
  restore();
  finish(false, `Configurazione non riuscita: ${problems.join('; ')}`);
}
finish(true);
