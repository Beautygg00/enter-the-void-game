# COPIONE COMPLETO & TESTI DI GIOCO — `[PART011]` ENTER THE VOID (Conselve Bootleg)

> **Guida rapida per i tosi (come correggere / editare questo file):**
> - Qui dentro ci sono **tutti i dialoghi, le schermate, gli obiettivi, le insegne, i cartelli, le scritte flash e i testi dell’interfaccia** estratti esattamente così come appaiono ora nel gioco.
> - Per cambiare una battuta o un testo, **modificate direttamente il testo** oppure scrivete la vostra proposta subito sotto, **lasciando intatti i codici tra parentesi quadre** (es. `[A1-INTRO-1]`) così poi li riporto dentro al gioco al volo senza sbagliare punto.
> - **Nota di stile:** nei testi di gioco l’album si chiama sempre **"disco"** (mai "master"). I comandi tra quadre dentro le battute (es. `[TAB]`, `[4]`, `[V]`, `[F]`) mostrano il tasto al giocatore.
>
> **Legenda campi:**
> - **Chi parla / Etichetta:** il nome mostrato nel box dialogo.
> - **Dove / Quando scatta:** il momento esatto e la condizione in cui parte.
> - **Slot voce (`voiceId`):** l’eventuale file audio dedicato alla battuta.
> - **Effetto / Note:** cosa succede in gioco quando parte la battuta.

---

## PARTE 1 — DIALOGHI (IL COPIONE)

### ATTO 1 — PIAZZA CONSELVE (`src/game/level1Conselve.ts`)

#### Scena 1.0 — Apertura Atto 1
- **Dove / Quando scatta:** automatico appena inizia l’Atto 1 in Piazza Conselve.
- **Chi parla:** `NO LABEL (CONSELVE)`

- **`[A1-INTRO-1]`** (`voiceId: nolabel_intro_1`)
  > "Benvenuto a Conselve, bocia. C’è un casino grosso: il Paron dell’Amianto e gli sbirri ci hanno sequestrato il disco di Enter the Void. Così non può uscire!"
- **`[A1-INTRO-2]`** (`voiceId: nolabel_intro_2`)
  > "Prendi questo Libro Nero PAE [TAB]. Prima svegliati con due Spritz, fai degrado in piazza — piscia sui 2 Autovelox e stendi gli sbirri — poi La Serte ti apre il retro del Supermercato!"

---

#### Scena 1.1 — NO LABEL (Carlo) sotto i portici
- **Dove / Quando scatta:** parlando con `No Label (Carlo)` con `[E]` vicino al synth sotto i portici (Atto 1).
- **Chi parla:** `NO LABEL`

**Prima interazione** *(Effetto / Note: regala `+6` colpi Beretta e `+1` Spritz in tasca)*
- **`[A1-NOLABEL-1]`** (`voiceId: nolabel_act1_1`)
  > "Patrizia Artengo Edizioni, catalogo [PART011]. L’immensa vacuità dell’entroterra veneto tradotta in suono."
- **`[A1-NOLABEL-2A]`** (`voiceId: nolabel_act1_2`)
  > "Appena sgancio le strumentali qui trema la Bassa. Intanto bevi, calcia i paroni e spacca tutto. Daghe."

**Interazioni successive** *(dalla seconda volta in poi; non dà altri regali)*
- Ripete **`[A1-NOLABEL-1]`** (`voiceId: nolabel_act1_1`), poi:
- **`[A1-NOLABEL-2B]`** *(nessun `voiceId`)*
  > "Nessuna autorità eccetto la mamma. Spacca i cartelli sulla Noalese."

---

#### Scena 1.2 — JOAQUIM MERDAVIC al Bar Portici
- **Dove / Quando scatta:** parlando con `Joaquim Merdavic` con `[E]` nella zona Bar Portici (Atto 1).
- **Chi parla:** `JOAQUIM MERDAVIC`

**Prima di aver fritto tutti e 2 gli Autovelox**
- **`[A1-MERDAVIC-1]`** (`voiceId: merdavic_1`)
  > "Mollo tutto e vado a vivere con gli elfi. Conselve stasera hitta malissimo."
- **`[A1-MERDAVIC-2]`** (`voiceId: merdavic_2`)
  > "Vedi quei due autovelox su Via Roma? Fleximan c’ha la nostra stessa luce negli occhi. Piscia forte, frate."

**Dopo aver fritto 2/2 Autovelox**
- **`[A1-MERDAVIC-DONE-1]`** (`voiceId: merdavic_done`)
  > "Due su due fritti con la vescica! Fleximan c’ha la nostra stessa luce negli occhi."
- **`[A1-MERDAVIC-DONE-2]`** *(nessun `voiceId`)*
  > "Mollo tutto e vado a vivere con gli elfi. Passa da La Serte davanti al Supermercato."

---

