# Guida Drop-In Asset — `[PART011] ENTER THE VOID`

Lo shell del gioco è già pronto per ricevere automaticamente **gli strumentali senza voce di No Label** e **i modelli 3D low-poly fatti con Tripo** senza dover toccare il codice TypeScript.

---

## 1. Strumentali senza voce (No Label)

1. Metti i file `.mp3` o `.wav` degli strumentali dentro:
   `game/public/assets/audio/instrumentals/`
   (esempio: `level1-con-nel-void.mp3`, `level2-supermercato.mp3`, `level3-campi.mp3`, `level4-amianto.mp3`).
2. Apri `game/public/assets/audio/instrumentals/manifest.json` e aggiorna gli slot:

```json
{
  "level1": "/assets/audio/instrumentals/level1-con-nel-void.mp3",
  "level2": "/assets/audio/instrumentals/level2-supermercato.mp3",
  "level3": "/assets/audio/instrumentals/level3-campi.mp3",
  "level4": "/assets/audio/instrumentals/level4-amianto.mp3"
}
```

Il motore audio applica automaticamente un filtro passa-basso dinamico: da sobrio senti il beat ovattato, mentre bevendo **Spritz Campari** si apre tutta la botta di bassi in tempo reale.

---

## 2. Modelli 3D da Tripo 3D (`.glb`)

Quando generi un oggetto su Tripo (consiglio prompt tipo *"PS1 low poly retro 3D model, flat shading, crisp textures, centered"*), esportalo in `.glb`.

### Riduzione a vero stile PS1 (1 comando)
Nel progetto è già installato `@gltf-transform/cli`. Per alleggerire e rendere subito PS1 un file esportato da Tripo:

```bash
cd game
npx gltf-transform simplify raw-tripo.glb public/assets/models/nome-modello.glb --ratio 0.15 --error 0.02
```

### I 9 modelli chiave da generare + chiavi esatte per `manifest.json`

Salva i `.glb` dentro `game/public/assets/models/` e registrali in `game/public/assets/models/manifest.json`:

| Chiave `manifest.json` | Cosa genera su Tripo | Dove compare nel gioco |
|---|---|---|
| `spritz` | Bicchiere Spritz Campari con ghiaccio, cannuccia e fetta d'arancia | Tavoli del Bar dei Portici + mano sinistra quando bevi |
| `beretta` | Pistola Beretta usata / sporca stile PS2 | Viewmodel arma `[1]` |
| `autovelox` | Box autovelox arancione stradale italiano con doppia lente | Bersagli su Via Roma da friggere col piscio |
| `red-coupe` | Coupé sportiva rossa anni '90 (*Ken Park* / video La Serte) | Parcheggio notturno vicino a No Label |
| `suv-paron` | SUV nero lucido da piccolo imprenditore veneto | Parcheggi in piazza (bersaglio per pisciarci sopra) |
| `synth-rig` | Tavolino con synth analogico, cavi e piccolo mixer | Postazione di No Label |
| `bar-counter` | Bancone bar veneto anni '80 / '90 | Interni ed esterni Bar dei Portici |
| `asbestos-barrel` | Fusto industriale arrugginito / lastre ondulate d'amianto | Livello 4 (Capannone Amianto) |
| `cuco` | Fischietto tradizionale in terracotta *cuco* di Bassano | Oggetto/potenziamento di No Label |

Esempio di `game/public/assets/models/manifest.json`:

```json
{
  "spritz": { "file": "spritz.glb", "scale": 0.18 },
  "beretta": { "file": "beretta.glb", "scale": 0.25 },
  "autovelox": { "file": "autovelox.glb", "scale": 1.0 },
  "red-coupe": { "file": "red-coupe.glb", "scale": 1.4 }
}
```

Ogni modello importato riceve automaticamente lo shader di vertex-snap PS1 (`NearestFilter`, zero smoothing). Se un modello non è ancora presente nel manifest, il gioco usa il modello low-poly procedurale di fallback.
