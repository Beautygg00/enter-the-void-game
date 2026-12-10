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

**`[PART011]` ENTER THE VOID — Conselve Bootleg** è uno sparatutto in prima persona arcade in stile **PS1/PS2** sviluppato per **Patrizia Artengo Edizioni**.

Il Paron dell'Amianto e gli sbirri hanno sequestrato il **disco** di *Enter the Void* dentro un SUV blindato nel cuore della bassa padovana. Armato di **Beretta**, **bottiglia di Campari**, **bastone**, **Sparachiodi**, **Spritz** e della tua **vescica** (perfetta per far scivolare i nemici e mandare in corto l'elettronica), devi attraversare tutta Conselve insieme al collettivo PAE per riprenderti il disco e trasmettere la diretta finale su **TeleConselve**.

---

## I 3 Atti

1. **Atto 01 — Piazza Conselve (PD)**
   Hub notturno costruito sul layout reale della piazza: dialogo iniziale con **No Label**, collettivo PAE (`Joaquim Merdavic`, `sickMatteo665½`, `La Serte`, `El vecio Maritan`), sbirri, paroni, auto parcheggiate con allarme, **2 Autovelox** da mandare in corto col piscio `[F]` e l'accesso al Supermercato Ciano.
2. **Atto 02 — Supermercato Ciano**
   Corsie al neon ciano, sbirri e guardie, **carrelli della spesa calciabili** `[V]` contro i nemici, sblocco dello **Sparachiodi `[4]`**, cassa automatica da friggere col piscio e fuga verso l'uscita nord.
3. **Atto 03 — Campi & Capannone Amianto**
   Campagna veneta nella nebbia con **Midori Sovietica**, il DJ set live di **No Label** alla console *Veneto d'Acciaio*, cani randagi, **fusti d'amianto esplosivi** e lo scontro finale contro il Boss **SUV Blindato** (abbassa gli scudi col piscio o facendo saltare i fusti), fino al recupero del **disco** di *Enter the Void*.

---

## Caratteristiche

- **Doppia modalità grafica `[G]`:** `PS2 (960×540)` di default con texture pixelate e cornice spinata, oppure `HD` nitida al volo.
- **Colonna sonora PAE & Audio reattivo:** 4 basi strumentali originali (`SENTIRSI DIVERSO`, `BARB-ERO`, `TEXAS HOLD'EM`, `OCCHI MARRONI`) ciclabile in ogni momento con `[N]`, filtro passa-basso dinamico legato allo Spritz e 10 *sporche* vocali reattive su kill, combo, danni, esplosioni e scivolate.
- **Personaggi & Mezzi 3D riggati:** modelli `.glb` con animazioni scheletriche, head-tracking verso il giocatore, auto PS2 parcheggiate e console DJ animata.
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
| `1` – `4` | Cambia arma (`1` Beretta, `2` Bottiglia Campari, `3` Bastone, `4` Sparachiodi) |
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

### Documentazione interna
- Slot modelli 3D e asset drop-in: [`ASSETS_DROPIN.md`](./ASSETS_DROPIN.md)
- Copione voci e ID battute: [`COPIONE_VOCI.md`](./COPIONE_VOCI.md)

---

<div align="center">
  <sub><strong>PATRIZIA ARTENGO EDIZIONI // [PART011]</strong></sub>
</div>