#### Scena 1.3 — SICKMATTEO665½ lato est piazza / Duomo
- **Dove / Quando scatta:** parlando con `sickMatteo665½` con `[E]` sul lato est della piazza (Atto 1).
- **Chi parla:** `SICKMATTEO665½`

**Prima interazione** *(Effetto / Note: regala `+12` colpi Beretta e `+1` Spritz in tasca)*
- **`[A1-MATTEO-1]`** (`voiceId: matteo_1`)
  > "Vecchio, sono anestetizzato dal contatto con l’interfaccia. Passa uno Spritz che entriamo nel void."
- **`[A1-MATTEO-2A]`** (`voiceId: matteo_2`)
  > "Tieni 12 colpi e un Campari. Ti taglio la frutta e la mia gentilezza contrasta l’eteropessimismo."

**Interazioni successive** *(dalla seconda volta in poi; non dà altri regali)*
- Ripete **`[A1-MATTEO-1]`** (`voiceId: matteo_1`), poi:
- **`[A1-MATTEO-2B]`** *(nessun `voiceId`)*
  > "Ci si diverte solo con la fika, scritto con la K. Ci vediamo al Supermercato."

---

#### Scena 1.4 — EL VECIO MARITAN zona sud piazza
- **Dove / Quando scatta:** parlando con `El vecio Maritan` con `[E]` nella zona sud della piazza (Atto 1).
- **Chi parla:** `EL VECIO MARITAN`
- **Effetto / Note:** mostra il ritratto fotografico reale (`assets/textures/faces/maritan.jpg`).

- **`[A1-MARITAN-1]`** (`voiceId: maritan_1`)
  > "Veneto d’acciaio, gente sveglia senza modestia! Taci bocia, prendi sto bastone che ci sono i cani, boia zio man!"
- **`[A1-MARITAN-2]`** (`voiceId: maritan_2`)
  > "E se ti scappa, piscia sopra al Comune e sui SUV dei paroni. Scrantch!"

---

#### Scena 1.5 — LA SERTE davanti al Supermercato Ciano
- **Dove / Quando scatta:** parlando con `La Serte` con `[E]` davanti all’ingresso del Supermercato (Atto 1).
- **Chi parla:** `LA SERTE`

**Prima del completamento obiettivi Atto 1** *(mancano ancora Spritz `2/2`, Autovelox `2/2` o ostili `4/4`)*
- **`[A1-LASERTE-WAIT-1]`** (`voiceId: laserte_act1_wait`)
  > "I’M ABOCIA. Lo sbirro qua dietro s’è comprato il Ferrari guidato da Michelle Hunziker."
- **`[A1-LASERTE-WAIT-2]`** *(nessun `voiceId`)*
  > "Finisci il giro in piazza che poi entriamo al Supermercato Ciano."

**Obiettivi Atto 1 completati** *(Effetto / Note: avvia la transizione all’Atto 2 dopo 1.8 secondi)*
- **`[A1-LASERTE-READY-1]`** (`voiceId: laserte_act1_ready`)
  > "Boia zio man, hai fritto gli autovelox e svuotato la piazza."
- **`[A1-LASERTE-READY-2]`** *(nessun `voiceId`)*
  > "Manca solo la pistola per la rapina — entra nel Supermercato Ciano!"

---

### ATTO 2 — SUPERMERCATO CIANO (`src/game/level2Supermercato.ts`)

> **Nota tecnica su `voiceId`:** attualmente la Scena 2.0 e la Scena 2.1 condividono gli stessi due slot voce (`laserte_act2_1` e `laserte_act2_2`), anche se i testi a schermo sono leggermente diversi.

#### Scena 2.0 — Apertura Atto 2
- **Dove / Quando scatta:** automatico appena si entra nel Supermercato Ciano (inizio Atto 2).
- **Chi parla:** `LA SERTE (SUPERMERCATO CIANO)`

- **`[A2-INTRO-1]`** (`voiceId: laserte_act2_1`)
  > "Eccoci dentro al Supermercato Ciano. Prendi questo Sparachiodi [4] e sfonda le corsie!"
- **`[A2-INTRO-2]`** (`voiceId: laserte_act2_2`)
  > "Calcia i carrelli [V], manda in corto una cassa col piscio e scappa verso i campi!"

---

#### Scena 2.1 — LA SERTE dietro al banco salumi
- **Dove / Quando scatta:** parlando con `La Serte` con `[E]` dietro al bancone all’ingresso sud del Supermercato (Atto 2).
- **Chi parla:** `LA SERTE`
- **Effetto / Note:** alla prima interazione sblocca l’arma `[4] SPARACHIODI / POMPA`, la equipaggia e regala `+12` cartucce (con sporca vocale `bene_bene`).

- **`[A2-LASERTE-1]`** (`voiceId: laserte_act2_1`)
  > "Bocia, sei dentro al Supermercato Ciano! Prendi questo Sparachiodi [4] e sfonda le corsie."
