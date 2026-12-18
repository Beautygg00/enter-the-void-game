const API_BASE =
  (import.meta as unknown as { env?: { VITE_API_BASE?: string } }).env?.VITE_API_BASE ||
  'https://enter-the-void-api.baratin-geremia.workers.dev';

const USERNAME_KEY = 'etv_username';
const UNLOCKED_ACT_KEY = 'etv_unlocked_act';
const DEV_MODE_KEY = 'etv_dev_mode';
const LOCAL_LB_KEY = 'etv_local_leaderboard';

export interface LeaderboardEntry {
  id?: number;
  rank?: number;
  username: string;
  score: number;
  timeSeconds: number;
  rankBadge: string;
  spritzDrunk?: number;
  litersPeed?: number;
  createdAt?: string;
}

export interface SubmitRunPayload {
  username: string;
  score: number;
  timeSeconds: number;
  rankBadge: string;
  spritzDrunk: number;
  litersPeed: number;
  fullRun: boolean;
  devPreview: boolean;
}

export interface SubmitRunResult {
  online: boolean;
  saved: boolean;
  placement: number | null;
  entries: LeaderboardEntry[];
  aroundEntries: LeaderboardEntry[];
  totalRuns: number;
  rewardToken: string | null;
  rewardReady: boolean;
  rewardTitle: string;
  error?: string;
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>`"'&/\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2) return '';
  return cleaned.slice(0, 16);
}

export function getSavedUsername(): string {
  try {
    return localStorage.getItem(USERNAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveUsername(name: string): void {
  const clean = sanitizeUsername(name);
  if (!clean) return;
  try {
    localStorage.setItem(USERNAME_KEY, clean);
  } catch {
    // ignore storage errors
  }
}

export function getUnlockedAct(): 1 | 2 | 3 {
  try {
    const raw = Number(localStorage.getItem(UNLOCKED_ACT_KEY) ?? '1');
    if (raw >= 3) return 3;
    if (raw === 2) return 2;
    return 1;
  } catch {
    return 1;
  }
}

export function unlockAct(act: 1 | 2 | 3): 1 | 2 | 3 {
  const current = getUnlockedAct();
  const next = act > current ? act : current;
  try {
    localStorage.setItem(UNLOCKED_ACT_KEY, String(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function resetUnlockedActs(): 1 {
  try {
    localStorage.setItem(UNLOCKED_ACT_KEY, '1');
  } catch {
    // ignore storage errors
  }
  return 1;
}

export function isDevEligible(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
  if (new URLSearchParams(window.location.search).get('dev') === '1') return true;
  return false;
}

export function isDevMode(): boolean {
  if (!isDevEligible()) return false;
  try {
    const val = localStorage.getItem(DEV_MODE_KEY);
    return val === null ? true : val === '1';
  } catch {
    return true;
  }
}

export function setDevMode(enabled: boolean): boolean {
  if (!isDevEligible()) return false;
  try {
    localStorage.setItem(DEV_MODE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
  return enabled;
}

function readLocalLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_LB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalLeaderboard(entries: LeaderboardEntry[]): void {
  try {
    localStorage.setItem(LOCAL_LB_KEY, JSON.stringify(entries.slice(0, 20)));
  } catch {
    // ignore
  }
}

function saveLocalFallbackRun(payload: SubmitRunPayload): { entries: LeaderboardEntry[]; placement: number } {
  const list = readLocalLeaderboard();
  const entry: LeaderboardEntry = {
    username: payload.username,
    score: Math.round(payload.score),
    timeSeconds: payload.timeSeconds,
    rankBadge: payload.rankBadge,
    spritzDrunk: payload.spritzDrunk,
    litersPeed: payload.litersPeed,
    createdAt: new Date().toISOString(),
  };
  list.push(entry);
  list.sort((a, b) => b.score - a.score || a.timeSeconds - b.timeSeconds);
  const trimmed = list.slice(0, 20);
  writeLocalLeaderboard(trimmed);
  const placement = trimmed.indexOf(entry) + 1;
  return { entries: trimmed, placement: placement > 0 ? placement : 1 };
}

export async function fetchLeaderboard(
  username?: string
): Promise<{ entries: LeaderboardEntry[]; online: boolean; playerEntry: LeaderboardEntry | null }> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 5000);
  const cleanUser = username ? sanitizeUsername(username) : '';
  const query = cleanUser ? `?username=${encodeURIComponent(cleanUser)}` : '';
  try {
    const res = await fetch(`${API_BASE}/api/leaderboard${query}`, {
      signal: ctrl.signal,
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      entries?: LeaderboardEntry[];
      playerEntry?: LeaderboardEntry | null;
    };
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const playerEntry = data.playerEntry && typeof data.playerEntry === 'object' ? data.playerEntry : null;
    return { entries, online: true, playerEntry };
  } catch {
    const local = readLocalLeaderboard().map((e, i) => ({ ...e, rank: i + 1 }));
    const playerEntry = cleanUser
      ? (local.find((e) => e.username.trim().toLowerCase() === cleanUser.toLowerCase()) ?? null)
      : null;
    return { entries: local, online: false, playerEntry };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function submitRun(payload: SubmitRunPayload): Promise<SubmitRunResult> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 6500);
  try {
    const res = await fetch(`${API_BASE}/api/submit-run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const data = (await res.json()) as Partial<SubmitRunResult> & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const aroundEntries = Array.isArray(data.aroundEntries) ? data.aroundEntries : [];
    const totalRuns = typeof data.totalRuns === 'number' ? data.totalRuns : entries.length;
    if (entries.length > 0) writeLocalLeaderboard(entries);
    return {
      online: true,
      saved: Boolean(data.saved),
      placement: typeof data.placement === 'number' ? data.placement : null,
      entries,
      aroundEntries,
      totalRuns,
      rewardToken: data.rewardToken ?? null,
      rewardReady: Boolean(data.rewardReady),
      rewardTitle: data.rewardTitle || 'ENTER THE VOID — BONUS TRACK',
    };
  } catch (err) {
    let entries = readLocalLeaderboard();
    let placement: number | null = null;
    let saved = false;
    if (payload.fullRun && !payload.devPreview) {
      const fb = saveLocalFallbackRun(payload);
      entries = fb.entries;
      placement = fb.placement;
      saved = true;
    } else if (entries.length > 0) {
      const higher = entries.filter(
        (e) => e.score > payload.score || (e.score === payload.score && e.timeSeconds < payload.timeSeconds)
      ).length;
      placement = higher + 1;
    }
    const rankedLocal = entries.map((e, i) => ({ ...e, rank: i + 1 }));
    return {
      online: false,
      saved,
      placement,
      entries: rankedLocal,
      aroundEntries: rankedLocal,
      totalRuns: rankedLocal.length,
      rewardToken: null,
      rewardReady: false,
      rewardTitle: 'ENTER THE VOID — BONUS TRACK',
      error: err instanceof Error ? err.message : 'Offline',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function getRewardUrl(token: string, download = false): string {
  return `${API_BASE}/api/reward?token=${encodeURIComponent(token)}${download ? '&download=1' : ''}`;
}
