# Stage Radar: il tuo account

Stage Radar cerca ogni mattina stage, eventi di recruiting, lavoro e competizioni adatti al tuo CV e te li mostra in un'app sul telefono. La ricerca la fa il tuo AI, **Claude** o **ChatGPT** (con il tuo account), su **GitHub**, quindi funziona anche a computer spento.

**App:** https://angetrabbu.github.io/stage-radar/

Il tuo "account" è una copia privata di questo modello: lì finiscono il tuo CV, le tue preferenze e i risultati. Nessun altro li vede.

Ti servono un account GitHub gratuito e il tuo AI: un abbonamento Claude (Pro/Max) o ChatGPT (Plus/Pro), oppure una chiave API di Anthropic o OpenAI. La configurazione richiede circa 10 minuti, una volta sola.

---

## 1. Crea il tuo repository (2 minuti)

1. In alto in questa pagina tocca **Use this template → Create a new repository**.
2. Come nome scrivi per esempio `stage-radar-dati`.
3. Scegli **Private**. È importante, perché ci finirà il tuo CV. L'app rifiuta i repository pubblici.
4. Tocca **Create repository**.

## 2. Crea la chiave per l'app (3 minuti)

1. Apri https://github.com/settings/personal-access-tokens/new (Fine-grained token).
2. Compila così:
   - **Token name:** `Stage Radar app`.
   - **Expiration:** 366 giorni (il massimo).
   - **Repository access:** *Only select repositories*, poi scegli il tuo repository.
   - **Permissions → Repository permissions:** su **Read and write** metti *Contents*, *Actions* e *Secrets*. *Metadata* si imposta da solo in lettura.
3. Tocca **Generate token** e copia la chiave (inizia con `github_pat_`).

## 3. Apri l'app sul telefono

1. Su iPhone apri l'app da **Safari**. Tocca **Condividi → Aggiungi alla schermata Home**, poi aprila dall'icona.
2. Scrivi il repository (`nome-utente/stage-radar-dati`), incolla la chiave e tocca **Collega**.
3. Tocca **Collega il tuo AI** e scegli:
   - **Abbonamento Claude** (Pro o Max, nessun costo in più): serve un computer una volta, per scrivere `claude setup-token` e copiare il codice `sk-ant-oat…`;
   - **Abbonamento ChatGPT** (Plus o Pro, nessun costo in più; Free e Go non bastano): serve un computer una volta, vedi sotto;
   - **Chiave API Anthropic** o **Chiave API OpenAI** (a consumo, si creano anche dal telefono su console.anthropic.com o platform.openai.com).

   Il codice viene cifrato sul telefono e salvato nel tuo repository: le ricerche usano il tuo account, non quello di altri. L'app lo prova subito e in circa 2 minuti ti dice se funziona.
4. Tocca **Carica CV e preferenze**: scegli il PDF del CV, scrivi i settori in ordine di priorità e le date, poi tocca **Salva e configura**.
   - L'AI configura l'agente su di te (circa 5 minuti), poi parte da sola la prima ricerca (circa 25 minuti).
5. In **⚙️ → Notifiche** tocca **Attiva notifiche**. Dopo un paio di minuti arriva una notifica di prova.

Da qui in poi:
- la ricerca parte ogni mattina verso le 5:30;
- con l'icona del radar in alto puoi lanciarne una quando vuoi;
- per cambiare CV o preferenze usa **⚙️ → CV e preferenze**.

### Collegare l'abbonamento ChatGPT

Dal computer, con [Node.js](https://nodejs.org) installato, un comando alla volta. Su Windows, in PowerShell:

```powershell
npm.cmd install -g @openai/codex
$env:CODEX_HOME="$HOME\stage-radar-chatgpt"; mkdir -Force $env:CODEX_HOME; codex.cmd -c cli_auth_credentials_store=file login
Get-Content "$HOME\stage-radar-chatgpt\auth.json" -Raw | Set-Clipboard
```

Su Mac, nel Terminale:

```bash
npm install -g @openai/codex
export CODEX_HOME=~/stage-radar-chatgpt; mkdir -p "$CODEX_HOME"; codex -c cli_auth_credentials_store=file login
pbcopy < ~/stage-radar-chatgpt/auth.json
```

Il secondo apre il browser per accedere a ChatGPT, il terzo copia l'accesso. Apri l'app anche sul computer, collega l'account, scegli **Abbonamento ChatGPT**, incolla e salva. Poi cancella la cartella `stage-radar-chatgpt`: il suo contenuto vale come una password.

L'accesso si rinnova da solo a ogni ricerca. Per poterlo salvare, l'app mette tra i segreti del repository anche la tua chiave GitHub. Usa quella cartella solo per Stage Radar: se lo stesso accesso viene usato altrove, smette di funzionare e va ricollegato. Per le automazioni OpenAI consiglia una chiave API; l'abbonamento è [previsto per repository privati](https://learn.chatgpt.com/docs/auth/ci-cd-auth).

---

## Domande

**Quanto costa?** Con un abbonamento Claude o ChatGPT, niente in più. Con una chiave API paghi a consumo ad Anthropic o OpenAI. GitHub offre 2.000 minuti al mese gratis per i repository privati, e una ricerca ne usa circa 25: una al giorno più qualche ricerca extra ci sta comodamente.

**Uso l'AI di qualcun altro?** No: ogni repository ha il proprio codice AI, collegato dalla sua app. Chi ti ha passato l'app non vede né paga le tue ricerche.

**Consuma il mio limite di Claude o ChatGPT?** Una ricerca usa una parte dell'utilizzo del tuo abbonamento, come una lunga conversazione. Se il limite è raggiunto, l'app lo segnala e la ricerca riprende il giorno dopo.

**Dove sono i miei dati?** Nel tuo repository privato:
- `profilo/`: CV e preferenze;
- `state/`: l'archivio delle opportunità;
- `app-data/`: quello che legge l'app.

La chiave GitHub resta solo sul telefono, e anche etichette e filtri restano lì.

**Cambio telefono?** Apri l'app sul nuovo telefono e collega di nuovo l'account con una chiave nuova. Puoi crearne una per ogni telefono.