- **`[A2-LASERTE-2]`** (`voiceId: laserte_act2_2`)
  > "Calcia i carrelli [V] contro le guardie, piscia su una cassa e scappa dall’uscita nord verso i campi!"

---

### ATTO 3 — CAMPI & CAPANNONE AMIANTO (`src/game/level3Capannone.ts`)

> **Nota tecnica su `voiceId`:** attualmente la Scena 3.0 e la Scena 3.2 condividono gli stessi due slot voce (`nolabel_act3_1` e `nolabel_act3_2`), anche se i testi a schermo sono diversi.

#### Scena 3.0 — Apertura Atto 3 (via radio)
- **Dove / Quando scatta:** automatico appena si entra nei campi all’inizio dell’Atto 3.
- **Chi parla:** `NO LABEL (VIA RADIO)`

- **`[A3-INTRO-1]`** (`voiceId: nolabel_act3_1`)
  > "Sei nei campi verso il Capannone dell’Amianto! Il Paron ha blindato il SUV con dentro il disco di Enter the Void."
- **`[A3-INTRO-2]`** (`voiceId: nolabel_act3_2`)
  > "Manda in corto gli scudi col piscio [F] o fai saltare i fusti d’amianto. Riprendiamoci il disco!"

---

#### Scena 3.1 — MIDORI SOVIETICA nei campi nella nebbia
- **Dove / Quando scatta:** parlando con `Midori Sovietica` con `[E]` nei campi lungo la strada verso il capannone (Atto 3).
- **Chi parla:** `MIDORI SOVIETICA`
- **Effetto / Note:** attiva flash `MIDORI SOVIETICA`, effetto grafico Xerox e riproduce la sporca vocale `STRONKKK`.

- **`[A3-MIDORI-1]`** (`voiceId: midori_1`)
  > "Caschetto, New Rock e Xanax nella nebbia... il Paron tiene il disco là dentro nel capannone."
- **`[A3-MIDORI-2]`** (`voiceId: midori_2`)
  > "Buttali giù gli scudi col piscio o coi fusti d’amianto. Finiscilo, bocia."

---

#### Scena 3.2 — NO LABEL (Carlo) all’ingresso del Capannone
- **Dove / Quando scatta:** parlando con `No Label (Carlo)` con `[E]` al cancello d’ingresso del Capannone (Atto 3).
- **Chi parla:** `NO LABEL`

- **`[A3-NOLABEL-1]`** (`voiceId: nolabel_act3_1`)
  > "Daghe bocia! Il Paron è là dentro col SUV blindato."
- **`[A3-NOLABEL-2]`** (`voiceId: nolabel_act3_2`)
  > "Manda in corto gli scudi col piscio [F] o spara ai fusti d’amianto e riprendiamoci Enter the Void!"

---

## PARTE 2 — LIBRO NERO PAE (SCHEDE PERSONAGGI, `[TAB]`)

Fonte: `src/ui/hud.ts` — visibile in qualsiasi momento premendo `[TAB]` (o bottone `LIBRO` su mobile).

### Intestazione pannello
- **`[BOOK-KICKER]`**: `PATRIZIA ARTENGO EDIZIONI // FASCICOLO RISERVATO`
- **`[BOOK-TITLE]`**: `LIBRO NERO: IL DISCO ENTER THE VOID`
- **`[BOOK-CLOSE]`**: `[TAB] CHIUDI`
- **`[BOOK-MISSION]`**: `MISSIONE ATTUALE — {titolo atto}` *(elenca gli obiettivi correnti con `[OK]` o `[ ]`)*

### Le 6 Schede Personaggio
- **`[BOOK-CARD-NOLABEL]`** — Titolo: `NO LABEL (CARLO)`
  > `Produttore di Cyberpadania e fondatore PAE. Ti ha messo in mano il fascicolo sotto i portici di Conselve.`
- **`[BOOK-CARD-LASERTE]`** — Titolo: `LA SERTE`
  > `Veneto d’Acciaio / Amianto-PFAS. Ti apre il passaggio al Supermercato Ciano e ti passa lo Sparachiodi [4].`
- **`[BOOK-CARD-MATTEO]`** — Titolo: `SICKMATTEO665½`
  > `Bologna-PD. Occhialini ovali, cargo, Salomon. Dice che la sua gentilezza contrasta l’eteropessimismo.`
- **`[BOOK-CARD-MERDAVIC]`** — Titolo: `JOAQUIM MERDAVIC`
  > `Strategia della Tensione e odio per gli autovelox su Via Roma. Tifa Fleximan.`
- **`[BOOK-CARD-MARITAN]`** — Titolo: `EL VECIO MARITAN`
  > `Custode dei campi veneti col bastone contro i cani randagi.`
- **`[BOOK-CARD-PARON]`** — Titolo: `IL PARON DELL’AMIANTO`
  > `Tiene sequestrato il disco Enter the Void dentro il SUV Blindato al Capannone Nord.`

---

