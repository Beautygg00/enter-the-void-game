const ALLOWED_ORIGINS = new Set([
  'https://beautygg00.github.io',
  'https://patriziaartengoedizioni.eu',
  'https://www.patriziaartengoedizioni.eu',
  'https://enter-the-void-game.pages.dev',
]);

function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.enter-the-void-game\.pages\.dev$/i.test(origin)) return true;
  return false;
}

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
  if (isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  } else {
    headers['Access-Control-Allow-Origin'] = 'https://beautygg00.github.io';
  }
  return headers;
}

function jsonResponse(request, data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(request),
      ...extraHeaders,
    },
  });
}

function sanitizeUsername(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>`"'&/\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2) return '';
  return cleaned.slice(0, 16);
}

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function getHmacKey(secret) {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signRewardToken(payload, secret) {
  const enc = new TextEncoder();
  const bodyB64 = toBase64Url(enc.encode(JSON.stringify(payload)));
  const key = await getHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(bodyB64));
  return `${bodyB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyRewardToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [bodyB64, sigB64] = parts;
  if (!bodyB64 || !sigB64) return null;

  try {
    const key = await getHmacKey(secret);
    const enc = new TextEncoder();
    const sigBytes = fromBase64Url(sigB64);
    const ok = await crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(bodyB64));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(bodyB64)));
    if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

async function getRewardStatus(env) {
  let rewardTitle = 'ENTER THE VOID — BONUS TRACK';
  let filename = 'PAE-Enter-The-Void-Bonus.mp3';
  try {
    const meta = await env.REWARD_KV.get('reward-meta.json', { type: 'json' });
    if (meta && typeof meta.title === 'string' && meta.title.trim()) {
      rewardTitle = meta.title.trim();
    }
    if (meta && typeof meta.filename === 'string' && meta.filename.trim()) {
      filename = meta.filename.trim().replace(/[^a-zA-Z0-9._\- ()]/g, '_');
    }
  } catch {
    // ignore missing or malformed metadata
  }

  let rewardReady = false;
  try {
    const listRes = await env.REWARD_KV.list({ prefix: 'reward-track.mp3', limit: 1 });
    rewardReady = Boolean(listRes.keys?.some((k) => k.name === 'reward-track.mp3'));
  } catch {
    rewardReady = false;
  }
  return { rewardReady, rewardTitle, filename };
}

async function fetchTopLeaderboard(env, limit = 20) {
  const res = await env.DB.prepare(
    `SELECT id, username, score, time_seconds AS timeSeconds, rank_badge AS rankBadge,
            spritz_drunk AS spritzDrunk, liters_peed AS litersPeed, created_at AS createdAt
     FROM leaderboard_scores
     ORDER BY score DESC, time_seconds ASC, id ASC
     LIMIT ?`
  )
    .bind(limit)
    .all();
  return (res.results || []).map((row, idx) => ({ ...row, rank: idx + 1 }));
}

async function fetchLeaderboardWindow(env, placement, beforeCount = 4, afterCount = 12) {
  const safePlace = Math.max(1, Number(placement) || 1);
  const offset = Math.max(0, safePlace - 1 - beforeCount);
  const limit = beforeCount + 1 + afterCount;
  const res = await env.DB.prepare(
    `SELECT id, username, score, time_seconds AS timeSeconds, rank_badge AS rankBadge,
            spritz_drunk AS spritzDrunk, liters_peed AS litersPeed, created_at AS createdAt
     FROM leaderboard_scores
     ORDER BY score DESC, time_seconds ASC, id ASC
     LIMIT ? OFFSET ?`
  )
    .bind(limit, offset)
    .all();
  return (res.results || []).map((row, idx) => ({ ...row, rank: offset + idx + 1 }));
}

async function fetchPlayerBestEntry(env, username) {
  const clean = sanitizeUsername(username);
  if (!clean) return null;
  const best = await env.DB.prepare(
    `SELECT id, username, score, time_seconds AS timeSeconds, rank_badge AS rankBadge,
            spritz_drunk AS spritzDrunk, liters_peed AS litersPeed, created_at AS createdAt
     FROM leaderboard_scores
     WHERE LOWER(username) = LOWER(?)
     ORDER BY score DESC, time_seconds ASC, id ASC
     LIMIT 1`
  )
    .bind(clean)
    .first();
  if (!best) return null;
  const rankRow = await env.DB.prepare(
    `SELECT COUNT(*) + 1 AS placement
     FROM leaderboard_scores
     WHERE score > ?
        OR (score = ? AND time_seconds < ?)
        OR (score = ? AND time_seconds = ? AND id < ?)`
  )
    .bind(best.score, best.score, best.timeSeconds, best.score, best.timeSeconds, best.id)
    .first();
  const rank = typeof rankRow?.placement === 'number' ? rankRow.placement : 1;
  return { ...best, rank };
}

