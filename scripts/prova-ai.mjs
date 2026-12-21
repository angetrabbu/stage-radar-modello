// Prova dell'AI appena collegato dall'app: una ricerca web e la scrittura di un file, circa un
// minuto. Così un codice sbagliato si scopre subito e non alla ricerca del mattino.
// Esito in state/ai_test.json (l'app lo mostra).
import fs from 'node:fs';
import path from 'node:path';
import { P, writeJSON } from './lib.mjs';
import { aiEngine, aiName, aiError, runAI, ACCESS, NO_AI } from './ai.mjs';

const FILE = path.join(P.state, 'prova_ai.txt');
fs.mkdirSync(P.state, { recursive: true });
fs.rmSync(FILE, { force: true });
const engine = aiEngine();
let error = engine ? null : NO_AI;
if (engine) {
  const res = await runAI(
    engine,
    "Fai una sola ricerca web: \"summer internship 2027 Milano\". Poi scrivi nel file state/prova_ai.txt una riga con l'indirizzo web completo (https://...) di uno dei risultati. Nient'altro.",
    {
      claude: { tools: 'WebSearch,Read,Write', allowed: 'WebSearch,Edit(./state/**)', disallowed: 'Read(./.git/**),Read(./push/**),Read(./profilo/**)' },
      codex: { search: true, access: ACCESS.prova },
      timeoutMin: 6,
    },
  );
  console.log(res.out.slice(-6000));
  const wrote = fs.existsSync(FILE) && /https?:\/\//.test(fs.readFileSync(FILE, 'utf8'));
  if (res.code !== 0) error = aiError(engine, res.out);
  else if (!wrote) error = `${aiName(engine)} risponde, ma non è riuscito a cercare sul web o a salvare il risultato`;
}
fs.rmSync(FILE, { force: true });
writeJSON(path.join(P.state, 'ai_test.json'), { at: new Date().toISOString(), ai: engine, ok: !error, error });
console.log(error ? `ERRORE: ${error}` : `${aiName(engine)} funziona.`);
process.exit(error ? 1 : 0);