## PARTE 3 — SCHERMATE PRINCIPALI, INTERMEZZI E FINALE TELECONSELVE

Fonti: `index.html`, `public/manifest.webmanifest`, `src/ui/hud.ts`, `src/main.ts`.

### Titolo pagina & Metadati PWA
- **`[META-TITLE]`** (`index.html`): `[PART011] ENTER THE VOID — Conselve Bootleg`
- **`[META-PWA-NAME]`** (`manifest.webmanifest`): `ENTER THE VOID — Conselve Bootleg`
- **`[META-PWA-SHORT]`** (`manifest.webmanifest`): `ENTER THE VOID`
- **`[META-PWA-DESC]`** (`manifest.webmanifest`): `Patrizia Artengo Edizioni [PART011] — 3-Act PS1/PS2 Arcade FPS`

### Schermata Iniziale (Boot / Menu Principale)
- **`[BOOT-KICKER]`**: `PATRIZIA ARTENGO EDIZIONI // CATALOGO [PART011]`
- **`[BOOT-TITLE]`**: `ENTER THE VOID` / `CONSELVE BOOTLEG`
- **`[BOOT-QUOTE]`**:
  > `“IL PARON DELL’AMIANTO HA SEQUESTRATO IL DISCO ENTER THE VOID A CONSELVE. BEVI SPRITZ, FAI DEGRADO E RIPRENDITELO.”`
- **Legenda comandi (8 voci):**
  - `[BOOT-CTRL-1]`: `WASD` — `Muovi il bocia`
  - `[BOOT-CTRL-2]`: `Mouse / Frecce` — `Guarda`
  - `[BOOT-CTRL-3]`: `Click SX / Spazio` — `Spara / Mena`
  - `[BOOT-CTRL-4]`: `V / Shift` — `Calcio / Carrelli`
  - `[BOOT-CTRL-5]`: `Q` — `Bevi Spritz (Turbo + Cura)`
  - `[BOOT-CTRL-6]`: `F / Click DX` — `Piscia (Pozze + Corto)`
  - `[BOOT-CTRL-7]`: `E / TAB` — `Parla / Libro Nero PAE`
  - `[BOOT-CTRL-8]`: `1-4 / R / G` — `Armi / Ricarica / PS2-HD`
- **Striscia selezione atti / stato:**
  - `[BOOT-ACT-1]`: `01 PIAZZA CONSELVE` / `[CLICCA PER GIOCARE]`
  - `[BOOT-ACT-2]`: `02 SUPERMERCATO CIANO` / `[CLICCA PER GIOCARE]`
  - `[BOOT-ACT-3]`: `03 CAPANNONE & BOSS` / `[CLICCA PER GIOCARE]`
  - `[BOOT-AUDIO-BOX]`: `AUDIO & VOCI` / `[SLOT PRONTI]`
- **`[BOOT-START-BTN]`**: `AVVIA BOOTLEG [DA ATTO 01]`

### Schermate Intermezzo Caricamento Atto (`main.ts` + `hud.ts`)
- **`[INTER-KICKER]`**: `PATRIZIA ARTENGO EDIZIONI // CARICAMENTO ATTO`
- **Transizione Atto 1 → Atto 2:**
  - `[INTER-A2-TITLE]`: `ATTO 02 // SUPERMERCATO CIANO`
  - `[INTER-A2-SUB]`: `MANHUNT 2 — CARRELLI, GUARDIE E SPARACHIODI`
  - `[INTER-A2-FLASH]`: `MANHUNT 2`
- **Transizione Atto 2 → Atto 3:**
  - `[INTER-A3-TITLE]`: `ATTO 03 // CAPANNONE AMIANTO`
  - `[INTER-A3-SUB]`: `SIAMO IN FALLOUT — LIBERA ENTER THE VOID`
  - `[INTER-A3-FLASH]`: `SIAMO IN FALLOUT`

### Menu Pausa (`[P]` o `[ESC]`)
- **`[PAUSE-KICKER]`**: `PATRIZIA ARTENGO EDIZIONI`
- **`[PAUSE-TITLE]`**: `PAUSA // [PART011]`
- **`[PAUSE-BTN-RESUME]`**: `RIPRENDI PARTITA`
- **`[PAUSE-BTN-RESTART]`**: `RICOMINCIA ATTO`
- **`[PAUSE-BTN-MENU]`**: `TORNA AL MENU PRINCIPALE`

### Schermata Finale / Game Over (`TeleConselve`)
- **Titolo di testata (`#end-headline`):**
  - Default nel DOM: `TELECONSELVE // CARCER CITY NEWS — EDIZIONE STRAORDINARIA`
  - `[END-HEADLINE-WIN]` *(Vittoria)*: `TELECONSELVE // SCANDALO A CONSELVE: ENTER THE VOID È FUORI!`
  - `[END-HEADLINE-DEAD]` *(Game Over)*: `TELECONSELVE // CARCER CITY NEWS — BOLLETTINO DI PROVINCIA`
