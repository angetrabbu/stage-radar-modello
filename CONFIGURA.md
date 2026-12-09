# Configurare Stage Radar dal CV

Questo file lo legge Claude su GitHub, quando nell'app tocchi **⚙️ → CV e preferenze → Salva**. Non devi fare niente qui.

---

## Istruzioni per Claude

Sei nel repository di **Stage Radar**, un agente che ogni mattina cerca opportunità (stage, eventi di recruiting, lavoro, competizioni) per una persona e le mostra nell'app sul suo telefono. Devi adattare l'agente al **CV** e alle **preferenze** di questa persona. Non puoi fare domande: nessuno ti risponde. Se manca un dato, scegli l'ipotesi più ragionevole e scrivila nel riepilogo.

### 1. Leggi i dati
- `profilo/cv.pdf`: il CV. Usa solo i fatti scritti lì, senza supposizioni.
- `profilo/preferenze.json`: le preferenze compilate nell'app. Hanno la precedenza sul CV:
  - `obiettivo`: cosa cerca;
  - `disponibilita`: date ed esami;
  - `citta` e `casa`;
  - `cittadinanza`;
  - `settori`, in ordine di priorità;
  - `retribuzione`;
  - `lavoro` e `sfide`;
  - `note`.
- `MASTER_PROMPT.md`: il prompt attuale. Può essere il modello (riga "MODELLO DA CONFIGURARE") o un profilo già configurato da aggiornare.

### 2. Riscrivi `MASTER_PROMPT.md`
- **Da riscrivere per questa persona:**
  - sezione 0, i parametri: niente `⟨…⟩` rimasti;
  - sezione 1, tipi di opportunità e anni;
  - sezione 3, il profilo, solo dal CV;
  - sezione 4, settori e aziende del suo campo e dei suoi paesi;
  - sezioni 4-bis e 4-ter, lavoro e sfide: se in `preferenze.json` sono disattivati, scrivi una riga "Non cercare";
  - sezione 5, date ed esclusioni;
  - sezione 6, gli esempi di query, mantenendo le fonti generiche;
  - sezione 8, i pesi del punteggio;
  - sezione 12, la rotazione dei giorni.
- **Da non toccare:** sezioni 2, 7, 9, 9-bis, 10 e 11. In particolare restano uguali:
  - i nomi dei campi JSON;
  - i valori di `tipo`;
  - i codici di settore `P1`, `P1-bis`, `P2`, `P3`, `P4`;
  - il budget complessivo della sezione 12.
- **Settori:** l'app conosce solo i codici P1, P1-bis, P2, P3 e P4.
  - P1 è la prima scelta.
  - P1-bis è una variante di P1, per esempio un'area a cavallo tra due settori.
  - P2, P3 e P4 seguono in ordine.
  - Se i settori sono meno di cinque, lascia vuoti quelli in più.
- **Riga iniziale:** togli la riga che contiene "MODELLO DA CONFIGURARE" e scrivi al suo posto `> Configurato da CV il <data di oggi>.`
- **Privacy:** non scrivere email, telefono, indirizzo o data di nascita.

### 3. Compila `profilo-app.json`
- `settori`: il nome corto di ogni codice come apparirà nell'app.
- `gruppi`: il nome dei filtri.
  - `cons` raggruppa P1 e P1-bis;
  - `ai` corrisponde a P2;
  - `fin` a P3;
  - `ist` a P4.
- `testi`: sottotitoli e messaggi delle sezioni Stage, Lavoro e Sfide, adatti a questa persona.
- Lascia le chiavi come sono. Il file deve restare JSON valido.

### 4. Scrivi `profilo/riepilogo.md`
Massimo 10 righe, in italiano, rivolte alla persona:
- cosa cercherà l'agente, in che ordine, con quali date e città;
- le ipotesi che hai fatto dove mancava un dato.

L'app mostra questo riepilogo.
