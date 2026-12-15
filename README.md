<div align="center">

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pae-logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/pae-logo-light.png" />
  <img src="docs/pae-logo-light.png" alt="Patrizia Artengo Edizioni" width="170" />
</picture>

<br /><br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/title-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/title-light.png" />
  <img src="docs/title-light.png" alt="ENTER THE VOID" width="560" />
</picture>

<br /><br />

[![Gioca Ora](https://img.shields.io/badge/▶%20GIOCA%20ORA-beautygg00.github.io-d4af37?style=for-the-badge&labelColor=0b0c10)](https://beautygg00.github.io/enter-the-void-game/)
![Three.js](https://img.shields.io/badge/Three.js-r172-0b0c10?style=for-the-badge&logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-0b0c10?style=for-the-badge&logo=typescript&logoColor=3178c6)
![Vite](https://img.shields.io/badge/Vite-6-0b0c10?style=for-the-badge&logo=vite&logoColor=ffd62e)
![Grafica](https://img.shields.io/badge/Grafica-PS2%20%2F%20HD-0b0c10?style=for-the-badge&color=2ee6ff&labelColor=0b0c10)
![Mobile](https://img.shields.io/badge/Mobile-PWA%20Touch-0b0c10?style=for-the-badge&color=ff4466&labelColor=0b0c10)

<p>
  <strong>FPS arcade in 3 Atti tra i portici di Conselve, corsie al neon ciano e capannoni d'amianto.</strong><br />
  <sub><em>Sbirri, autovelox da friggere, carrelli calciati, Spritz turbo e il SUV Blindato del Paron.</em></sub>
</p>

<br />

<img src="docs/screenshot-gameplay-v2.png" alt="Gameplay Atto 01 — Piazza Conselve con No Label davanti al Municipio" width="100%" />

<sub><i>Atto 01 — Prima inquadratura in Piazza Conselve (PD): No Label davanti al Municipio e inizio missione in modalità PS2 (960×540).</i></sub>

</div>

---

## Il Gioco

**ENTER THE VOID — Conselve Bootleg** è uno sparatutto in prima persona arcade in stile **PS1/PS2** sviluppato per **Patrizia Artengo Edizioni**.

Il Paron dell'Amianto e gli sbirri hanno sequestrato il **disco** di *Enter the Void* dentro un SUV blindato nel cuore della bassa padovana. Armato di **Beretta**, **bottiglia di Campari**, **bastone**, **Sparachiodi**, **Spritz** e della tua **vescica** (perfetta per far scivolare i nemici e mandare in corto l'elettronica), devi attraversare tutta Conselve insieme al collettivo PAE per riprenderti il disco e trasmettere la diretta finale su **TeleConselve**.

---

## I 3 Atti

1. **Atto 01 — Piazza Conselve (PD)**
   Hub notturno costruito sul layout reale della piazza: dialogo iniziale con **No Label**, collettivo PAE (`Joaquim Merdavic` & `Yanez` alla Briscola con Campari Spritz, `sickMatteo665½`, `La Serte`, `El vecio Maritan`), Polizia di Stato e paroni con animazioni mocap, auto PS2 parcheggiate con allarme, arredo urbano veneto (cabine telefoniche SIP, pensilina bus, Vespa, fioriere, casse di birra, insegna Tabacchi, bacheca comunale, cavi sospesi), **3 Autovelox Velo OK** da mandare in corto col piscio `[F]` e l'accesso al Supermercato Ciano.
2. **Atto 02 — Supermercato Ciano**
   Corsie al neon ciano (con tubo sfarfallante), banchi frigo, congelatori a pozzetto, testate di corsia `OFFERTA SPRITZ €1,99`, reparto ortofrutta/panetteria, pallet di copertura, telecamere CCTV, cartelli `PAVIMENTO BAGNATO` distruttibili, **Sparachiodi `[4]`**, **carrelli della spesa 3D calciabili `[V]`** contro Guardie Giurate e paroni, casse elettriche da friggere col piscio e fuga verso l'uscita nord.
3. **Atto 03 — Campi & Capannone Amianto**
   Campagna padana nella nebbia con **Midori Sovietica**, il DJ set live di **No Label** alimentato a generatore diesel, provinciale con pali/fili elettrici, guardrail, cartelli distruttibili, balle di fieno, trattore arrugginito, tralicci alta tensione, gabbiotto di portineria, cassone scarrabile, lastre d'amianto e cani randagi. Dentro al capannone: **fusti d'amianto esplosivi**, scontro multifase contro il **SUV Blindato** (con **Fase 2 Blackout** e quadri elettrici da friggere) + **Boss Finale (`IL PARÒN DELL'AMIANTO`)**, fino al recupero del **disco** di *Enter the Void*.

---

## Caratteristiche

- **Doppia modalità grafica `[G]`:** `PS2 (960×540)` di default con texture pixelate e cornice spinata, oppure `HD` nitida al volo.
- **Colonna sonora PAE & Audio reattivo:** 4 basi strumentali originali (`SENTIRSI DIVERSO`, `BARB-ERO`, `TEXAS HOLD'EM`, `OCCHI MARRONI`) ciclabili in ogni momento con `[N]`, filtro passa-basso dinamico legato allo Spritz e 10 *sporche* vocali reattive su kill, combo, danni, esplosioni e scivolate.
- **Personaggi, Nemici Mocap & Props 3D ottimizzati:** cast PAE 3D, nemici con animazioni scheletriche Mixamo (`THREE.AnimationMixer`), auto PS2 e oltre 35 props ambientali leggeri (`~1 MB` totali) con **lazy-loading per Atto** per caricamenti rapidi anche su mobile.
- **Progressione, Classifica Globale & Premio Finale:** sblocco lineare degli Atti (`1 → 2 → 3`), leaderboard online (Cloudflare Workers + D1) e schermata **TeleConselve** con traccia premio protetta per chi completa la run.
- **Desktop & Mobile PWA:** su PC nessun tasto sullo schermo; su smartphone e tablet attiva automaticamente i comandi touch e l'installazione PWA.

---

## Comandi

| Tasto / Input | Azione |
| :--- | :--- |
| `WASD` | Muovi |
| `Mouse` / `Frecce` | Guarda / Mira |
| `Click Sinistro` / `Spazio` | Spara / Attacco corpo a corpo |
| `F` / `Click Destro` | Piscia (pozze scivolose + cortocircuito autovelox, casse e scudi) |
| `V` / `Shift` | Calcio / Lancia carrelli nel Supermercato |
| `Q` | Bevi Spritz (Turbo + Cura + filtro audio) |
| `1` – `4` | Cambia arma (`1` Beretta, `2` Bottiglia Campari, `3` Bastone, `4` Sparachiodi in Atto 2/3) |
| `R` | Ricarica |
| `E` | Parla / Interagisci |
| `TAB` | Apri / Chiudi il **Libro Nero PAE** |
| `G` | Cambia grafica (`PS2 960×540` / `HD`) |
| `N` | Cambia traccia strumentale al volo |
| `P` / `ESC` | Menu di pausa |
| `M` | Muta / Riattiva audio |

---

## Avvio in Locale

```bash
npm install
npm run dev
```

Build di produzione:

```bash
npm run build
```

### Documentazione interna & Crediti Asset
- Slot modelli 3D e asset drop-in: [`ASSETS_DROPIN.md`](./ASSETS_DROPIN.md)
- Copione voci e ID battute: [`COPIONE_VOCI.md`](./COPIONE_VOCI.md)
- Props 3D ambientali realizzati con [Sculta](https://github.com/wrong-nebula/sculta) + pack low-poly CC0 di [Kenney](https://kenney.nl/) (*Retro Urban* & *Mini-Market*).

---

<div align="center">
  <sub><strong>PATRIZIA ARTENGO EDIZIONI</strong></sub>
</div>
