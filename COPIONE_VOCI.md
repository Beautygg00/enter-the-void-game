# Copione Voci WhatsApp — `[PART011] ENTER THE VOID`

Mandate pure dei vocali WhatsApp grezzi e spontanei (anche cambiando due parole o bestemmiando a modo vostro: poi aggiorniamo i sottotitoli esattamente a quello che dite!).

---

## 1. No Label (Carlo) — 6 vocali
- `nolabel_intro_1.mp3`: *"Benvegnùo a Conselve, bocia. Ghe xe un casìn grosso: el Paron dell'Amianto e i sbirri ne gà sequestrà el master originale de Enter the Void. El disco no pol ussir!"*
- `nolabel_intro_2.mp3`: *"Ciapa sto Libro Nero de Patrizia Artengo Edizioni. Prima svejate co' du Spritz, fa' degrado in piazza — piscia sui 2 Autovelox e stendi i sbirri — poi La Serte te verze el retro del Supermercato!"*
- `nolabel_act1_1.mp3`: *"Patrizia Artengo Edizioni, catalogo zero-undici. L'immensa vacuità dell'entroterra veneto tradotta in suono."*
- `nolabel_act1_2.mp3`: *"Appena sgancio gli strumentali qui trema la Bassa. Intanto bevi, calcia i paroni e spaca tuto. Daghe."*
- `nolabel_act3_1.mp3`: *"Daghe bocia! El Paron xe là drento col SUV blindato."*
- `nolabel_act3_2.mp3`: *"Manda in corto i scudi col piscio o spara ai fusti d'amianto e riprendemose Enter the Void!"*

## 2. La Serte — 4 vocali
- `laserte_act1_wait.mp3`: *"I'M ABOCIA. Lo sbirro qua dietro s'è comprato il Ferrari guidato da Michelle Hunziker. Finisci il giro in piazza che poi entriamo al Supermercato."*
- `laserte_act1_ready.mp3`: *"Boia zio man, hai fritto gli autovelox e svuotato la piazza. Manca solo la pistola per la rapina — entra nel Supermercato Ciano!"*
- `laserte_act2_1.mp3`: *"Eccoci dentro al Supermercato Ciano. Ciapa sto Sparachiodi e sfonda le corsie!"*
- `laserte_act2_2.mp3`: *"Calcia i carrelli contro le guardie, piscia su una cassa e scappa dall'uscita nord verso i campi!"*

## 3. sickMatteo665½ — 2 vocali
- `matteo_1.mp3`: *"Vecchio, sono anestetizzato dal contatto con l'interfaccia. Passa uno Spritz che entriamo nel void."*
- `matteo_2.mp3`: *"Tieni dodici colpi e un Campari. Ti taglio la frutta e la mia gentilezza contrasta l'eteropessimismo."*

## 4. Joaquim Merdavic — 3 vocali
- `merdavic_1.mp3`: *"Mollo tutto e vado a vivere con gli elfi. Conselve stasera hitta malissimo."*
- `merdavic_2.mp3`: *"Vedi quei due autovelox su Via Roma? Fleximan c'ha la nostra stessa luce negli occhi. Piscia forte, frate."*
- `merdavic_done.mp3`: *"Due su due fritti con la vescica! Passa da La Serte davanti al Supermercato."*

## 5. El vecio Maritan — 2 vocali
- `maritan_1.mp3`: *"Veneto d'acciaio, gente sveglia senza modestia! Tasi bocia, ciapa sto baston che ghe xe i cani, boia zio man!"*
- `maritan_2.mp3`: *"E se te scappa, pìsciaghe sora al Comune e sui SUV dei paroni. Scrantch!"*

## 6. Midori — 2 vocali
- `midori_1.mp3`: *"Caschetto, New Rock e Xanax nella nebbia... il Paron tiene il master là dentro nel capannone."*
- `midori_2.mp3`: *"Buttali giù gli scudi col piscio o coi fusti d'amianto. Finiscilo, bocia."*

---

### Come si caricano in gioco (zero codice da toccare)
1. Converti ogni vocale WhatsApp in `.mp3` dentro `game/public/assets/audio/voices/`:
   ```bash
   ffmpeg -y -i vocale.ogg -codec:a libmp3lame -b:a 128k game/public/assets/audio/voices/nolabel_intro_1.mp3
   ```
2. Aggiungi i file a `game/public/assets/audio/voices/manifest.json`:
   ```json
   {
     "nolabel_intro_1": "/assets/audio/voices/nolabel_intro_1.mp3",
     "laserte_act2_1": "/assets/audio/voices/laserte_act2_1.mp3"
   }
   ```
Appena la riga compare nella finestra di dialogo PS1, il gioco riproduce la loro voce vera automaticamente.