- **Ranghi finali (`#end-rank`):**
  - `[RANK-DEAD]` *(sconfitta)*: `LASCIATO AGLI SCIACALLI IN PADANIA`
  - `[RANK-S]` *(vittoria, score ≥ 5500)*: `RANGO: SINDACO DI CONSELVE`
  - `[RANK-A]` *(vittoria, score ≥ 3500)*: `RANGO: VENETO D’ACCIAIO`
  - `[RANK-B]` *(vittoria, score ≥ 1800)*: `RANGO: TOSO SVEGLIO`
  - `[RANK-C]` *(vittoria, score < 1800)*: `ABOCIA`
- **Tabella statistiche (`#end-stats`):**
  - `[STAT-1]`: `Esito operazione` → `DISCO ENTER THE VOID LIBERATO!` *(vittoria)* / `CADUTO ALL’ATTO {N}` *(sconfitta)*
  - `[STAT-2]`: `Punteggio Totale (Max ×{N})` → `{score} PTS`
  - `[STAT-3]`: `Spritz Campari bevuti` → `{N}`
  - `[STAT-4]`: `Litri pisciati in giro` → `{N.N} L`
  - `[STAT-5]`: `Scivoloni causati` → `{N}`
  - `[STAT-6]`: `Autovelox / Casse fritte` → `{N}`
  - `[STAT-7]`: `Carrelli / Fusti / Cartelli` → `{N}`
  - `[STAT-8]`: `Boss SUV Blindato` → `DISTRUTTO` / `ANCORA INTERO`
- **Bottoni fine partita:**
  - `[END-BTN-REPLAY]`: `RIGIOCA DALL’ATTO 01`
  - `[END-BTN-MENU]`: `TORNA AL MENU`

---

## PARTE 4 — TITOLI ATTI, OBIETTIVI E SUGGERIMENTI HUD

Fonti: `level1Conselve.ts`, `level2Supermercato.ts`, `level3Capannone.ts`.

### Atto 1 — Conselve
- **`[A1-TITLE]`** *(esteso)*: `ATTO 01: CONSELVE — ANDIAMO A FARE DEGRADO`
- **`[A1-SHORT-TITLE]`** *(HUD)*: `ATTO 01: CONSELVE (PD)`
- **Obiettivi:**
  - `[A1-OBJ-1]`: `Spritz Campari ({N}/2)`
  - `[A1-OBJ-2]`: `Piscia sui 2 Autovelox ({N}/2)`
  - `[A1-OBJ-3]`: `Ostili stesi ({N}/4)`
- **Suggerimento sotto gli obiettivi (`exitHint`):**
  - `[A1-HINT-WAIT]` *(prima del completamento)*: `[TAB] Libro PAE · Parla col collettivo [E]`
  - `[A1-HINT-READY]` *(obiettivi completi)*: `-> Parla con LA SERTE (Supermercato)`

### Atto 2 — Supermercato Ciano
- **`[A2-TITLE]`** *(esteso)*: `ATTO 02: SUPERMERCATO CIANO — MANHUNT 2`
- **`[A2-SHORT-TITLE]`** *(HUD)*: `ATTO 02: SUPERMERCATO CIANO`
- **Obiettivi:**
  - `[A2-OBJ-1]`: `Cassa in corto col piscio ({N}/1)`
  - `[A2-OBJ-2]`: `Guardie / Zombie stesi ({N}/4)`
- **Suggerimento sotto gli obiettivi (`exitHint`):**
  - `[A2-HINT-WAIT]` *(prima del completamento)*: `Calcia i carrelli [V] · Sparachiodi [4]`
  - `[A2-HINT-READY]` *(obiettivi completi)*: `-> VAI ALL’USCITA NORD (CAMPI)`

### Atto 3 — Campi & Capannone Amianto
- **`[A3-TITLE]`** *(esteso)*: `ATTO 03: CAMPI & CAPANNONE AMIANTO — SIAMO IN FALLOUT`
- **`[A3-SHORT-TITLE]`** *(HUD)*: `ATTO 03: CAPANNONE AMIANTO`
- **Obiettivi:**
  - `[A3-OBJ-1-WAIT]` *(prima)*: `Distruggi SUV Blindato (Scudi: Piscio/Fusti)`
  - `[A3-OBJ-1-DONE]` *(dopo)*: `SUV Blindato distrutto!`
  - `[A3-OBJ-2-WAIT]` *(prima)*: `Raccogli il Disco di Enter the Void`
  - `[A3-OBJ-2-DONE]` *(dopo)*: `Disco recuperato!`
- **Suggerimento sotto gli obiettivi (`exitHint`):**
  - `[A3-HINT-WAIT]` *(boss vivo)*: `Piscia [F] o Spara ai Fusti d’Amianto!`
  - `[A3-HINT-READY]` *(boss sconfitto)*: `-> RACCOGLI IL DISCO A TERRA!`

