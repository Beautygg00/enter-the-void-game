# `[PART011]` ENTER THE VOID — Production Roadmap & Checklist

Documento operativo per portare **ENTER THE VOID — Conselve Bootleg** da build giocabile a release pubblica pronta per gli utenti finali (Desktop + Mobile).

---

## 1. Stato Attuale & Obiettivo Release
- **Commit attuale su `main`:** `6d49356` (live su GitHub Pages: `https://beautygg00.github.io/enter-the-void-game/`).
- **Già completato:**
  - Campagna completa in 3 Atti (`level1Conselve.ts`, `level2Supermercato.ts`, `level3Capannone.ts`).
  - Cast principale 3D riggato (`nolabel`, `matteo`, `laserte`, `maritan`, `midori`), Boss `suv-paron.glb` + 8 auto PS2 (`cars/car-01..08.glb`).
  - 4 strumentali MP3 + 10 sporche vocali MP3 + filtro Spritz.
  - Toggle grafica `PS2 (960×540)` / `HD`, controlli touch automatici su mobile, PWA manifest.
- **Obiettivo finale:** Esperienza solida, veloce da caricare anche su 4G/mobile, con progressione lineare degli Atti, copertina rifinita, username + classifica globale e consegna protetta della traccia premio per chi completa il gioco.

---

## 2. Milestone 1 — P0: Stabilità, Performance & Pulizia Bloccanti

- [x] **Deduplica loading iniziale + progress bar + click guard**
  - Memoizzata `initPromise` + `inFlight` in `src/engine/modelLoader.ts` per evitare doppi download paralleli.
  - Aggiunta barra/percentuale di caricamento nella schermata iniziale con pulsante avvio disabilitato finché gli asset core non sono pronti e guard `isStarting`.
  - Lazy-load degli asset dell'Atto 3 (`midori.glb`, `suv-paron.glb`) tramite `ensureActModels(3)`.
- [x] **Ottimizzazione peso asset (texture `7.90 MB → 1.66 MB`)**
  - Rimosso duplicato inutilizzato `public/assets/textures/chrome-chain-frame.jpg` (`538 KB`) e ottimizzato `chrome-chain-frame.png` (`1158 KB → 145 KB`).
  - Compresse e ridimensionate le 7 texture ambientali (`~6.7 MB → ~1.27 MB` totali, max `1024px`).
  - *(Opzionale futuro: decimazione/compressione extra dei 5 `.glb` personaggi se serve scendere ulteriormente sotto ~10 MB totali.)*
- [x] **Rimozione testi placeholder dall'HUD**
  - Rimossi `AUDIO & VOCI [SLOT PRONTI]` e `(SLOT PRONTO)` da `src/ui/hud.ts`.
- [x] **Gestione errori WebGL & Context Loss**
  - Aggiunti listener `webglcontextlost` / `webglcontextrestored` in `src/engine/ps1Renderer.ts` + schermata di errore/recupero pulita in `src/main.ts` e `src/ui/hud.ts`.

---

## 3. Milestone 2 — Progressione Atti, Copertina Principale & Classifica

### Blocco Progressione Atti (`1 → 2 → 3` in ordine) + DEV MODE
- [x] Blocco lineare degli Atti (`etv_unlocked_act` in `localStorage`) con stato visivo `[SBLOCCATO]` / `[BLOCCATO 🔒]` sulle card della schermata iniziale.
- [x] **Modalità DEV locale** (`localhost` / `127.0.0.1` / `?dev=1`): barra compatta in copertina con `[DEV MODE: ON/OFF]`, `[TESTA FINALE + PREMIO]` e `[RESET SBLOCCHI]` per accedere comodamente ai 3 Atti e testare il finale senza inquinare la classifica globale.
- [x] **Regola classifica:** solo le run avviate dall'**Atto 1** e completate fino alla vittoria dell'**Atto 3** senza `Ricomincia Atto` o `DEV` vengono salvate nella Leaderboard globale.

### Redesign Copertina Principale (`src/ui/hud.ts` + `src/style.css`)
- [x] Layout a 3 colonne traslucido sullo sfondo 3D live di Piazza Conselve (cover/logo + modale `COMANDI & REGOLE`, area centrale Username + Progress + Atti + Dev Bar, colonna destra Classifica Top 10).

### Username Obbligatorio & Leaderboard Globale
- [x] **Input Username obbligatorio prima di giocare** (`2–16` caratteri sanitizzati, salvato in `localStorage`).
- [x] **UI Classifica:** Top 10 visibile già all'inizio + stato/piazzamento aggiornato nella schermata TeleConselve.
- [x] **Backend Cloudflare live (`https://enter-the-void-api.baratin-geremia.workers.dev`):** Worker + D1 (`enter-the-void-db`) + KV (`enter-the-void-reward`) con rate-limit per IP e fallback offline in `localStorage`.

---

## 4. Milestone 3 — Premio Segreto Vittoria: Canzone Regalata

