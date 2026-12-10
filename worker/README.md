# ENTER THE VOID — Cloudflare Worker API

Micro-backend serverless per **Classifica Globale (`D1`)** e **Canzone Premio Segreta (`Workers KV` privato)** di *ENTER THE VOID — Conselve Bootleg*.

- **URL live:** `https://enter-the-void-api.baratin-geremia.workers.dev`
- **Database D1:** `enter-the-void-db` (`f1bd594c-1d15-49af-b37a-c35f7a53d317`)
- **KV privato:** `enter-the-void-reward` (`91186261056e48a2bc2e546e4fd53ab3`)

## Endpoint
- `GET /api/health` — stato servizio + disponibilità traccia premio.
- `GET /api/leaderboard` — Top 20 ordinata per `score DESC, time_seconds ASC`.
- `POST /api/submit-run` — salva run completa (`fullRun: true && !devPreview`) e rilascia `rewardToken` HMAC-SHA256 valido 10 minuti.
- `GET /api/reward?token=...&download=0|1` — streamma o scarica `reward-track.mp3` da `REWARD_KV` dopo verifica firma e scadenza.

## Come caricare la Canzone Premio in KV (quando sei pronto)
Da `game/worker/` usando `wrangler` (oppure dalla dashboard Cloudflare → Storage & Databases → KV → `enter-the-void-reward`):

```bash
# 1. Carica il file MP3 (max 25 MiB per valore KV; consigliato MP3 320kbps)
npx wrangler kv key put --namespace-id=91186261056e48a2bc2e546e4fd53ab3 reward-track.mp3 --path="/percorso/del/pezzo-bonus.mp3"

# 2. (Opzionale) Imposta titolo mostrato nella schermata TeleConselve e nome file download
npx wrangler kv key put --namespace-id=91186261056e48a2bc2e546e4fd53ab3 reward-meta.json '{"title":"TITOLO TRACCIA BONUS","filename":"PAE-Enter-The-Void-Bonus.mp3"}'
```

> Non salvare mai il file MP3 o `REWARD_SECRET` dentro la repo GitHub pubblica.
