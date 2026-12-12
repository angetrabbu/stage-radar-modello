// Ricerca giornaliera su GitHub Actions (al posto di run.ps1 sul PC).
// 1) Claude cerca e aggiorna state/  2) controllo validità  3) loghi
// 4) dati per l'app in app-data/ (repository privato)  5) notifica push.
//
// Uso (in .github/workflows/ricerca.yml):  node scripts/run-cloud.mjs
// Serve il segreto CLAUDE_CODE_OAUTH_TOKEN (claude setup-token).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, P, todayRome, runClaude } from './lib.mjs';

const today = todayRome();
const log = (m) => console.log(`${new Date().toISOString().slice(11, 19)} ${m}`);
const node = (script, args = []) => spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { cwd: ROOT, stdio: 'inherit' }).status;
for (const d of [P.state, path.join(P.state, 'backup'), P.logs, P.appData]) fs.mkdirSync(d, { recursive: true });

let failed = null;
const prompt = fs.readFileSync(path.join(ROOT, 'MASTER_PROMPT.md'), 'utf8');
if (prompt.includes('MODELLO DA CONFIGURARE')) {
  // Account nuovo: niente dati, così l'app mostra la schermata di benvenuto con "Carica il CV".
  log("Profilo non ancora configurato: carica il CV dall'app. Nessuna ricerca.");
  process.exit(0);
}
if (!process.env.CLAUDE_CODE_OAUTH_TOKEN && !process.env.ANTHROPIC_API_KEY && !process.env.STAGE_RADAR_LOCAL) {
  failed = "Nessun AI collegato: nell'app vai su ⚙️ → Il tuo AI";
}

if (!failed) {
  const FILES = ['opportunities.json', 'companies.json', 'sources.json'];
  for (const f of FILES) {
    const src = path.join(P.state, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(P.state, 'backup', f));
  }
  log('Avvio ricerca con Claude...');
  const res = await runClaude(
    `Data di oggi: ${today} (Europe/Rome). Leggi il file MASTER_PROMPT.md in questa cartella ed esegui integralmente la procedura giornaliera che descrive, rispettando budget e contratto di output (sezione 11). Scrivi solo nei file indicati lì.`,
    {
      tools: 'WebSearch,WebFetch,Read,Write,Edit',
      // Lettura nella cartella, scrittura solo in state/ e logs/. Mai .git/, push/ o il CV.
      allowed: 'WebSearch,WebFetch,Read(./**),Edit(./state/**),Edit(./logs/**)',
      disallowed: 'Read(./.git/**),Read(./push/**),Read(./profilo/**),Edit(./state/backup/**),Edit(./state/logos/**),Edit(./scripts/**),Edit(./app-data/**),Edit(./push/**),Edit(./.github/**),Edit(./MASTER_PROMPT.md)',
      timeoutMin: 45,
    },
  );
  fs.writeFileSync(path.join(P.logs, `claude-${today}.txt`), res.out, 'utf8');
  log(`Ricerca terminata (codice ${res.code}).`);
  if (res.code !== 0) failed = /credit balance/i.test(res.out)
    ? 'Credito API Anthropic esaurito: ricaricalo su console.anthropic.com'
    : /usage limit|rate limit|limit reached/i.test(res.out)
    ? 'Limite di utilizzo di Claude raggiunto: riprova più tardi'
    : /authenticat|invalid.*token|401/i.test(res.out)
      ? "Codice dell'AI non valido o scaduto: aggiornalo in ⚙️ → Il tuo AI"
      : 'Claude ha terminato con un errore';

  if (node('validate.mjs') !== 0) {
    failed = failed || 'archivio non valido, ripristinato quello precedente';
    for (const f of FILES) {
      const bak = path.join(P.state, 'backup', f);
      if (fs.existsSync(bak)) fs.copyFileSync(bak, path.join(P.state, f));
    }
    log('Stato non valido: ripristinato il backup.');
  }
  node('fetch-logos.mjs');
}

if (failed) log(`ATTENZIONE: ${failed}`);
node('publish.mjs', ['--plain', ...(failed ? ['--failed', failed] : [])]);
node('notify.mjs', ['--vapid', 'push/vapid.json', '--subs', 'push/subscriptions.json']);
log('Fine.');
