// Funzioni condivise dagli script di Stage Radar.
import { webcrypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { subtle } = webcrypto;

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const P = {
  state: path.join(ROOT, 'state'),
  secrets: path.join(ROOT, 'secrets'),
  site: path.join(ROOT, 'site'),
  logs: path.join(ROOT, 'logs'),
  dev: path.join(ROOT, 'dev'),
  appData: path.join(ROOT, 'app-data'),
  push: path.join(ROOT, 'push'),
  profilo: path.join(ROOT, 'profilo'),
};

// Avvia Claude Code senza interazione, con soli tool e permessi indicati.
// Restituisce { code, out }. Usato da run-cloud.mjs e configura.mjs (GitHub Actions).
export async function runClaude(prompt, { tools, allowed, disallowed, timeoutMin = 45 }) {
  const { spawn } = await import('node:child_process');
  const args = [
    '-p', prompt,
    '--tools', tools,
    '--allowedTools', allowed,
    '--disallowedTools', disallowed,
    '--permission-mode', 'dontAsk',
    '--no-session-persistence',
    '--output-format', 'text',
  ];
  // Con una chiave API si paga a consumo: modello di fascia media salvo scelta diversa.
  const model = process.env.CLAUDE_MODEL || (process.env.ANTHROPIC_API_KEY ? 'sonnet' : '');
  if (model) args.push('--model', model);
  // Una sola credenziale: i segreti mancanti arrivano come variabili vuote, toglile.
  const env = { ...process.env };
  for (const k of ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN']) if (!env[k]) delete env[k];
  if (env.ANTHROPIC_API_KEY) delete env.CLAUDE_CODE_OAUTH_TOKEN;
  return new Promise((resolve) => {
    const child = spawn(process.env.CLAUDE_BIN || 'claude', args, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const timer = setTimeout(() => { out += `\n[interrotto dopo ${timeoutMin} minuti]`; child.kill('SIGTERM'); }, timeoutMin * 60 * 1000);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code: code ?? 1, out }); });
    child.on('error', (e) => { clearTimeout(timer); resolve({ code: 1, out: out + String(e) }); });
  });
}

// Iterazioni PBKDF2: devono coincidere con quelle lette dall'app (sono scritte nel file cifrato).
export const KDF_ITERATIONS = 250000;

export function readJSON(file, fallback = undefined) {
  try {
    const raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
    return JSON.parse(raw);
  } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
}

export function writeJSON(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

export function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/^﻿/, '').trim();
}

// Data di oggi a Roma, formato AAAA-MM-GG.
export function todayRome(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d);
}

export function daysBetween(fromISO, toISO) {
  const a = Date.UTC(...fromISO.split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
  const b = Date.UTC(...toISO.split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
  return Math.round((b - a) / 86400000);
}

export function parseArgs(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[key] = true;
      else { out[key] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

// Dominio pulito (es. "https://www.McKinsey.com/it" -> "mckinsey.com"), oppure null.
export function cleanDomain(d) {
  if (!d || typeof d !== 'string') return null;
  const host = d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '');
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
}

// Riconosce un'immagine dai primi byte. Solo PNG (lato minimo 48 px), JPEG e WebP.
export const MIN_PNG_SIDE = 48;
export function sniffImage(buf) {
  if (!buf || buf.length < 24) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') {
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    return { mime: 'image/png', ext: 'png', ok: Math.min(w, h) >= MIN_PNG_SIDE };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg', ok: true };
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp', ok: true };
  return null;
}

// Tipo dell'opportunità, con compatibilità per le voci create prima della v0.2.
export const TIPI = ['stage', 'evento', 'lavoro', 'competizione', 'hackathon', 'progetto'];
export function normalizeTipo(o) {
  if (o && TIPI.includes(o.tipo)) return o.tipo;
  if (o && o.settore === 'evento') return 'evento';
  return 'stage';
}

const b64 = (buf) => Buffer.from(buf).toString('base64');

// Cifra un oggetto con una passphrase: PBKDF2-SHA256 + AES-GCM 256.
// Lo stesso formato viene decifrato dall'app con WebCrypto.
export async function encryptJSON(obj, passphrase, iterations = KDF_ITERATIONS) {
  const enc = new TextEncoder();
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const baseKey = await subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { v: 1, kdf: 'PBKDF2-SHA256', iter: iterations, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

export async function decryptJSON(box, passphrase) {
  const enc = new TextEncoder();
  const from64 = (s) => Uint8Array.from(Buffer.from(s, 'base64'));
  const baseKey = await subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: from64(box.salt), iterations: box.iter },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: from64(box.iv) }, key, from64(box.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