---

## PARTE 5 — TESTI NEL MONDO 3D (INSEGNE, CARTELLI, GRAFFITI, STAMPE E NOMI ENTITÀ)

Fonti: `level1Conselve.ts`, `level2Supermercato.ts`, `level3Capannone.ts`, `characters.ts`.

### Insegne edifici & Banner sospesi
- **Atto 1 (`level1Conselve.ts`):**
  - `[SIGN-MUNICIPIO]`: `MUNICIPIO` / `CONSELVE - PISCIA QUI`
  - `[SIGN-BAR]`: `BAR PORTICI` / `SPRITZ CAMPARI 2E`
  - `[SIGN-SUPER]`: `SUPERMERCATO` / `FIKA / MANHUNT 2 ->`
  - `[SIGN-EDICOLA]`: `EDICOLA` / `GAZZETTINO & PAE`
- **Atto 2 (`level2Supermercato.ts`):**
  - `[SIGN-FIKA]`: `FIKA` / `SCRITTO CON LA K`
  - `[SIGN-USCITA-CAMPI]`: `USCITA CAMPI` / `CAPANNONE AMIANTO ->`
- **Atto 3 (`level3Capannone.ts`):**
  - `[SIGN-CAPANNONE]`: `AMIANTO SRL` / `SIAMO IN FALLOUT`

### Graffiti & Cartelli stradali (Atto 1)
- **Graffito murale (`[GRAFFITI-1]`):** `A MORTE ISRAELE PAE`
- **4 Cartelli stradali distruttibili lungo Via Roma / Piazza:**
  - `[ROADSIGN-1]`: `CONSELVE CENTRO`
  - `[ROADSIGN-2]`: `NOALESE PD-TV`
  - `[ROADSIGN-3]`: `LIMITE 50KM/H`
  - `[ROADSIGN-4]`: `ZTL DIVIETO`

### Testi disegnati su vestiti e oggetti dei personaggi (`characters.ts`)
- Maglietta `La Serte` (`ABOCIA`): `I'M` / `ABOCIA`
- Maglietta `No Label` (`PAE`): `PAE`
- Libro in mano a `Joaquim Merdavic`: `STRATEGIA` / `DELLA` / `TENSIONE`
- Blister in mano a `Midori Sovietica`: `XANAX`

### Targhette NPC (`name` in alto sopra la testa & `roleTag` interno)
- `Joaquim Merdavic` (`PROD / PUNK / MILANO-PD`) — Atto 1
- `sickMatteo665½` (`ENTER THE VOID / BOLOGNA-PD`) — Atto 1
- `No Label (Carlo)` (`PAE / CYBERPADANIA` in Atto 1 · `CYBERPADANIA / BOSS GATE` in Atto 3)
- `La Serte` (`VENETO D’ACCIAIO / AMIANTO` in Atto 1 · `MANHUNT 2 / SUPERMERCATO` in Atto 2)
- `El vecio Maritan` (`VENETO D’ACCIAIO`) — Atto 1
- `Midori Sovietica` (`RED FLAG / CASCHETTO`) — Atto 3

### Nomi Nemici, Boss e Target Elettrici
- **Nemici Atto 1:** `Sbirro di Paese #1`, `Sbirro di Paese #2`, `Piccolo Imprenditore #1`, `Piccolo Imprenditore #2`, `Cane Randagio dei Campi #1`, `Cane Randagio dei Campi #2`
- **Nemici Atto 2:** `Guardia Giurata #1`, `Guardia Giurata #2`, `Guardia Giurata #3`, `Cliente Zombie #1`, `Cliente Zombie #2`, `Cliente Zombie #3`
- **Nemici Atto 3:** `Cane dei Campi #1`, `Cane dei Campi #2`
- **Boss Atto 3:** `IL PARON DELL’AMIANTO // SUV BLINDATO`
- **Target elettrici (piscio):** `Autovelox Via Roma #1`, `Autovelox Via Roma #2` *(Atto 1)* · `Cassa Elettrica #1`, `Cassa Elettrica #2` *(Atto 2)*

---

## PARTE 6 — PAROLE FLASH, NOTIFICHE (TOAST), ARMI & UI

Fonti: `main.ts`, `hud.ts`, `mobileControls.ts`, `level1Conselve.ts`, `level2Supermercato.ts`, `level3Capannone.ts`, `levelHelpers.ts`.

### Parole Flash a tutto schermo (`triggerFlash`)
- **Pool casuale su uccisioni e colpi (`FLASH_WORDS` in `main.ts`):**
  `BOIA ZIO MAN` · `SCRANTCH` · `HITTA MALISSIMO` · `FIKA` · `NATURALMENTE` · `DIOCAN` · `I'M ABOCIA` · `FLEXIMAN` · `DAGHE` · `ENTER THE VOID`