> [!CAUTION]
> **Vincolo critico (`GEMINI.md` & anti-spoiler):** NON inserire mai il file audio della canzone premio dentro `game/public/assets/` o nella repo GitHub pubblica — chiunque apra la repo o gli strumenti sviluppatore potrebbe scaricarla senza giocare. Non toccare mai `master finali/`.

- [x] **Infrastruttura protetta live (Worker + KV privato):**
  - Endpoint `POST /api/submit-run` firma un token HMAC-SHA256 (`REWARD_SECRET`, valido 10 minuti) alla vittoria verificata.
  - Endpoint `GET /api/reward?token=...&download=0|1` streamma `reward-track.mp3` dal namespace KV privato `enter-the-void-reward` verso il player `<audio>` e il pulsante `SCARICA TRACCIA PREMIO` nella schermata TeleConselve.
- [ ] **Upload finale traccia MP3** in `enter-the-void-reward` (`reward-track.mp3` + `reward-meta.json`) quando il brano bonus sarà pronto (istruzioni in `game/worker/README.md`).

---

## 5. Milestone 4 — P1: Impostazioni, Modelli Mancanti & Polish Mobile

- [ ] **Impostazioni nel Menu Pausa + persistenza `localStorage`**
  - Slider **Sensibilità mouse / touch**.
  - Slider **Volume Musica** e **Volume SFX / Voci** separati.
  - Tasti **Mute** e **Cambia Traccia** accessibili con click/tap anche da mobile (dove mancano `[M]` e `[N]`).
  - Persistenza impostazioni e preferenza grafica `PS2 / HD` in `localStorage`.
- [ ] **Sostituzione ultimi modelli 3D procedurali (boxy)**
  - NPC **`Joaquim Merdavic`** in Atto 1 (dalla foto `Merdavic.jpeg`).
  - Nemici **`sbirro`**, **`paron`**, **`cane`** (riusati in tutti e 3 gli Atti).
  - Prop/armi opzionali già predisposti via `tryGetModel`: `beretta`, `spritz`, `autovelox`, `synth-rig`.
- [ ] **Rifinitura Mobile & iOS Safari**
  - Overlay **"Ruota il telefono in orizzontale"** quando la viewport è in portrait (Safari ignora `orientation: "landscape"` del manifest fuori dalla PWA installata).
  - Nascondere automaticamente i suggerimenti tasti tastiera (`[Q]`, `[F/DX]`, `[P/ESC]`, `[TAB]`) su dispositivi touch per pulire lo schermo.
  - Gestire `visibilitychange` in `src/engine/audio.ts` per mettere in pausa/riprendere l'`AudioContext` quando l'utente cambia app su iOS.

---

## 6. Milestone 5 — P2: Lancio, Promozione & QA Finale

- [ ] **SEO / Social Share / PWA**
  - Aggiungere in `game/index.html` favicon dedicata (`<link rel="icon">`) e meta tag Open Graph / Twitter (`og:title`, `og:description`, `og:image`, `twitter:card`) così i link su Instagram, WhatsApp e Telegram mostrano copertina e titolo corretti.
  - Aggiungere icone PNG `192×192` e `512×512` dedicate in `game/public/manifest.webmanifest`.
- [ ] **Schermata Finale TeleConselve orientata al disco**
  - CTA dirette al disco *Enter the Void* (Spotify / Bandcamp / Instagram PAE).
  - Box premio canzone regalata + pulsante **"Condividi / Copia risultato"** (username, rank, punteggio, tempo).
- [ ] **Playtest completo end-to-end (Desktop + Smartphone reali)**
  - Test completo Atto 1 → Atto 2 → Atto 3 → Boss SUV → TeleConselve su Chrome, Safari macOS, iOS Safari e Android Chrome (pointer lock, dialoghi, collisioni, salvataggio score e unlock).

---

## 7. Architettura Confermata & Decisioni Aperte

### Live su Cloudflare (`https://enter-the-void-api.baratin-geremia.workers.dev`)
- **Worker `enter-the-void-api`:** attivo su account `baratin.geremia@gmail.com` (tier gratuito 100k req/giorno, zero pausa dopo 7 giorni), codice sorgente di riferimento in `game/worker/index.js`.
- **Leaderboard Globale (`D1` — `enter-the-void-db`):** tabella SQL `leaderboard_scores` interrogata tramite `GET /api/leaderboard` (Top 20) e scritta solo via `POST /api/submit-run` (solo run complete `1 → 3` senza `devPreview`, con rate-limit KV).
- **Canzone Premio Segreta (`Workers KV` privato — `enter-the-void-reward`):** ospita fino a 25 MiB per chiave senza necessità di attivare R2 con carta. Alla vittoria verificata, il Worker rilascia un token HMAC-SHA256 da 10 minuti per `GET /api/reward` (streaming + download in TeleConselve).

### Da confermare prima del rilascio finale
1. **File MP3 traccia premio:** fornire il brano finale (max 25 MiB, consigliato MP3 320kbps) da caricare in `REWARD_KV` (`reward-track.mp3`).
2. **Link ufficiali del disco** da inserire nella schermata TeleConselve (Spotify / Bandcamp / IG PAE).