async function checkRateLimit(env, ip) {
  const key = `rl:${ip}`;
  const raw = await env.REWARD_KV.get(key);
  const count = raw ? Number(raw) : 0;
  if (Number.isFinite(count) && count >= 15) {
    return false;
  }
  await env.REWARD_KV.put(key, String((Number.isFinite(count) ? count : 0) + 1), {
    expirationTtl: 60,
  });
  return true;
}

async function recordAnonymousPing(request, env, event) {
  try {
    if (event !== 'open' && event !== 'start') return;
    const origin = request.headers.get('Origin') || '';
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return;
    const ip = request.headers.get('CF-Connecting-IP') || '';
    if (!ip) return;
    const salt = env.REWARD_SECRET || 'etv-anon-salt';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${salt}`));
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24);
    const day = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      `INSERT INTO player_pings (day, event, visitor_hash, hits)
       VALUES (?, ?, ?, 1)
       ON CONFLICT(day, event, visitor_hash)
       DO UPDATE SET hits = hits + 1, last_at = datetime('now')`
    )
      .bind(day, event, hex)
      .run();
  } catch {
    // Never affect user requests if stats write fails
  }
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'POST' && path === '/api/ping') {
      let event = 'start';
      try {
        const body = await request.json();
        if (body?.event === 'open' || body?.event === 'start') event = body.event;
      } catch {
        // default to 'start'
      }
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(recordAnonymousPing(request, env, event));
      } else {
        await recordAnonymousPing(request, env, event);
      }
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (request.method === 'GET' && path === '/api/health') {
      const status = await getRewardStatus(env);
      return jsonResponse(request, {
        ok: true,
        rewardReady: status.rewardReady,
        rewardTitle: status.rewardTitle,
      });
    }

    if (request.method === 'GET' && path === '/api/leaderboard') {
      if (url.searchParams.get('boot') === '1') {
        if (ctx && typeof ctx.waitUntil === 'function') {
          ctx.waitUntil(recordAnonymousPing(request, env, 'open'));
        } else {
          await recordAnonymousPing(request, env, 'open');
        }
      }
      try {
        const rawLimit = Number(url.searchParams.get('limit') || '200');
        const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(500, Math.round(rawLimit))) : 200;
        const entries = await fetchTopLeaderboard(env, limit);
        let totalRuns = entries.length;
        try {
          const countRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM leaderboard_scores`).first();
          if (countRow && typeof countRow.total === 'number') totalRuns = countRow.total;
        } catch {
          // ignore count errors
        }
        const queryUser = url.searchParams.get('username') || '';
        let playerEntry = null;
        if (queryUser) {
          try {
            playerEntry = await fetchPlayerBestEntry(env, queryUser);
          } catch {
            playerEntry = null;
          }
        }
        return jsonResponse(request, { entries, playerEntry, totalRuns });
      } catch (err) {
        return jsonResponse(request, { error: 'Leaderboard unavailable', detail: String(err) }, 500);
      }
    }

    if (request.method === 'POST' && path === '/api/submit-run') {
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const allowed = await checkRateLimit(env, ip);
      if (!allowed) {
        return jsonResponse(request, { error: 'Troppe richieste: riprova tra un minuto.' }, 429);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse(request, { error: 'JSON non valido' }, 400);
      }

      const username = sanitizeUsername(body?.username);
      if (!username) {
        return jsonResponse(request, { error: 'Nome utente non valido (2-16 caratteri)' }, 400);
      }

      const score = Math.round(Number(body?.score));
      const timeSeconds = Number(body?.timeSeconds);
      const spritzDrunk = Math.max(0, Math.min(500, Math.round(Number(body?.spritzDrunk) || 0)));
      const litersPeed = Math.max(0, Math.min(999, Number((Number(body?.litersPeed) || 0).toFixed(1))));
      const rankBadge = String(body?.rankBadge || 'ABOCIA').slice(0, 64);
      const fullRun = body?.fullRun === true;
      const devPreview = body?.devPreview === true;
      const victory = typeof body?.victory === 'boolean' ? body.victory : fullRun;

      if (!Number.isFinite(score) || score < 0 || score > 300000) {
        return jsonResponse(request, { error: 'Punteggio fuori scala' }, 400);
      }
      if (!Number.isFinite(timeSeconds) || timeSeconds < 0 || timeSeconds > 86400) {
        return jsonResponse(request, { error: 'Tempo di gioco non valido' }, 400);
      }
      if (fullRun && !devPreview && victory && timeSeconds < 25) {
        return jsonResponse(request, { error: 'Run troppo rapida per essere valida' }, 400);
      }
      if (fullRun && !devPreview && !victory && (score <= 0 || timeSeconds < 3)) {
        return jsonResponse(request, { error: 'Partita troppo breve o senza punti' }, 400);
      }

      let saved = false;
      let placement = null;

      if (fullRun && !devPreview) {
        try {
          const ins = await env.DB.prepare(
            `INSERT INTO leaderboard_scores (username, score, time_seconds, rank_badge, spritz_drunk, liters_peed)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
            .bind(username, score, timeSeconds, rankBadge, spritzDrunk, litersPeed)
            .run();

          saved = Boolean(ins.success);
          const insertedId = ins.meta?.last_row_id ?? 0;

          const rankRow = await env.DB.prepare(
            `SELECT COUNT(*) + 1 AS placement
             FROM leaderboard_scores
             WHERE score > ?
                OR (score = ? AND time_seconds < ?)
                OR (score = ? AND time_seconds = ? AND id < ?)`
          )
            .bind(score, score, timeSeconds, score, timeSeconds, insertedId)
            .first();

          if (rankRow && typeof rankRow.placement === 'number') {
            placement = rankRow.placement;
          }
        } catch (err) {
          return jsonResponse(request, { error: 'Errore salvataggio classifica', detail: String(err) }, 500);
        }
      } else {
        try {
          const rankRow = await env.DB.prepare(
            `SELECT COUNT(*) + 1 AS placement
             FROM leaderboard_scores
             WHERE score > ?
                OR (score = ? AND time_seconds < ?)`
          )
            .bind(score, score, timeSeconds)
            .first();
          if (rankRow && typeof rankRow.placement === 'number') {
            placement = rankRow.placement;
          }
        } catch {
          placement = null;
        }
      }

      const entries = await fetchTopLeaderboard(env, 200);
      let aroundEntries = entries;
      let totalRuns = entries.length;
      try {
        const countRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM leaderboard_scores`).first();
        if (countRow && typeof countRow.total === 'number') totalRuns = countRow.total;
        if (placement && placement > 1) {
          aroundEntries = await fetchLeaderboardWindow(env, placement, 4, 12);
        }
      } catch {
        // fallback cleanly to top 20 entries
      }
      const rewardStatus = await getRewardStatus(env);

      let rewardToken = null;
      if ((victory || devPreview) && env.REWARD_SECRET) {
        rewardToken = await signRewardToken(
          {
            u: username,
            exp: Date.now() + 10 * 60 * 1000,
          },
          env.REWARD_SECRET
        );
      }

      return jsonResponse(request, {
        saved,
        placement,
        entries,
        aroundEntries,
        totalRuns,
        rewardToken,
        rewardReady: rewardStatus.rewardReady,
        rewardTitle: rewardStatus.rewardTitle,
      });
    }

    if (request.method === 'GET' && path === '/api/reward') {
      const token = url.searchParams.get('token');
      const payload = env.REWARD_SECRET ? await verifyRewardToken(token, env.REWARD_SECRET) : null;
      if (!payload) {
        return jsonResponse(request, { error: 'Token premio scaduto o non valido.' }, 403);
      }

      const status = await getRewardStatus(env);
      const stream = await env.REWARD_KV.get('reward-track.mp3', { type: 'stream' });
      if (!stream) {
        return jsonResponse(
          request,
          { ready: false, error: 'Traccia premio non ancora caricata su Cloudflare KV.' },
          404
        );
      }

      const download = url.searchParams.get('download') === '1';
      const headers = {
        ...corsHeaders(request),
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      };
      if (download) {
        headers['Content-Disposition'] = `attachment; filename="${status.filename}"`;
      }
      return new Response(stream, { status: 200, headers });
    }

    return jsonResponse(request, { error: 'Not found' }, 404);
  },
};
