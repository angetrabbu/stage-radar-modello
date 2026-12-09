// Controlla che l'agente abbia lasciato file JSON validi. Exit 0 = ok, 1 = da scartare.
import path from 'node:path';
import { P, readJSON, TIPI } from './lib.mjs';

const problems = [];
let items;
try {
  items = readJSON(path.join(P.state, 'opportunities.json'));
} catch (e) {
  problems.push(`opportunities.json illeggibile: ${e.message}`);
}
if (items !== undefined) {
  if (!Array.isArray(items)) problems.push('opportunities.json non è un array');
  else {
    const ids = new Set();
    items.forEach((o, i) => {
      for (const k of ['id', 'azienda', 'titolo', 'url', 'stato', 'prima_vista']) {
        if (!o || o[k] === undefined || o[k] === '') problems.push(`voce ${i}: manca "${k}"`);
      }
      if (o && o.url && !/^https?:\/\//.test(o.url)) problems.push(`voce ${i}: url non valido`);
      if (o && o.tipo !== undefined && !TIPI.includes(o.tipo)) problems.push(`voce ${i}: tipo "${o.tipo}" non previsto`);
      if (o && ids.has(o.id)) problems.push(`voce ${i}: id duplicato ${o.id}`);
      if (o) ids.add(o.id);
    });
  }
}
try {
  const c = readJSON(path.join(P.state, 'companies.json'), {});
  if (!c || typeof c !== 'object' || Array.isArray(c)) problems.push('companies.json non è un oggetto');
} catch (e) {
  problems.push(`companies.json illeggibile: ${e.message}`);
}
try {
  const lr = readJSON(path.join(P.state, 'last_run.json'));
  if (!lr || !lr.data) problems.push('last_run.json senza "data"');
} catch (e) {
  problems.push(`last_run.json illeggibile: ${e.message}`);
}
try {
  readJSON(path.join(P.state, 'sources.json'), {});
} catch (e) {
  problems.push(`sources.json illeggibile: ${e.message}`);
}

if (problems.length) {
  console.error('STATO NON VALIDO:\n- ' + problems.slice(0, 20).join('\n- '));
  process.exit(1);
}
console.log(`Stato valido: ${items.length} voci.`);
