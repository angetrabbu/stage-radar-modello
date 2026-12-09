# Stage Radar: il tuo account

Stage Radar cerca ogni mattina stage, eventi di recruiting, lavoro e competizioni adatti al tuo CV e te li mostra in un'app sul telefono. La ricerca la fa **Claude** (con il tuo abbonamento) su **GitHub**, quindi funziona anche a computer spento.

**App:** https://angetrabbu.github.io/stage-radar/

Il tuo "account" è una copia privata di questo modello: lì finiscono il tuo CV, le tue preferenze e i risultati. Nessun altro li vede.

Ti servono un account GitHub gratuito e un abbonamento Claude (Pro o Max). La configurazione richiede circa 15 minuti, una volta sola.

---

## 1. Crea il tuo repository (2 minuti)

1. In alto in questa pagina tocca **Use this template → Create a new repository**.
2. Come nome scrivi per esempio `stage-radar-dati`.
3. Scegli **Private**. È importante, perché ci finirà il tuo CV. L'app rifiuta i repository pubblici.
4. Tocca **Create repository**.

## 2. Collega Claude (5 minuti, serve un computer una volta)

1. Sul computer installa Claude Code, se non l'hai già. Su Windows, in PowerShell:
   ```powershell
   npm.cmd install -g @anthropic-ai/claude-code
   ```
   Se `npm.cmd` non esiste, installa prima Node.js da nodejs.org.
2. Genera il codice per l'abbonamento:
   ```powershell
   claude.cmd setup-token
   ```
   Si apre il browser per accedere a Claude. Alla fine il terminale mostra un codice lungo che inizia con `sk-ant-oat`. Copialo.
3. Su GitHub, nel tuo repository, vai su **Settings → Secrets and variables → Actions → New repository secret**.
4. Come **Name** scrivi `CLAUDE_CODE_OAUTH_TOKEN`. Come **Secret** incolla il codice, poi tocca **Add secret**.

Il codice dura circa un anno. Quando scade, l'app te lo segnala: ripeti questo passo.

## 3. Crea la chiave per l'app (3 minuti)

1. Apri https://github.com/settings/personal-access-tokens/new (Fine-grained token).
2. Compila così:
   - **Token name:** `Stage Radar app`.
   - **Expiration:** 366 giorni (il massimo).
   - **Repository access:** *Only select repositories*, poi scegli il tuo repository.
   - **Permissions → Repository permissions:** *Contents* su **Read and write** e *Actions* su **Read and write**. *Metadata* si imposta da solo in lettura.
3. Tocca **Generate token** e copia la chiave (inizia con `github_pat_`).

## 4. Apri l'app sul telefono

1. Su iPhone apri l'app da **Safari**. Tocca **Condividi → Aggiungi alla schermata Home**, poi aprila dall'icona.
2. Scrivi il repository (`nome-utente/stage-radar-dati`), incolla la chiave e tocca **Collega**.
3. Tocca **Carica CV e preferenze**: scegli il PDF del CV, scrivi i settori in ordine di priorità e le date, poi tocca **Salva e configura**.
   - Claude configura l'agente su di te (circa 5 minuti), poi parte da sola la prima ricerca (circa 25 minuti).
4. In **⚙️ → Notifiche** tocca **Attiva notifiche**. Dopo un paio di minuti arriva una notifica di prova.

Da qui in poi:
- la ricerca parte ogni mattina verso le 5:30;
- con l'icona del radar in alto puoi lanciarne una quando vuoi;
- per cambiare CV o preferenze usa **⚙️ → CV e preferenze**.

---

## Domande

**Quanto costa?** Niente oltre all'abbonamento Claude. GitHub offre 2.000 minuti al mese gratis per i repository privati, e una ricerca ne usa circa 25: una al giorno più qualche ricerca extra ci sta comodamente.

**Ha consumato il mio limite di Claude?** Una ricerca usa una parte dell'utilizzo del tuo abbonamento, come una lunga conversazione. Se il limite è raggiunto, l'app lo segnala e la ricerca riprende il giorno dopo.

**Dove sono i miei dati?** Nel tuo repository privato:
- `profilo/`: CV e preferenze;
- `state/`: l'archivio delle opportunità;
- `app-data/`: quello che legge l'app.

La chiave GitHub resta solo sul telefono, e anche etichette e filtri restano lì.

**Cambio telefono?** Apri l'app sul nuovo telefono e collega di nuovo l'account con una chiave nuova. Puoi crearne una per ogni telefono.
