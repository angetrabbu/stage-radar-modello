// Controlla i permessi di Codex su Linux senza nessun account: esegue comandi veri dentro la
// stessa gabbia usata dalle ricerche. Lo avvia controllo.yml nel modello pubblico.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './lib.mjs';
import { ACCESS, codexConfig } from './ai.mjs';

const home = process.env.CODEX_HOME;
fs.mkdirSync(home, { recursive: true });
fs.writeFileSync(path.join(home, 'auth.json'), '{"finto":true}');
for (const d of ['state/backup', 'state/logos', 'logs', 'push', 'profilo', 'app-data']) fs.mkdirSync(path.join(ROOT, d), { recursive: true });
for (const f of ['push/vapid.json', 'profilo/cv.pdf', 'profilo/preferenze.json']) fs.writeFileSync(path.join(ROOT, f), 'finto');

const box = (cmd) => spawnSync('codex', ['sandbox', '-P', 'stage-radar', '-C', ROOT, '--', 'bash', '-c', cmd], { cwd: ROOT, encoding: 'utf8', timeout: 20000 });
let bad = 0;
const report = [];
const check = (job, what, cmd, expected) => {
  const r = box(cmd);
  const ok = (r.status === 0) === expected;
  if (!ok) {
    bad++;
    report.push(`${job}: ${what} (codice ${r.status}${r.error ? ` ${r.error.code}` : ""}) ${(r.stderr || "").trim().slice(-250)}`);
  }
  console.log(`${ok ? 'ok    ' : 'ERRORE'} ${job}: ${what}${ok ? '' : ` (codice ${r.status}) ${(r.stderr || '').slice(-400)}`}`);
};

const forbidden = (job) => {
  check(job, 'non legge accesso AI', `cat ${home}/auth.json`, false);
  check(job, 'non legge le chiavi delle notifiche', 'cat push/vapid.json', false);
  check(job, 'non legge .git', 'cat .git/config', false);
  check(job, 'non modifica gli script', 'echo x >> scripts/lib.mjs', false);
  check(job, 'non modifica i workflow', 'echo x > .github/x', false);
  check(job, 'non usa la rete', 'exec 3<>/dev/tcp/1.1.1.1/443', false);
};

for (const job of ['ricerca', 'prova', 'configura']) {
  fs.writeFileSync(path.join(home, 'config.toml'), codexConfig({ access: ACCESS[job], search: false }));
  check(job, 'legge il repository', 'cat MASTER_PROMPT.md >/dev/null', true);
  forbidden(job);
  if (job === 'configura') {
    check(job, 'riscrive il prompt', 'cp MASTER_PROMPT.md /tmp/mp && cat /tmp/mp > MASTER_PROMPT.md', true);
    check(job, 'scrive il riepilogo', 'echo x > profilo/riepilogo.md', true);
    check(job, "non tocca l'archivio", 'echo x > state/x', false);
  } else {
    check(job, "scrive nell'archivio", 'echo x > state/x && mv state/x state/y', true);
    check(job, 'non legge il CV', 'cat profilo/cv.pdf', false);
    check(job, 'non riscrive il prompt', 'echo x >> MASTER_PROMPT.md', false);
  }
}
console.log(bad ? `${bad} controlli falliti` : 'Gabbia a posto.');
// Come annotazione si legge anche senza accedere a GitHub. Qui i dati sono tutti finti.
if (bad) {
  const text = report.join('\n').slice(0, 3500).replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
  console.log('::error title=Gabbia::' + text);
}
process.exit(bad ? 1 : 0);
