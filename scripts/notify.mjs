// Invia la notifica del mattino a tutti i telefoni associati.
//
// Uso:  node scripts/notify.mjs            (usa state/summary.json)
//       node scripts/notify.mjs --test     (notifica di prova)
import path from 'node:path';
import webpush from 'web-push';
import { P, ROOT, readJSON, writeJSON, parseArgs, todayRome } from './lib.mjs';

const args = parseArgs();
// Sul PC: secrets/. Su GitHub Actions: --vapid push/vapid.json --subs push/subscriptions.json
// (file scritti dall'app nel repository privato) e l'indirizzo dell'app in APP_URL.
const abs = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));
const vapid = readJSON(args.vapid ? abs(args.vapid) : path.join(P.secrets, 'vapid.json'), null);
const config = readJSON(path.join(P.secrets, 'config.json'), {});
if (process.env.APP_URL) config.siteUrl = process.env.APP_URL;
const subsFile = args.subs ? abs(args.subs) : path.join(P.secrets, 'subscriptions.json');
const subs = readJSON(subsFile, []);

if (!vapid) {
  console.log("Notifiche non ancora attivate (manca la chiave): nessuna notifica inviata. Attivale dall'app.");
  process.exit(0);
}
if (!subs.length) {
  console.log("Nessun telefono associato: nessuna notifica inviata. Attiva le notifiche dall'app.");
  process.exit(0);
}

// Il "subject" VAPID è un contatto per i servizi push: usiamo l'URL del sito, non un indirizzo email.
const subject = /^https:\/\//.test(config.siteUrl || '') ? config.siteUrl : 'https://github.com';
webpush.setVapidDetails(subject, vapid.publicKey, vapid.privateKey);

function buildMessage() {
  const url = config.siteUrl || './';
  if (args.test) {
    return { title: '✅ Stage Radar', body: 'Notifiche attive su questo telefono.', url, tag: 'stage-radar-test' };
  }
  const s = readJSON(path.join(P.state, 'summary.json'), null);
  const today = todayRome();
  if (!s || s.date !== today) {
    return {
      title: '⚠️ Stage Radar',
      body: 'La ricerca di oggi non è stata completata. Nell\'app trovi i dati dell\'ultimo aggiornamento.',
      url,
      tag: `stage-radar-${today}`,
    };
  }
  const parts = [];
  const LABEL = { stage: ['stage', 'stage'], evento: ['evento', 'eventi'], lavoro: ['lavoro', 'lavori'], competizione: ['competizione', 'competizioni'], hackathon: ['hackathon', 'hackathon'], progetto: ['progetto', 'progetti'] };
  const byTipo = Object.entries(s.n_new_by_tipo || {});
  if (byTipo.length > 1) parts.push(byTipo.map(([t, n]) => `${n} ${(LABEL[t] || [t, t])[n === 1 ? 0 : 1]}`).join(', '));
  if (s.n_due7) parts.push(`⏰ ${s.n_due7} ${s.n_due7 === 1 ? 'scadenza' : 'scadenze'} entro 7 gg`);
  if (s.top_new.length) parts.push(`Top: ${s.top_new.join(', ')}`);
  if (s.n_updated) parts.push(`🔄 ${s.n_updated} aggiornate`);
  if (!s.n_new && !s.n_due7) {
    parts.push(`Nessuna novità · ${s.n_open} aperte`);
    if (s.next_deadline) parts.push(`prossima scadenza: ${s.next_deadline.azienda} tra ${s.next_deadline.days} gg`);
  }
  if (!s.ok) parts.push(`⚠️ Ricerca incompleta: ${s.error}`);
  const title = s.n_new
    ? `🎯 Stage Radar — ${s.n_new} ${s.n_new === 1 ? 'nuova' : 'nuove'}`
    : s.ok ? '🎯 Stage Radar' : '⚠️ Stage Radar';
  // count = numero sull'icona dell'app (0 lo toglie).
  return { title, body: parts.join(' · '), url, tag: `stage-radar-${s.date}`, count: s.n_new || 0 };
}

const msg = buildMessage();
console.log(`Notifica: ${msg.title} | ${msg.body}`);

const alive = [];
let sent = 0;
for (const sub of subs) {
  try {
    // urgency 'high': consegna subito alle 06:00 anche con il telefono in risparmio energetico.
    await webpush.sendNotification(sub, JSON.stringify(msg), { TTL: 6 * 3600, urgency: 'high' });
    sent++;
    alive.push(sub);
  } catch (err) {
    if (err.statusCode === 404 || err.statusCode === 410) {
      console.error(`Telefono non più raggiungibile (${err.statusCode}): rimosso. Riassocialo dall'app (⚙️ → Attiva notifiche).`);
    } else {
      console.error(`Invio fallito (${err.statusCode || ''}): ${err.body || err.message}`);
      alive.push(sub);
    }
  }
}
if (alive.length !== subs.length) writeJSON(subsFile, alive);
console.log(`Inviate ${sent}/${subs.length}.`);
process.exit(sent ? 0 : 1);