- **Parole Flash fisse su eventi specifici:**
  - `CONSELVE` / `MANHUNT 2` / `SIAMO IN FALLOUT` — avvio Atto 1 / Atto 2 / Atto 3 (o cambio atto)
  - `MIDORI SOVIETICA` — dialogo con Midori Sovietica (Atto 3)
  - `ENTER THE VOID` — primo Spritz bevuto; distruzione Boss SUV Blindato
  - `DAGHE` — dal secondo Spritz bevuto in poi
  - `NESSUNA AUTORITA` — piscio sulla facciata del Municipio (Atto 1)
  - `MANHUNT 2` — piscio su un SUV del Paron (Atto 1)
  - `BOIA ZIO MAN` — allarme/vetro SUV Paron rotto; nemici uccisi da esplosione fusto amianto, scarica elettrica o carrello lanciato
  - `SCRANTCH` — bottiglie rotte in piazza; cartelli stradali abbattuti; calcio a nemico (spintone); carrello lanciato / distrutto; nemico scivolato sul piscio
  - `FIKA` — bottiglie rotte nelle corsie del Supermercato; cassa elettrica fritta in Atto 2
  - `FLEXIMAN` — autovelox fritto in Atto 1
  - `SIAMO IN FALLOUT` — fusto d’amianto esploso in Atto 3
  - `SCUDI IN CORTO` — scudi del Boss SUV mandati in corto (col piscio o coi fusti)

### Notifiche punteggio / azione (Toast in alto)
- `+60 SPRITZ TURBO` — bevuta Spritz
- `+100 SCIVOLONE SUL PISCIO` — nemico scivola su una pozza di piscio
- `+75 OSTILE SCHIFATO (2× DANNO!)` — nemico colpito direttamente dal getto di piscio
- `+150 PISCIATA SUL COMUNE` — getto di piscio sul Municipio (Atto 1)
- `+120 SUV DEL PARON` — getto di piscio sul SUV del Paron (Atto 1)
- `+200 ALLARME SUV PARON` — vetro/allarme SUV rotto (Atto 1)
- `+45 VETRI ROTTI` / `+45 BOTTIGLIA ESPLOSA` / `+45 BOTTIGLIE CORSIA` — bottiglie rotte
- `+100 CARTELLO {NOME CARTELLO}` — cartello stradale abbattuto (Atto 1)
- `+90 CARRELLO LANCIATO` — carrello calciato/colpito in Atto 2
- `+240 CARRELLO IN FACCIA` — nemico ucciso dal carrello in Atto 2
- `+250 FUSTO AMIANTO ESPLOSO` — fusto d’amianto esploso in Atto 3
- `+200 ESPLOSIONE AMIANTO` — nemico ucciso dall’esplosione del fusto
- `+500 {NOME AUTOVELOX / CASSA} FRITTO` — autovelox o cassa fritti col piscio
- `+200 SCARICA ELETTRICA` — nemico ucciso dalla scarica dell’autovelox/cassa
- `+55 SPINTONE` — calcio su nemico non stordito
- `+170 CALCIO IN FACCIA` / `+250 CALCIO MANHUNT` — uccisione di calcio (normale / su nemico stordito o scivolato)
- `+150 COLPO PULITO` / `+240 ESECUZIONE MANHUNT` — uccisione con arma da fuoco (normale / su nemico stordito o scivolato)
- `+190 BASTONE DEL VECIO` / `+190 BOTTIGLIATA` — uccisione in mischia (su cane col bastone / con bottiglia)
- `+400 SCUDI BOSS IN CORTO!` — scudi del Boss azzerati col piscio
- `+1200 SUV BLINDATO DISTRUTTO` — distruzione del Boss SUV Blindato

### Notifiche di sistema & raccolta oggetti (Toast)
- `NESSUNO SPRITZ IN TASCA — TROVALO IN GIRO` — tasto `[Q]` con 0 Spritz
- `SPARACHIODI SBLOCCATO NELL’ATTO 02` — tentativo di selezionare `[4]` prima dell’Atto 2
- `+{N} COLPI / +{M} SPRITZ` — regalo NPC (No Label / sickMatteo665½ in Atto 1)
- `+12 CARTUCCE SPARACHIODI [4]` — sblocco Sparachiodi da La Serte (Atto 2)
- `+12 COLPI BERETTA` — raccolta munizioni pistola
- `+10 CARTUCCE SPARACHIODI` — raccolta cartucce sparachiodi
- `+1 SPRITZ IN TASCA` — raccolta drop Spritz
- `AUDIO MUTATO` / `AUDIO ATTIVO` — tasto `[M]`
- `GRAFICA: PS2 960×540` / `GRAFICA: HD` — tasto `[G]`
- `♫ {NOME TRACCIA}` — cambio traccia con `[N]`

### Nomi Armi & Oggetti raccoglibili
- **Armi (HUD in basso a sinistra):**
  - `[1] BERETTA DELLO SBIRRO` (`{mag} / {ammo}` · `RICARICA...`)
  - `[2] BOTTIGLIA CAMPARI` (`MISCHIA (STORDISCE)`)
  - `[3] BASTONE DEL VECIO` (`MISCHIA (ANTI-CANI)`)
  - `[4] SPARACHIODI / POMPA` (`{shotgunAmmo} CARTUCCE`)
- **Oggetti raccoglibili (`PickupEntity.label`, mostrati con `[E]`):**
  - `Spritz Campari` · `Munizioni Beretta` · `Cartucce Sparachiodi`

### Etichette HUD fisse (Desktop & Mobile)
- **Barre in alto a sinistra:** `VITA / BOCIA` · `SPRITZ / TURBO` (`{N}% ({scorte} scorte)`) · `VESCICA` · `VESCICA PIENA [F / TASTO DX]`
- **Combo & Boss:** `DEGRADO ×{N}` · `SCUDI IN CORTO — COLPISCI ORA!`
- **Comandi HUD in basso:** `[Q] Spritz · [F/DX] Piscia · [V] Calcio · [1-4] Armi` · `[P/ESC] Pausa · [TAB] Libro · [R] Ricarica · [M] Mute`
- **Grafica & Audio HUD (in basso a destra):**
  - `PAE AUDIO: SFX LIVE (SLOT PRONTO)` *(se nessuna traccia attiva)* · `♫ NO LABEL: {NOME TRACCIA}` *(quando suona una strumentale)*
  - `[G] GRAFICA: PS2 (960×540)` / `[G] GRAFICA: HD`
- **Banner blocco mouse:** `CLICCA QUI PER BLOCCARE IL MOUSE (oppure usa Frecce + F/Spazio)`
- **Prompt interazione & box dialogo:** `[E] Parla con {nome NPC}` · `[E] {oggetto}` · `[E] / [SPAZIO] / [CLICK] CONTINUA`
- **Punteggio HUD:** `SCORE: {N}`
- **Pulsanti & avviso Mobile (`mobileControls.ts`):**
  - Top: `PAUSA` · `LIBRO` · `GFX`
  - Azioni: `PARLA / USA` · `R` · `ARMA` · `SPRITZ` · `CALCIO` · `PISCIA` · `SPARA`
  - Avviso rotazione: `Gira il telefono in orizzontale per giocare al meglio` · `OK`

---

## PARTE 7 — RIFERIMENTO AUDIO INTEGRATO (SPORCHE VOCALI & STRUMENTALI)

Fonti: `src/engine/audio.ts`, `src/main.ts`, `public/assets/audio/voices/manifest.json`, `public/assets/audio/instrumentals/manifest.json`.

### 10 Sporche Vocali attive in gioco
| ID (`voices/manifest.json`) | File originale | Quando parte in gioco |
|---|---|---|
| `svejate` | `SVEJATE.wav` | Morte del giocatore / Game Over |
| `mckenna` | `MCKENNA!!.wav` | Bevuta Spritz (`[Q]` o raccolta dal tavolo) |
| `bene_bene` | `BENE BENE!.wav` | Sblocco Sparachiodi `[4]`, passaggio Atto, recupero Disco finale |
| `buaaah` | `BUAAAAAAHHHHH.wav` | Esplosione fusti d’amianto, scudi Boss SUV in corto, carrello sui nemici |
| `stronkkk` | `STRONKKK.wav` | Dialogo con Midori Sovietica, ingresso Boss SUV Blindato, distruzione Boss |
| `ommioddio` | `OMMIODDIO.wav` | Scivolata nemici sul piscio & 1° Autovelox/Cassa fritto (alternato con `naturalmente`) |
| `cazzo_fai` | `cazzo fai.wav` | Danno subito dal giocatore (45% prob.) & piscio puntato vicino agli NPC amici |
| `naturalmente` | `NATURALMENTE!!.wav` | Uccisione nemico (se flash `NATURALMENTE` o nel pool casuale kill/combo ×3+) & 2° Autovelox fritto |
| `ssseh` | `SSSEH.wav` | Pool casuale su kill nemici e calci (`[V]`) a segno |
| `ouuuu` | `OUUUU.wav` | Pool casuale su kill nemici, combo alte (`×3+`) e calci (`[V]`) a segno |

### 4 Strumentali integrate (`[N]` le cicla al volo)
| Slot | Titolo mostrato in HUD | File MP3 | Dove suona |
|---|---|---|---|
| `level1` | `SENTIRSI DIVERSO` | `sentirsi-diverso.mp3` | Atto 1 — Piazza Conselve |
| `level2` | `BARB-ERO` | `barbero.mp3` | Atto 2 — Supermercato Ciano |
| `level3` | `TEXAS HOLD'EM` | `texas-holdem.mp3` | Atto 3 — Campi & Capannone Amianto |
| `victory` | `OCCHI MARRONI` | `occhi-marroni.mp3` | Schermata finale TeleConselve (Vittoria) |
