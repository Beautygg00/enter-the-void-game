import * as THREE from 'three';
import type { LeaderboardEntry, SubmitRunResult } from '../engine/apiClient';
import type { GraphicsMode } from '../engine/ps1Material';
import type { DialogueLine, GameLevel, LevelStats, PlayerState } from '../game/types';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export interface EndScoreBreakdown {
  baseScore: number;
  timeBonus: number;
  veloxBonus: number;
  secretBonus: number;
  cleanBonus: number;
  totalScore: number;
}

interface EndRankTier {
  min: number;
  short: string;
  name: string;
  color: string;
}

const MAX_RANK_SCALE = 50000;
const END_RANK_TIERS: EndRankTier[] = [
  { min: 0, short: 'ABOCIA', name: 'ABOCIA', color: '#8f8f88' },
  { min: 15000, short: 'TOSO', name: 'TOSO SVEGLIO', color: '#7ee081' },
  { min: 25000, short: 'PORTICI', name: 'RE DEL BAR PORTICI', color: '#f2c94c' },
  { min: 35000, short: 'FLEXIMAN', name: 'FLEXIMAN DI VIA ROMA', color: '#ff8a3d' },
  { min: 42000, short: 'SINDACO', name: 'SINDACO DI CONSELVE', color: '#e63946' },
  { min: 50000, short: 'V. ACCIAIO', name: 'VENETO D’ACCIAIO', color: '#5ce1ff' },
];

export function computeEndScoreBreakdown(
  baseScore: number,
  stats: LevelStats,
  reason: 'victory' | 'dead'
): EndScoreBreakdown {
  const base = Math.max(0, Math.round(baseScore));
  if (reason === 'dead') {
    return { baseScore: base, timeBonus: 0, veloxBonus: 0, secretBonus: 0, cleanBonus: 0, totalScore: base };
  }
  const timeBonus =
    stats.timeSeconds <= 300 ? 2500 : stats.timeSeconds <= 420 ? 1500 : stats.timeSeconds <= 540 ? 500 : 0;
  const veloxCount = Math.min(4, Math.max(0, stats.totalAutoveloxFried));
  const veloxBonus = veloxCount >= 4 ? 2000 : veloxCount * 350;
  const secretBonus = Math.max(0, stats.secretRoomsFound) * 3500;
  const cleanBonus = stats.cleanRun ? 2000 : 0;
  const totalScore = base + timeBonus + veloxBonus + secretBonus + cleanBonus;
  return { baseScore: base, timeBonus, veloxBonus, secretBonus, cleanBonus, totalScore };
}

function getRankTierForScore(score: number): EndRankTier & { index: number } {
  for (let i = END_RANK_TIERS.length - 1; i >= 0; i--) {
    if (score >= END_RANK_TIERS[i].min) return { ...END_RANK_TIERS[i], index: i };
  }
  return { ...END_RANK_TIERS[0], index: 0 };
}

function fmtPts(n: number): string {
  return Math.round(n).toLocaleString('it-IT');
}

export function computeRankBadge(scoreOrPlayer: number | PlayerState, reason: 'victory' | 'dead'): string {
  if (reason === 'dead') return 'LASCIATO AGLI SCIACALLI IN PADANIA';
  const total = typeof scoreOrPlayer === 'number' ? scoreOrPlayer : scoreOrPlayer.score;
  return getRankTierForScore(total).name;
}

export class GameHUD {
  private readonly root: HTMLElement;
  private chainEl!: HTMLImageElement;
  private radarCanvas!: HTMLCanvasElement;
  private radarCtx!: CanvasRenderingContext2D;
  private flashEl!: HTMLDivElement;
  private hpBar!: HTMLDivElement;
  private hpVal!: HTMLSpanElement;
  private spritzBar!: HTMLDivElement;
  private spritzVal!: HTMLSpanElement;
  private bladderBar!: HTMLDivElement;
  private bladderVal!: HTMLSpanElement;
  private bladderWarn!: HTMLDivElement;
  private weaponLabel!: HTMLDivElement;
  private ammoLabel!: HTMLDivElement;
  private trackLabel!: HTMLDivElement;
  private actTitleEl!: HTMLDivElement;
  private objectivesEl!: HTMLDivElement;
  private interactEl!: HTMLDivElement;
  private scoreFeedEl!: HTMLDivElement;
  private comboBoxEl!: HTMLDivElement;
  private comboMultEl!: HTMLDivElement;
  private comboFillEl!: HTMLDivElement;
  private bossHudEl!: HTMLDivElement;
  private bossNameEl!: HTMLDivElement;
  private bossShieldBar!: HTMLDivElement;
  private bossHpBar!: HTMLDivElement;
  private bookOverlayEl!: HTMLDivElement;
  private bookBodyEl!: HTMLDivElement;
  private pauseOverlayEl!: HTMLDivElement;
  private intermissionEl!: HTMLDivElement;
  private lockBannerEl!: HTMLDivElement;
  private crosshairEl!: HTMLDivElement;
  private dialogueBox!: HTMLDivElement;
  private dialoguePortrait!: HTMLImageElement;
  private dialogueSpeaker!: HTMLDivElement;
  private dialogueText!: HTMLDivElement;
  private bootScreen!: HTMLDivElement;
  private endScreen!: HTMLDivElement;
  private usernameInput!: HTMLInputElement;
  private usernameErrorEl!: HTMLDivElement;
  private bootProgressWrap!: HTMLDivElement;
  private bootProgressBar!: HTMLDivElement;
  private bootProgressText!: HTMLDivElement;
  private startBtn!: HTMLButtonElement;
  private controlsModalEl!: HTMLDivElement;
  private webglErrorOverlayEl!: HTMLDivElement;
  private webglErrorTextEl!: HTMLDivElement;
  private lbBadgeEl!: HTMLSpanElement;
  private lbListEl!: HTMLDivElement;
  private devBarEl!: HTMLDivElement;
  private devToggleBtn!: HTMLButtonElement;
  private devTestFinaleBtn!: HTMLButtonElement;
  private devResetUnlockBtn!: HTMLButtonElement;
  private endPanelEl!: HTMLDivElement;
  private endStep1El!: HTMLDivElement;
  private endStep2El!: HTMLDivElement;
  private endTgFrameEl!: HTMLImageElement;
  private endTunerCanvas!: HTMLCanvasElement;
  private endGoS2Btn!: HTMLButtonElement;
  private endBackS1Btn!: HTMLButtonElement;
  private endDeadActionsEl!: HTMLDivElement;
  private endLbStatusEl!: HTMLDivElement;
  private endLbLivePosEl!: HTMLSpanElement;
  private endLbGapEl!: HTMLSpanElement;
  private endLbToggleBtn!: HTMLButtonElement;
  private endLbClimbViewEl!: HTMLDivElement;
  private endLbRivalsEl!: HTMLDivElement;
  private endLbMeEl!: HTMLDivElement;
  private endLbTop10El!: HTMLDivElement;
  private rewardBoxEl!: HTMLDivElement;
  private rewardTitleEl!: HTMLDivElement;
  private rewardBodyEl!: HTMLDivElement;
  private assetsReady = false;

  private flashTimeout = 0;
  private endAudioCtx: AudioContext | null = null;
  private endS1Token = 0;
  private endS2Token = 0;
  private endSkipS1 = false;
  private endSkipS2 = false;
  private endActiveStep: 1 | 2 = 1;
  private endShowingTop10 = false;
  private endNeedleTrail: number[] = [];
  private endLastRun: {
    reason: 'victory' | 'dead';
    username: string;
    stats: LevelStats;
    breakdown: EndScoreBreakdown;
    finalRank: EndRankTier & { index: number };
  } | null = null;
  private endLastResult: SubmitRunResult | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.buildDOM();
  }

  private buildDOM(): void {
    this.root.innerHTML = `
      <img class="chain-frame" src="assets/textures/chrome-chain-frame.png" alt="" />
      <div class="flash-word" id="flash-word"></div>
      <div class="crosshair" id="crosshair"></div>

      <div class="hud-top-left" id="hud-tl" style="display:none">
        <div class="bar-row">
          <div class="bar-label"><span>VITA / BOCIA</span><span id="hp-val">100</span></div>
          <div class="bar-track"><div class="bar-fill bar-hp" id="hp-bar" style="width:100%"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>SPRITZ / TURBO</span><span id="spritz-val">0%</span></div>
          <div class="bar-track"><div class="bar-fill bar-spritz" id="spritz-bar" style="width:0%"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>VESCICA</span><span id="bladder-val">15%</span></div>
          <div class="bar-track"><div class="bar-fill bar-bladder" id="bladder-bar" style="width:15%"></div></div>
        </div>
        <div class="bladder-warn" id="bladder-warn" style="display:none">VESCICA PIENA [F / TASTO DX]</div>
      </div>

      <div class="radar-wrap" id="radar-wrap">
        <canvas id="radar-canvas" width="108" height="108"></canvas>
      </div>

      <div class="combo-box" id="combo-box">
        <div class="combo-mult" id="combo-mult">DEGRADO ×2</div>
        <div class="combo-track"><div class="combo-fill" id="combo-fill"></div></div>
      </div>

      <div class="boss-hud" id="boss-hud">
        <div class="boss-title" id="boss-name">IL PARÒN DELL’AMIANTO // SUV BLINDATO</div>
        <div class="bar-track"><div class="bar-fill bar-shield" id="boss-shield-bar" style="width:100%"></div></div>
        <div class="bar-track" style="margin-top:4px"><div class="bar-fill bar-hp" id="boss-hp-bar" style="width:100%"></div></div>
      </div>

      <div class="hud-top-right" id="hud-tr" style="display:none">
        <div id="act-title" style="color:#55ffff;font-weight:bold;margin-bottom:4px">ATTO 01: CONSELVE (PD)</div>
        <div id="objectives"></div>
      </div>

      <div class="hud-bottom-left" id="hud-bl" style="display:none">
        <div id="weapon-label" style="font-weight:bold;color:#ffaa33">[1] BERETTA DELLO SBIRRO</div>
        <div id="ammo-label" style="font-size:15px;font-weight:bold;margin-top:2px">12 / 24</div>
        <div style="font-size:10px;color:#9aa4ad;margin-top:4px">[Q] Spritz · [F/DX] Piscia · [V] Calcio · [1-3] Armi</div>
      </div>

      <div class="hud-bottom-right" id="hud-br" style="display:none">
        <div id="track-label" style="color:#d4af37;font-weight:bold">PAE AUDIO: SFX LIVE</div>
        <div style="font-size:10px;color:#8b949e;margin-top:2px">[P/ESC] Pausa · [TAB] Libro · [R] Ricarica · [M] Mute</div>
      </div>

      <div class="lock-banner" id="lock-banner" style="display:none">
        CLICCA QUI PER BLOCCARE IL MOUSE (oppure usa Frecce + F/Spazio)
      </div>

      <div class="interact-prompt" id="interact-prompt"></div>
      <div class="score-feed" id="score-feed"></div>

      <div class="dialogue-box" id="dialogue-box">
        <img class="dialogue-portrait" id="dialogue-portrait" alt="" />
        <div class="dialogue-content">
          <div class="dialogue-speaker" id="dialogue-speaker"></div>
          <div class="dialogue-text" id="dialogue-text"></div>
          <div class="dialogue-hint">[E] / [SPAZIO] / [CLICK] CONTINUA</div>
        </div>
      </div>

      <div class="book-overlay" id="book-overlay">
        <div class="book-panel">
          <div class="book-header">
            <div>
              <div style="font-size:11px;color:#e06438;letter-spacing:0.12em">PATRIZIA ARTENGO EDIZIONI // FASCICOLO RISERVATO</div>
              <div style="font-family:Impact,sans-serif;font-size:1.7rem;color:#fff">LIBRO NERO: IL DISCO ENTER THE VOID</div>
            </div>
            <button class="btn-primary" id="close-book-btn" style="padding:6px 12px;font-size:0.95rem">[TAB] CHIUDI</button>
          </div>
          <div id="book-body"></div>
        </div>
      </div>

      <div class="pause-overlay" id="pause-overlay">
        <div class="pause-panel">
          <div style="color:#55ffff;font-size:11px;letter-spacing:0.14em">PATRIZIA ARTENGO EDIZIONI</div>
          <div style="font-family:Impact,sans-serif;font-size:2rem;color:#fff;margin-bottom:4px">PAUSA // [PART011]</div>
          <button class="btn-primary" id="resume-btn">RIPRENDI PARTITA</button>
          <button class="btn-secondary" id="restart-act-btn">RICOMINCIA ATTO</button>
          <button class="btn-secondary" id="menu-btn">TORNA AL MENU PRINCIPALE</button>
        </div>
      </div>

      <div class="intermission-overlay" id="intermission-overlay">
        <div style="color:#55ffff;font-size:13px;letter-spacing:0.14em;margin-bottom:8px">PATRIZIA ARTENGO EDIZIONI // CARICAMENTO ATTO</div>
        <div id="intermission-title" style="font-family:Impact,sans-serif;font-size:clamp(2rem,6vw,4.5rem);color:#fff"></div>
        <div id="intermission-sub" style="color:#ffaa33;margin-top:10px;font-size:14px"></div>
      </div>

      <div class="overlay-screen" id="boot-screen">
        <div class="boot-panel">
          <div class="boot-left">
            <img class="boot-logo" src="assets/existing/pae-logo.png" alt="Patrizia Artengo Edizioni" />
            <img class="boot-cover" src="assets/existing/cover.jpeg" alt="Enter the Void Cover" />
            <button class="btn-secondary" id="open-controls-btn" style="font-size:0.9rem;padding:8px 10px">COMANDI &amp; REGOLE</button>
          </div>
          <div class="boot-center">
            <div>
              <div class="boot-kicker">PATRIZIA ARTENGO EDIZIONI PRESENTA</div>
              <h1 class="boot-title">THE VOID ENTER<br/>CONSELVE BOOTLEG</h1>
            </div>
            <div class="boot-quote">
              “IL PARÒN DELL’AMIANTO HA SEQUESTRATO IL DISCO “ENTER THE VOID” A CONSELVE. BEVI SPRITZ, FAI DEGRADO E RIPRENDITELO.”
            </div>
            <div class="username-box">
              <div class="username-label">
                <span>NOME UTENTE (CLASSIFICA CONSELVE)</span>
                <span>2–16 CARATTERI</span>
              </div>
              <input
                type="text"
                id="username-input"
                class="username-input"
                maxlength="16"
                autocomplete="nickname"
                placeholder="Inserisci il tuo nome (es. Bocia99)..."
              />
              <div class="username-error" id="username-error"></div>
            </div>
            <div class="boot-progress-wrap" id="boot-progress-wrap">
              <div class="boot-progress-track"><div class="boot-progress-bar" id="boot-progress-bar"></div></div>
              <div class="boot-progress-text" id="boot-progress-text">CARICAMENTO ASSET 3D: 0%</div>
            </div>
            <div class="boot-mobile-note" id="boot-mobile-note"></div>
            <button class="btn-primary" id="start-btn" disabled>CARICAMENTO ASSET...</button>
            <div class="roadmap-strip">
              <div class="roadmap-item live" data-act="1"><b>01 PIAZZA CONSELVE</b><br/><span>[SBLOCCATO]</span></div>
              <div class="roadmap-item locked" data-act="2"><b>02 SUPERMERCATO</b><br/><span>[BLOCCATO]</span></div>
              <div class="roadmap-item locked" data-act="3"><b>03 CAPANNONE &amp; BOSS</b><br/><span>[BLOCCATO]</span></div>
            </div>
            <div class="dev-bar" id="dev-bar">
              <span style="color:#55ffff;font-weight:bold">DEV:</span>
              <button class="dev-pill" id="dev-toggle-btn" type="button">DEV MODE: ON</button>
              <button class="dev-pill" id="dev-test-finale-btn" type="button">TESTA FINALE + PREMIO</button>
              <button class="dev-pill" id="dev-reset-unlock-btn" type="button">RESET SBLOCCHI</button>
            </div>
          </div>
          <div class="boot-leaderboard">
            <div class="lb-header">
              <span id="lb-title">CLASSIFICA CONSELVE</span>
              <span class="lb-badge" id="lb-badge">ONLINE</span>
            </div>
            <div class="lb-list" id="lb-list">
              <div class="lb-empty">Caricamento classifica...</div>
            </div>
            <div style="font-size:9.5px;color:#7d8691;line-height:1.35;margin-top:auto">
              Scorri per vedere tutta la classifica. Ogni run da <b>Atto 1</b> entra in classifica; completa tutti e 3 gli Atti per sbloccare la <b>traccia regalo segreta</b>.
            </div>
          </div>
        </div>
      </div>

      <div class="book-overlay" id="controls-modal" style="z-index:35">
        <div class="book-panel" style="width:min(600px,94vw);border-color:#55ffff;background:#090c11">
          <div class="book-header" style="border-color:#55ffff">
            <div>
              <div style="font-size:11px;color:#55ffff;letter-spacing:0.12em">MANUALE DI SOPRAVVIVENZA PADANA</div>
              <div style="font-family:Impact,sans-serif;font-size:1.5rem;color:#fff">COMANDI &amp; REGOLE</div>
            </div>
            <button class="btn-primary" id="close-controls-btn" style="padding:6px 12px;font-size:0.95rem">CHIUDI</button>
          </div>
          <div class="controls-grid">
            <div><b>WASD</b> — Muovi il bocia</div>
            <div><b>Mouse / Frecce</b> — Guarda</div>
            <div><b>Click SX / Spazio</b> — Spara / Mena</div>
            <div><b>V / Shift</b> — Calcio / Carrelli</div>
            <div><b>Q</b> — Bevi Spritz (Turbo + Cura)</div>
            <div><b>F / Click DX</b> — Piscia (Pozze + Corto)</div>
            <div><b>E / TAB</b> — Parla / Libro Nero PAE</div>
            <div><b>1-4 / R</b> — Armi / Ricarica</div>
            <div><b>N / M</b> — Cambia Traccia / Mute</div>
            <div><b>P / ESC</b> — Pausa / Menu</div>
          </div>
          <div style="font-size:12px;color:#b7bec4;margin-top:12px;line-height:1.45">
            • Gli Atti vanno giocati in ordine (<b>1 → 2 → 3</b>): una volta raggiunto un Atto resta sbloccato.<br/>
            • Ogni partita avviata dall’<b>Atto 01</b> registra il punteggio in classifica (anche se muori); completa tutti e 3 gli Atti fino alla sconfitta del <b>SUV Blindato</b> per ricevere la <b>traccia premio segreta</b> nella schermata TeleConselve.
          </div>
        </div>
      </div>

      <div class="overlay-screen" id="webgl-error-overlay" style="display:none;z-index:45">
        <div class="webgl-error-card">
          <div style="color:#ff4514;font-family:Impact,sans-serif;font-size:1.7rem">ERRORE GRAFICO WEBGL</div>
          <div id="webgl-error-text" style="font-size:13px;line-height:1.45;color:#d6dce2">
            Il contesto grafico WebGL è stato interrotto o non è supportato da questo browser.
          </div>
          <button class="btn-primary" type="button" onclick="window.location.reload()">RICARICA PAGINA</button>
        </div>
      </div>

      <div class="overlay-screen" id="end-screen" style="display:none">
        <div class="end-panel" id="end-panel">
          <!-- SCHERMATA 1: TELECONSELVE + VERBALE + SINTONIZZATORE RANGO -->
          <div class="end-step" id="end-step-1">
            <div class="end-topbar">
              <span class="end-topbar-left" id="end-headline">TELECONSELVE · EDIZIONE STRAORDINARIA</span>
              <span class="end-topbar-right" id="end-status-right">DISCO LIBERATO</span>
            </div>
            <div class="tg-frame-wrap">
              <img class="tg-frame" id="end-tg-frame" src="assets/existing/frames/teleconselve-pae.jpg" alt="TeleConselve" />
            </div>

            <div class="end-tally-section">
              <div class="end-tally-row">
                <span class="end-tally-label">TEMPO</span>
                <span class="end-tally-dots"></span>
                <span class="end-tally-val" id="end-v-time">--:--</span>
                <span class="end-tally-bonus" id="end-b-time"></span>
              </div>
              <div class="end-tally-row">
                <span class="end-tally-label">VELOX &amp; CASSE</span>
                <span class="end-tally-dots"></span>
                <span class="end-tally-val" id="end-v-velox">- / 4</span>
                <span class="end-tally-bonus" id="end-b-velox"></span>
              </div>
              <div class="end-tally-row">
                <span class="end-tally-label">STANZE SEGRETE</span>
                <span class="end-tally-dots"></span>
                <span class="end-tally-val" id="end-v-secret">- / 2</span>
                <span class="end-tally-bonus" id="end-b-secret"></span>
              </div>
              <div class="end-tally-row">
                <span class="end-tally-label">LITRI DI PISCIO</span>
                <span class="end-tally-dots"></span>
                <span class="end-tally-val" id="end-v-pee" style="color:#e5d283">---</span>
                <span class="end-tally-bonus"></span>
              </div>
              <div class="end-tally-row">
                <span class="end-tally-label" style="color:#f0f0e8;font-weight:700">TOTALE<span class="end-tally-sub" id="end-v-substats"></span></span>
                <span class="end-tally-dots"></span>
                <span class="end-total-val" id="end-v-score">0</span>
              </div>
            </div>

            <div class="end-rank-zone" id="end-rank-zone">
              <div class="end-tuner-head">
                <span>SINTONIA RANGO</span>
                <span id="end-tuner-readout" style="color:#f0f0e8;font-weight:700">0 / 50.000</span>
              </div>
              <canvas class="end-tuner-canvas" id="end-tuner-canvas"></canvas>
              <div class="end-verdict-wrap">
                <div class="rank-badge" id="end-rank">---</div>
                <div class="end-verdict-sub" id="end-verdict-sub">CLICCA O PREMI SPAZIO PER SALTARE</div>
              </div>
            </div>

            <div class="end-footer">
              <button class="end-btn-solid end-btn-full" id="end-go-s2-btn" type="button">
                AVANTI → TRACCIA PREMIO &amp; CLASSIFICA
              </button>
              <div id="end-dead-actions" style="display:none;width:100%;gap:8px;justify-content:space-between;align-items:center">
                <button class="end-btn-solid" id="end-dead-replay-btn" type="button" style="flex:1">RIGIOCA DALL’ATTO 01</button>
                <button class="end-btn-ghost" id="end-dead-lb-btn" type="button">CLASSIFICA</button>
                <button class="end-btn-ghost" id="end-dead-menu-btn" type="button">MENU</button>
              </div>
            </div>
          </div>

          <!-- SCHERMATA 2: TRACCIA PREMIO + SCALATA CLASSIFICA REALE -->
          <div class="end-step hidden" id="end-step-2">
            <div class="end-topbar">
              <span class="end-topbar-left">PREMIO &amp; CLASSIFICA CONSELVE</span>
              <span class="end-topbar-right" id="end-s2-rank-summary">---</span>
            </div>

            <div class="reward-box" id="reward-box" style="display:none">
              <img class="reward-cover-thumb" src="assets/existing/cover.jpeg" alt="Enter the Void" />
              <div class="reward-meta">
                <span class="reward-tag">PREMIO SBLOCCATO · ATTO 1→3</span>
                <div class="reward-box-title" id="reward-title">TRACCIA SEGRETA BONUS</div>
                <div id="reward-body" style="font-size:11.5px;color:#c2d4de;line-height:1.35"></div>
              </div>
            </div>

            <div class="end-lb-section">
              <div class="end-lb-head">
                <div class="end-lb-pos-wrap">
                  <span>POSIZIONE</span>
                  <span class="end-lb-live-pos" id="end-lb-live-pos">---</span>
                </div>
                <div class="end-lb-right-meta">
                  <span class="end-lb-gap" id="end-lb-gap"></span>
                  <button class="end-btn-ghost" id="end-lb-toggle-btn" type="button" style="padding:3px 8px;font-size:11px">TUTTA</button>
                </div>
              </div>
              <div class="end-lb-status-note" id="end-lb-status">Aggiornamento classifica...</div>

              <div class="end-lb-viewport" id="end-lb-climb-view">
                <div class="end-lb-track" id="end-lb-rivals"></div>
                <div class="end-lb-row-me" id="end-lb-me" style="display:none"></div>
              </div>

              <div class="end-lb-top10 hidden" id="end-lb-top10"></div>
            </div>

            <div class="end-footer">
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="end-btn-solid" id="replay-btn" type="button">RIGIOCA DALL’ATTO 01</button>
                <button class="end-btn-ghost" id="end-menu-btn" type="button">MENU</button>
              </div>
              <button class="end-btn-ghost" id="end-back-s1-btn" type="button">← RISULTATO</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.chainEl = this.root.querySelector('.chain-frame')!;
    this.radarCanvas = this.root.querySelector('#radar-canvas')!;
    this.radarCtx = this.radarCanvas.getContext('2d')!;
    this.flashEl = this.root.querySelector('#flash-word')!;
    this.hpBar = this.root.querySelector('#hp-bar')!;
    this.hpVal = this.root.querySelector('#hp-val')!;
    this.spritzBar = this.root.querySelector('#spritz-bar')!;
    this.spritzVal = this.root.querySelector('#spritz-val')!;
    this.bladderBar = this.root.querySelector('#bladder-bar')!;
    this.bladderVal = this.root.querySelector('#bladder-val')!;
    this.bladderWarn = this.root.querySelector('#bladder-warn')!;
    this.weaponLabel = this.root.querySelector('#weapon-label')!;
    this.ammoLabel = this.root.querySelector('#ammo-label')!;
    this.trackLabel = this.root.querySelector('#track-label')!;
    this.actTitleEl = this.root.querySelector('#act-title')!;
    this.objectivesEl = this.root.querySelector('#objectives')!;
    this.interactEl = this.root.querySelector('#interact-prompt')!;
    this.scoreFeedEl = this.root.querySelector('#score-feed')!;
    this.comboBoxEl = this.root.querySelector('#combo-box')!;
    this.comboMultEl = this.root.querySelector('#combo-mult')!;
    this.comboFillEl = this.root.querySelector('#combo-fill')!;
    this.bossHudEl = this.root.querySelector('#boss-hud')!;
    this.bossNameEl = this.root.querySelector('#boss-name')!;
    this.bossShieldBar = this.root.querySelector('#boss-shield-bar')!;
    this.bossHpBar = this.root.querySelector('#boss-hp-bar')!;
    this.bookOverlayEl = this.root.querySelector('#book-overlay')!;
    this.bookBodyEl = this.root.querySelector('#book-body')!;
    this.pauseOverlayEl = this.root.querySelector('#pause-overlay')!;
    this.intermissionEl = this.root.querySelector('#intermission-overlay')!;
    this.lockBannerEl = this.root.querySelector('#lock-banner')!;
    this.crosshairEl = this.root.querySelector('#crosshair')!;
    this.dialogueBox = this.root.querySelector('#dialogue-box')!;
    this.dialoguePortrait = this.root.querySelector('#dialogue-portrait')!;
    this.dialogueSpeaker = this.root.querySelector('#dialogue-speaker')!;
    this.dialogueText = this.root.querySelector('#dialogue-text')!;
    this.bootScreen = this.root.querySelector('#boot-screen')!;
    this.endScreen = this.root.querySelector('#end-screen')!;
    this.usernameInput = this.root.querySelector('#username-input')!;
    this.usernameErrorEl = this.root.querySelector('#username-error')!;
    this.bootProgressWrap = this.root.querySelector('#boot-progress-wrap')!;
    this.bootProgressBar = this.root.querySelector('#boot-progress-bar')!;
    this.bootProgressText = this.root.querySelector('#boot-progress-text')!;
    this.startBtn = this.root.querySelector('#start-btn')!;
    this.controlsModalEl = this.root.querySelector('#controls-modal')!;
    this.webglErrorOverlayEl = this.root.querySelector('#webgl-error-overlay')!;
    this.webglErrorTextEl = this.root.querySelector('#webgl-error-text')!;
    this.lbBadgeEl = this.root.querySelector('#lb-badge')!;
    this.lbListEl = this.root.querySelector('#lb-list')!;
    this.devBarEl = this.root.querySelector('#dev-bar')!;
    this.devToggleBtn = this.root.querySelector('#dev-toggle-btn')!;
    this.devTestFinaleBtn = this.root.querySelector('#dev-test-finale-btn')!;
    this.devResetUnlockBtn = this.root.querySelector('#dev-reset-unlock-btn')!;
    this.endPanelEl = this.root.querySelector('#end-panel')!;
    this.endStep1El = this.root.querySelector('#end-step-1')!;
    this.endStep2El = this.root.querySelector('#end-step-2')!;
    this.endTgFrameEl = this.root.querySelector('#end-tg-frame')!;
    this.endTunerCanvas = this.root.querySelector('#end-tuner-canvas')!;
    this.endGoS2Btn = this.root.querySelector('#end-go-s2-btn')!;
    this.endBackS1Btn = this.root.querySelector('#end-back-s1-btn')!;
    this.endDeadActionsEl = this.root.querySelector('#end-dead-actions')!;
    this.endLbStatusEl = this.root.querySelector('#end-lb-status')!;
    this.endLbLivePosEl = this.root.querySelector('#end-lb-live-pos')!;
    this.endLbGapEl = this.root.querySelector('#end-lb-gap')!;
    this.endLbToggleBtn = this.root.querySelector('#end-lb-toggle-btn')!;
    this.endLbClimbViewEl = this.root.querySelector('#end-lb-climb-view')!;
    this.endLbRivalsEl = this.root.querySelector('#end-lb-rivals')!;
    this.endLbMeEl = this.root.querySelector('#end-lb-me')!;
    this.endLbTop10El = this.root.querySelector('#end-lb-top10')!;
    this.rewardBoxEl = this.root.querySelector('#reward-box')!;
    this.rewardTitleEl = this.root.querySelector('#reward-title')!;
    this.rewardBodyEl = this.root.querySelector('#reward-body')!;

    this.root.querySelector('#open-controls-btn')!.addEventListener('click', () => {
      this.controlsModalEl.style.display = 'flex';
    });
    this.root.querySelector('#close-controls-btn')!.addEventListener('click', () => {
      this.controlsModalEl.style.display = 'none';
    });
    this.usernameInput.addEventListener('input', () => {
      this.usernameErrorEl.textContent = '';
    });

    this.endGoS2Btn.addEventListener('click', () => {
      this.playEndClick(620, 0.045, 0.04);
      this.showEndStep(2);
    });
    this.root.querySelector('#end-dead-lb-btn')!.addEventListener('click', () => {
      this.playEndClick(620, 0.045, 0.04);
      this.showEndStep(2);
    });
    this.endBackS1Btn.addEventListener('click', () => {
      this.playEndClick(420, 0.04, 0.035);
      this.showEndStep(1, false);
    });
    this.endLbToggleBtn.addEventListener('click', () => {
      this.endShowingTop10 = !this.endShowingTop10;
      this.endLbClimbViewEl.classList.toggle('hidden', this.endShowingTop10);
      this.endLbTop10El.classList.toggle('hidden', !this.endShowingTop10);
      const posTxt = this.endLastResult?.placement ? `#${this.endLastResult.placement}` : 'TU';
      this.endLbToggleBtn.textContent = this.endShowingTop10 ? `MIA POS. (${posTxt})` : 'TUTTA';
    });
    this.endPanelEl.addEventListener('click', (e) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest('button, a, audio')) return;
      if (this.endActiveStep === 1) this.endSkipS1 = true;
      else this.endSkipS2 = true;
    });
    window.addEventListener('keydown', (e) => {
      if (this.endScreen.style.display === 'none') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.endActiveStep === 1) this.endSkipS1 = true;
        else this.endSkipS2 = true;
      } else if (e.code === 'Enter' && this.endActiveStep === 1 && this.endLastRun?.reason === 'victory') {
        e.preventDefault();
        this.showEndStep(2);
      }
    });
    window.addEventListener('resize', () => {
      if (this.endScreen.style.display !== 'none' && this.endActiveStep === 1 && this.endLastRun) {
        this.drawEndTuner(this.endLastRun.breakdown.totalScore, true);
      }
    });
  }

  public onStart(cb: (act: 1 | 2 | 3) => void): void {
    this.root.querySelector('#start-btn')!.addEventListener('click', () => cb(1));
    this.root.querySelectorAll<HTMLElement>('.roadmap-item[data-act]').forEach((el) => {
      el.addEventListener('click', () => {
        const act = Number(el.dataset.act) as 1 | 2 | 3;
        cb(act);
      });
    });
  }

  public onCloseBook(cb: () => void): void {
    this.root.querySelector('#close-book-btn')!.addEventListener('click', cb);
  }

  public onResume(cb: () => void): void {
    this.root.querySelector('#resume-btn')!.addEventListener('click', cb);
  }

  public onRestartAct(cb: () => void): void {
    this.root.querySelector('#restart-act-btn')!.addEventListener('click', cb);
  }

  public onReturnToMenu(cb: () => void): void {
    this.root.querySelector('#menu-btn')!.addEventListener('click', cb);
    this.root.querySelector('#end-menu-btn')!.addEventListener('click', cb);
    this.root.querySelector('#end-dead-menu-btn')!.addEventListener('click', cb);
  }

  public onReplay(cb: () => void): void {
    this.root.querySelector('#replay-btn')!.addEventListener('click', cb);
    this.root.querySelector('#end-dead-replay-btn')!.addEventListener('click', cb);
  }

  public onLockBannerClick(cb: () => void): void {
    this.lockBannerEl.addEventListener('click', cb);
  }

  public onDialogueAdvance(cb: () => void): void {
    this.dialogueBox.addEventListener('click', cb);
  }

  public showPlayHUD(show: boolean): void {
    const mode = show ? 'block' : 'none';
    for (const id of ['#hud-tl', '#hud-tr', '#hud-bl', '#hud-br', '#radar-wrap']) {
      (this.root.querySelector(id) as HTMLElement).style.display = mode;
    }
    this.crosshairEl.style.display = mode;
    if (!show) {
      this.lockBannerEl.style.display = 'none';
      this.comboBoxEl.style.display = 'none';
      this.bossHudEl.style.display = 'none';
    }
  }

  public stopRewardAudio(): void {
    this.endS1Token++;
    this.endS2Token++;
    const audioEl = this.rewardBodyEl.querySelector<HTMLAudioElement>('#reward-audio');
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
      audioEl.removeAttribute('src');
      audioEl.load();
    }
    this.rewardBodyEl.innerHTML = '';
    this.rewardBoxEl.style.display = 'none';
  }

  public hideBootScreen(): void {
    this.stopRewardAudio();
    this.bootScreen.style.display = 'none';
    this.endScreen.style.display = 'none';
    this.pauseOverlayEl.style.display = 'none';
  }

  public showBootScreen(): void {
    this.stopRewardAudio();
    this.showPlayHUD(false);
    this.showDialogue(null);
    this.bookOverlayEl.style.display = 'none';
    this.pauseOverlayEl.style.display = 'none';
    this.endScreen.style.display = 'none';
    this.intermissionEl.style.display = 'none';
    this.bootScreen.style.display = 'flex';
  }

  public showPause(show: boolean): void {
    this.pauseOverlayEl.style.display = show ? 'flex' : 'none';
  }

  public setLockBanner(visible: boolean): void {
    this.lockBannerEl.style.display = visible ? 'block' : 'none';
  }

  public onDevToggle(cb: () => void): void {
    this.devToggleBtn.addEventListener('click', cb);
  }

  public onDevTestFinale(cb: () => void): void {
    this.devTestFinaleBtn.addEventListener('click', cb);
  }

  public onDevResetUnlock(cb: () => void): void {
    this.devResetUnlockBtn.addEventListener('click', cb);
  }

  public getUsernameInput(): string {
    return this.usernameInput.value;
  }

  public setUsernameInput(val: string): void {
    this.usernameInput.value = val;
  }

  public setUsernameError(msg: string): void {
    this.usernameErrorEl.textContent = msg;
  }

  public focusUsername(): void {
    this.usernameInput.focus();
  }

  public setBootProgress(loaded: number, total: number): void {
    const pct = total <= 0 ? 100 : Math.min(100, Math.round((loaded / total) * 100));
    this.bootProgressBar.style.width = `${pct}%`;
    if (pct >= 100) {
      this.assetsReady = true;
      this.bootProgressText.textContent = 'ASSET 3D PRONTI (100%)';
      this.bootProgressWrap.style.opacity = '0.7';
      this.startBtn.disabled = false;
      this.startBtn.textContent = 'AVVIA BOOTLEG [DA ATTO 01]';
    } else {
      this.assetsReady = false;
      this.bootProgressText.textContent = `CARICAMENTO ASSET 3D: ${pct}% (${loaded}/${total})`;
      this.bootProgressWrap.style.opacity = '1';
      this.startBtn.disabled = true;
      this.startBtn.textContent = `CARICAMENTO ${pct}%...`;
    }
  }

  public isAssetsReady(): boolean {
    return this.assetsReady;
  }

  public updateProgressionUI(unlockedAct: 1 | 2 | 3, devMode: boolean, devEligible: boolean): void {
    this.devBarEl.classList.toggle('visible', devEligible);
    if (devEligible) {
      this.devToggleBtn.textContent = devMode ? 'DEV MODE: ON' : 'DEV MODE: OFF';
      this.devToggleBtn.classList.toggle('off', !devMode);
    }

    this.root.querySelectorAll<HTMLElement>('.roadmap-item[data-act]').forEach((el) => {
      const act = Number(el.dataset.act) as 1 | 2 | 3;
      const unlocked = devMode || act <= unlockedAct;
      const labelSpan = el.querySelector('span');
      el.classList.remove('live', 'locked', 'dev-unlocked');
      if (act <= unlockedAct) {
        el.classList.add('live');
        if (labelSpan) labelSpan.textContent = '[SBLOCCATO]';
      } else if (devMode) {
        el.classList.add('dev-unlocked');
        if (labelSpan) labelSpan.textContent = '[DEV: SBLOCCATO]';
      } else {
        el.classList.add('locked');
        if (labelSpan) labelSpan.textContent = '[BLOCCATO 🔒]';
      }
      el.dataset.unlocked = unlocked ? '1' : '0';
    });
  }

  private renderLeaderboardRows(
    targetEl: HTMLElement,
    entries: LeaderboardEntry[],
    limit: number,
    highlightName?: string,
    playerEntry?: LeaderboardEntry | null
  ): void {
    if (entries.length === 0) {
      targetEl.innerHTML = '<div class="lb-empty">Nessuna run registrata.<br/>Completa Atto 1 → 3 per primo!</div>';
      return;
    }
    const normHighlight = highlightName?.trim().toLowerCase();
    const topSlice = entries.slice(0, limit);
    let foundInTop = false;
    let markedBestMe = false;

    const buildRow = (entry: LeaderboardEntry, pos: number, extraCls = ''): string => {
      const isMe = Boolean(normHighlight && entry.username.trim().toLowerCase() === normHighlight);
      let isBestMe = false;
      if (isMe && pos <= limit) {
        foundInTop = true;
        if (!markedBestMe) {
          markedBestMe = true;
          isBestMe = true;
        }
      }
      const tier = getRankTierForScore(entry.score);
      const cls = ['lb-row', pos === 1 ? 'top1' : '', isMe ? 'me' : '', isBestMe ? 'me-best' : '', extraCls]
        .filter(Boolean)
        .join(' ');
      return `<div class="${cls}" style="border-left:3px solid ${tier.color};padding-left:7px">
        <div class="lb-row-top">
          <span class="lb-pos" style="color:${tier.color}">#${pos}</span>
          <span class="lb-name" title="${escapeHtml(entry.username)} · ${escapeHtml(tier.name)}">${escapeHtml(entry.username)}</span>
          <span class="lb-score" style="color:${tier.color}">${fmtPts(entry.score)}</span>
        </div>
        <div class="lb-row-meta">
          <span class="lb-rank-tag" style="color:${tier.color};border:1px solid ${tier.color}55">${tier.short}</span>
          <span class="lb-time">${isBestMe ? 'TU · ' : ''}${formatDuration(entry.timeSeconds)}</span>
        </div>
      </div>`;
    };

    let html = topSlice
      .map((entry, idx) => buildRow(entry, typeof entry.rank === 'number' ? entry.rank : idx + 1))
      .join('');

    // If the player's best run sits outside the loaded entries, pin their real position underneath.
    if (!foundInTop && playerEntry && typeof playerEntry.rank === 'number' && playerEntry.rank > topSlice.length) {
      html += `<div class="lb-pinned-sep">··· TUA POSIZIONE ···</div>`;
      html += buildRow(playerEntry, playerEntry.rank, 'me me-best pinned');
    } else if (!foundInTop && normHighlight) {
      const deeperIdx = entries.findIndex((e) => e.username.trim().toLowerCase() === normHighlight);
      if (deeperIdx >= limit) {
        const entry = entries[deeperIdx];
        const pos = typeof entry.rank === 'number' ? entry.rank : deeperIdx + 1;
        html += `<div class="lb-pinned-sep">··· TUA POSIZIONE ···</div>`;
        html += buildRow(entry, pos, 'me me-best pinned');
      }
    }

    targetEl.innerHTML = html;
  }

  public renderBootLeaderboard(
    entries: LeaderboardEntry[],
    online: boolean,
    highlightName?: string,
    playerEntry?: LeaderboardEntry | null,
    _totalRuns?: number
  ): void {
    this.lbBadgeEl.textContent = online ? 'ONLINE' : 'LOCALE';
    this.lbBadgeEl.classList.toggle('offline', !online);
    this.renderLeaderboardRows(this.lbListEl, entries, entries.length || 200, highlightName, playerEntry);
  }

  public showWebGLError(message: string | null): void {
    if (!message) {
      this.webglErrorOverlayEl.style.display = 'none';
      return;
    }
    this.webglErrorTextEl.textContent = message;
    this.webglErrorOverlayEl.style.display = 'flex';
  }

  public setTrackName(name: string | null): void {
    this.trackLabel.textContent = name ? `♫ NO LABEL: ${name}` : 'PAE AUDIO: SFX LIVE';
  }

  public setGraphicsLabel(mode: GraphicsMode): void {
    const el = this.root.querySelector('#gfx-label');
    if (!el) return;
    el.textContent = mode === 'ps2' ? '[G] GRAFICA: PS2 (960×540)' : '[G] GRAFICA: HD';
  }

  public showBook(show: boolean, world?: GameLevel, stats?: LevelStats): void {
    this.bookOverlayEl.style.display = show ? 'flex' : 'none';
    if (!show || !world || !stats) return;
    const obj = world.getObjectives(stats);
    this.bookBodyEl.innerHTML = `
      <div style="font-size:13px;line-height:1.45;margin-bottom:10px">
        <b>MISSIONE ATTUALE — ${world.title}</b><br/>
        ${obj.lines.map((l) => `${l.ok ? '[OK]' : '[ ]'} ${l.text}`).join(' · ')}
      </div>
      <div class="book-grid">
        <div class="book-card"><b>NO LABEL</b><br/>Produttore di Veneto d’Acciaio, Cyberpadania e fondatore di Patrizia Artengo Edizioni. Ti ha messo in mano il fascicolo sotto i portici di Conselve.</div>
        <div class="book-card"><b>LA SERTE</b><br/>Veneto d’Acciaio, ha un legame controverso col paròn dell’amianto. Ti apre il passaggio al Supermercato Ciano e ti rifornisce di colpi.</div>
        <div class="book-card"><b>SICKMATTEO665½</b><br/>La costola bolognese di Veneto d’Acciaio. Occhialini ovali, cargo, Salomon. La sua gentilezza contrasta l’eteropessimismo.</div>
        <div class="book-card"><b>JOAQUIM MERDAVIC</b><br/>Grezzo liricista contemporaneo, unico membro di Veneto d’Acciaio riemigrato in Lombardia. Tifa Fleximan.</div>
        <div class="book-card"><b>YANEEZ</b><br/>L’apripista. Il primo di Veneto d’Acciaio a farlo. Non si conosce il suo volto e non presenzia mai ai concerti a causa di motivi di natura mai chiarita. Viene rappresentato metaforicamente dalla figura di Marco Polo.</div>
        <div class="book-card"><b>EL VECIO MARITAN</b><br/>Custode dei campi veneti col bastone contro i cani randagi.</div>
        <div class="book-card"><b>IL PARÒN DELL’AMIANTO</b><br/>Tiene sequestrato il disco “Enter the Void” dentro il SUV Blindato al Capannone Nord.</div>
      </div>
    `;
  }

  public showIntermission(title: string, subtitle: string): void {
    this.root.querySelector('#intermission-title')!.textContent = title;
    this.root.querySelector('#intermission-sub')!.textContent = subtitle;
    this.intermissionEl.style.display = 'flex';
  }

  public hideIntermission(): void {
    this.intermissionEl.style.display = 'none';
  }

  public triggerFlash(word: string, durationMs = 200): void {
    this.flashEl.textContent = word;
    this.flashEl.classList.add('active');
    window.clearTimeout(this.flashTimeout);
    this.flashTimeout = window.setTimeout(() => {
      this.flashEl.classList.remove('active');
    }, durationMs);
  }

  public pushToast(text: string): void {
    const el = document.createElement('div');
    el.className = 'score-toast';
    el.textContent = text;
    this.scoreFeedEl.prepend(el);
    while (this.scoreFeedEl.children.length > 5) {
      this.scoreFeedEl.lastChild?.remove();
    }
    window.setTimeout(() => el.remove(), 3200);
  }

  public setPrompt(text: string | null): void {
    if (!text) {
      this.interactEl.style.display = 'none';
      return;
    }
    this.interactEl.textContent = text;
    this.interactEl.style.display = 'block';
  }

  public showDialogue(line: DialogueLine | null): void {
    if (!line) {
      this.dialogueBox.style.display = 'none';
      return;
    }
    if (line.portraitUrl) {
      this.dialoguePortrait.src = line.portraitUrl.replace(/^\//, '');
      this.dialoguePortrait.style.borderColor = line.color;
      this.dialoguePortrait.style.display = 'block';
    } else {
      this.dialoguePortrait.style.display = 'none';
    }
    this.dialogueSpeaker.textContent = line.speaker;
    this.dialogueSpeaker.style.color = line.color;
    this.dialogueText.textContent = line.text;
    this.dialogueBox.style.display = 'flex';
  }

  public update(
    player: PlayerState,
    stats: LevelStats,
    world: GameLevel,
    nowSec: number,
    showBossHud = false
  ): void {
    const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
    this.hpBar.style.width = `${hpPct}%`;
    this.hpVal.textContent = `${Math.ceil(player.hp)}`;

    const drunkPct = Math.round(player.drunk * 100);
    this.spritzBar.style.width = `${drunkPct}%`;
    if (player.drunk >= 0.72) {
      this.spritzBar.style.background = '#ff2a6d';
      this.spritzVal.textContent = `${drunkPct}% SBRONZO! PISCIA [F] (${player.spritzBottles})`;
    } else {
      this.spritzBar.style.background = '';
      this.spritzVal.textContent = `${drunkPct}% (${player.spritzBottles} scorte)`;
    }

    const bladderPct = Math.round(player.bladder * 100);
    this.bladderBar.style.width = `${bladderPct}%`;
    this.bladderVal.textContent = `${bladderPct}%`;
    this.bladderWarn.style.display = player.bladder >= 0.85 ? 'block' : 'none';

    if (player.combo > 1 && player.comboTimer > 0) {
      this.comboBoxEl.style.display = 'block';
      this.comboMultEl.textContent = `DEGRADO ×${player.combo}`;
      this.comboFillEl.style.width = `${Math.max(0, Math.min(100, (player.comboTimer / 4.2) * 100))}%`;
    } else {
      this.comboBoxEl.style.display = 'none';
    }

    if (!showBossHud) {
      this.bossHudEl.style.display = 'none';
    } else if (world.boss && world.boss.state === 'wreck') {
      const paron = world.enemies.find((e) => e.id === 'paron-boss' && e.state !== 'dead');
      if (paron) {
        this.bossHudEl.style.display = 'block';
        this.bossNameEl.textContent = 'IL PARÒN DELL’AMIANTO // A PIEDI';
        this.bossShieldBar.style.width = '0%';
        this.bossHpBar.style.width = `${Math.max(0, (paron.hp / paron.maxHp) * 100)}%`;
      } else {
        this.bossHudEl.style.display = 'none';
      }
    } else if (world.boss && world.boss.state !== 'dead') {
      this.bossHudEl.style.display = 'block';
      if (world.boss.blackoutActive) {
        const fried = world.autoveloxes.filter((a) => a.destroyed).length;
        this.bossNameEl.textContent = `BLACKOUT! PISCIA SUI QUADRI ELETTRICI (${fried}/${world.autoveloxes.length})`;
      } else if (world.boss.state === 'staggered') {
        this.bossNameEl.textContent = 'SCUDI IN CORTO — COLPISCI ORA!';
      } else if (world.boss.phase === 2) {
        this.bossNameEl.textContent = 'IL PARÒN DELL’AMIANTO // FASE 2';
      } else {
        this.bossNameEl.textContent = world.boss.name;
      }
      this.bossShieldBar.style.width = `${Math.max(0, (world.boss.shield / world.boss.maxShield) * 100)}%`;
      this.bossHpBar.style.width = `${Math.max(0, (world.boss.hp / world.boss.maxHp) * 100)}%`;
    } else {
      this.bossHudEl.style.display = 'none';
    }

    const pulse = 1.045 + player.drunk * 0.02 * Math.sin(nowSec * 5);
    this.chainEl.style.transform = `scale(${pulse.toFixed(3)})`;

    if (player.activeWeapon === 'pistol') {
      this.weaponLabel.textContent = '[1] BERETTA DELLO SBIRRO';
      this.ammoLabel.textContent =
        player.reloadingUntil > nowSec ? 'RICARICA...' : `${player.magAmmo} / ${player.ammo}`;
    } else if (player.activeWeapon === 'bottle') {
      this.weaponLabel.textContent = '[2] BOTTIGLIA CAMPARI';
      this.ammoLabel.textContent = 'MISCHIA (STORDISCE)';
    } else if (player.activeWeapon === 'stick') {
      this.weaponLabel.textContent = '[3] BASTONE DEL VECIO';
      this.ammoLabel.textContent = 'MISCHIA (ANTI-CANI)';
    }

    this.actTitleEl.textContent = world.shortTitle;
    const obj = world.getObjectives(stats);
    const line = (ok: boolean, txt: string): string =>
      `<div class="${ok ? 'obj-done' : 'obj-pending'}">${ok ? '[OK]' : '[ ]'} ${txt}</div>`;

    this.objectivesEl.innerHTML = [
      ...obj.lines.map((l) => line(l.ok, l.text)),
      line(false, obj.exitHint),
      `<div style="color:#ffaa33;margin-top:4px;font-weight:bold">SCORE: ${player.score}</div>`,
    ].join('');
  }

  public drawRadar(playerPos: THREE.Vector3, yaw: number, world: GameLevel, nowSec: number): void {
    const ctx = this.radarCtx;
    const size = 108;
    const half = size * 0.5;
    const range = 42;
    const scale = half / range;

    ctx.fillStyle = '#06120c';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(68, 221, 136, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, 20, 0, Math.PI * 2);
    ctx.arc(half, half, 40, 0, Math.PI * 2);
    ctx.moveTo(half, 0);
    ctx.lineTo(half, size);
    ctx.moveTo(0, half);
    ctx.lineTo(size, half);
    ctx.stroke();

    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const toRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - playerPos.x;
      const dz = wz - playerPos.z;
      const rx = dx * cos - dz * sin;
      const ry = dx * sin + dz * cos;
      return [half + rx * scale, half + ry * scale];
    };

    ctx.fillStyle = 'rgba(130, 160, 145, 0.25)';
    for (const c of world.colliders) {
      if (c.maxY < 3 || c.kind === 'secret') continue;
      const cx = (c.minX + c.maxX) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const [px, py] = toRadar(cx, cz);
      const bw = Math.max(4, (c.maxX - c.minX) * scale * 0.8);
      const bd = Math.max(4, (c.maxZ - c.minZ) * scale * 0.8);
      ctx.fillRect(px - bw * 0.5, py - bd * 0.5, bw, bd);
    }

    const [sx, sy] = toRadar(world.radarExitPos.x, world.radarExitPos.z);
    ctx.fillStyle = '#44ffff';
    ctx.fillRect(sx - 3, sy - 3, 6, 6);

    for (const npc of world.npcs) {
      if (npc.hiddenOnRadar) continue;
      const [nx, ny] = toRadar(npc.position.x, npc.position.z);
      ctx.fillStyle = npc.color;
      ctx.beginPath();
      ctx.arc(nx, ny, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    const blink = Math.sin(nowSec * 8) > 0;
    for (const av of world.autoveloxes) {
      if (av.destroyed || av.enabled === false) continue;
      const [ax, ay] = toRadar(av.position.x, av.position.z);
      ctx.fillStyle = blink ? '#ff8800' : '#ff3300';
      ctx.beginPath();
      ctx.moveTo(ax, ay - 4);
      ctx.lineTo(ax - 3.5, ay + 3);
      ctx.lineTo(ax + 3.5, ay + 3);
      ctx.closePath();
      ctx.fill();
    }

    if (world.boss && world.boss.state !== 'dead' && world.boss.state !== 'wreck') {
      const [bx, by] = toRadar(world.boss.position.x, world.boss.position.z);
      ctx.fillStyle = '#ff2244';
      ctx.fillRect(bx - 4, by - 4, 8, 8);
    }

    ctx.fillStyle = '#ff2a3c';
    for (const en of world.enemies) {
      if (en.state === 'dead') continue;
      const [ex, ey] = toRadar(en.position.x, en.position.z);
      ctx.beginPath();
      ctx.arc(ex, ey, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(half, half - 5);
    ctx.lineTo(half - 3.5, half + 4);
    ctx.lineTo(half + 3.5, half + 4);
    ctx.closePath();
    ctx.fill();
  }

  private playEndClick(freq = 640, dur = 0.025, vol = 0.035, type: OscillatorType = 'square'): void {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.endAudioCtx) this.endAudioCtx = new AC();
      if (this.endAudioCtx.state === 'suspended') void this.endAudioCtx.resume();
      const o = this.endAudioCtx.createOscillator();
      const g = this.endAudioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, this.endAudioCtx.currentTime);
      g.gain.setValueAtTime(vol, this.endAudioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0008, this.endAudioCtx.currentTime + dur);
      o.connect(g);
      g.connect(this.endAudioCtx.destination);
      o.start();
      o.stop(this.endAudioCtx.currentTime + dur);
    } catch {
      // ignore audio autoplay blocks
    }
  }

  private playEndThud(isMax: boolean): void {
    this.playEndClick(isMax ? 110 : 88, 0.22, 0.07, 'sawtooth');
    window.setTimeout(() => this.playEndClick(isMax ? 440 : 293.66, 0.14, 0.05, 'square'), 50);
    if (isMax) {
      window.setTimeout(() => this.playEndClick(554.37, 0.16, 0.05, 'square'), 120);
      window.setTimeout(() => this.playEndClick(659.25, 0.28, 0.06, 'triangle'), 200);
    }
  }

  private endSleep(ms: number, checkStop: () => boolean): Promise<void> {
    return new Promise((res) => {
      if (checkStop()) return res();
      const t0 = performance.now();
      const loop = (): void => {
        if (checkStop() || performance.now() - t0 >= ms) return res();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  }

  private endTween(
    from: number,
    to: number,
    ms: number,
    checkStop: () => boolean,
    fn: (val: number, u: number) => void
  ): Promise<void> {
    return new Promise((res) => {
      if (checkStop()) {
        fn(to, 1);
        return res();
      }
      const t0 = performance.now();
      let lastClick = 0;
      const step = (now: number): void => {
        if (checkStop()) {
          fn(to, 1);
          return res();
        }
        const u = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - u, 3);
        fn(from + (to - from) * e, u);
        if (now - lastClick > 52 && u < 0.94) {
          lastClick = now;
          this.playEndClick(420 + u * 260, 0.02, 0.022);
        }
        if (u < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
  }

  private drawEndTuner(scoreVal: number, locked = false): void {
    const canvas = this.endTunerCanvas;
    if (!canvas || canvas.clientWidth === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight || 54;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, cssW, cssH);

    const padX = 12;
    const trackW = cssW - padX * 2;
    const axisY = Math.round(cssH * 0.44);
    const toX = (pts: number): number => padX + Math.min(1, Math.max(0, pts / MAX_RANK_SCALE)) * trackW;

    for (let p = 0; p <= MAX_RANK_SCALE; p += 2500) {
      const x = Math.round(toX(p)) + 0.5;
      const isMajor = END_RANK_TIERS.some((r) => r.min === p);
      const h = isMajor ? 13 : p % 5000 === 0 ? 8 : 4;
      ctx.strokeStyle = p <= scoreVal ? (p >= MAX_RANK_SCALE ? '#a8d0e6' : '#f0f0e8') : '#383838';
      ctx.lineWidth = isMajor ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(x, axisY - h);
      ctx.lineTo(x, axisY);
      ctx.stroke();
    }

    ctx.strokeStyle = '#444444';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, axisY + 0.5);
    ctx.lineTo(padX + trackW, axisY + 0.5);
    ctx.stroke();

    const needleX = toX(scoreVal);
    const curRank = getRankTierForScore(scoreVal);
    ctx.strokeStyle = scoreVal >= MAX_RANK_SCALE ? '#a8d0e6' : '#f0f0e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, axisY + 0.5);
    ctx.lineTo(needleX, axisY + 0.5);
    ctx.stroke();

    const narrow = cssW < 410;
    const lblFont = narrow ? 'bold 9px "Courier New", monospace' : 'bold 10px "Courier New", monospace';
    ctx.font = lblFont;
    ctx.textBaseline = 'top';
    END_RANK_TIERS.forEach((r, idx) => {
      const rx = toX(r.min);
      const reached = scoreVal >= r.min;
      const isActive = curRank.index === idx;
      ctx.fillStyle = isActive ? r.color : reached ? '#999990' : '#4a4a45';
      ctx.textAlign = idx === 0 ? 'left' : idx === END_RANK_TIERS.length - 1 ? 'right' : 'center';
      const lx = idx === 0 ? padX : idx === END_RANK_TIERS.length - 1 ? padX + trackW : rx;
      const label = narrow && idx === END_RANK_TIERS.length - 1 ? 'ACCIAIO' : narrow && idx === 3 ? 'FLEXI' : r.short;
      ctx.fillText(label, lx, axisY + 6);
      ctx.font = narrow ? '9px "Courier New", monospace' : '10px "Courier New", monospace';
      ctx.fillStyle = isActive ? '#f0f0e8' : '#4a4a45';
      ctx.fillText(r.min === 0 ? '0' : `${r.min / 1000}K`, lx, axisY + 18);
      ctx.font = lblFont;
    });

    if (!locked && this.endNeedleTrail.length > 1) {
      this.endNeedleTrail.forEach((tx, i) => {
        const alpha = (i / this.endNeedleTrail.length) * 0.25;
        ctx.strokeStyle = `rgba(214, 31, 44, ${alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx, 4);
        ctx.lineTo(tx, axisY + 4);
        ctx.stroke();
      });
    }

    const nColor = locked && scoreVal >= MAX_RANK_SCALE ? '#a8d0e6' : '#d61f2c';
    ctx.strokeStyle = nColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(needleX, 3);
    ctx.lineTo(needleX, axisY + 5);
    ctx.stroke();

    ctx.fillStyle = nColor;
    ctx.beginPath();
    ctx.moveTo(needleX, 10);
    ctx.lineTo(needleX - 5, 2);
    ctx.lineTo(needleX + 5, 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private showEndStep(step: 1 | 2, triggerAnim = true): void {
    this.endActiveStep = step;
    this.endStep1El.classList.toggle('hidden', step !== 1);
    this.endStep2El.classList.toggle('hidden', step !== 2);
    const target = step === 1 ? this.endStep1El : this.endStep2El;
    target.classList.remove('end-cut-in');
    void target.offsetWidth;
    target.classList.add('end-cut-in');

    if (step === 1) {
      if (triggerAnim) void this.playEndStep1();
      else if (this.endLastRun) {
        requestAnimationFrame(() => this.drawEndTuner(this.endLastRun!.breakdown.totalScore, true));
      }
    } else {
      void this.playEndStep2();
    }
  }

  private async playEndStep1(): Promise<void> {
    const run = this.endLastRun;
    if (!run) return;
    const tok = ++this.endS1Token;
    this.endSkipS1 = false;
    this.endNeedleTrail = [];
    const stop = (): boolean => this.endSkipS1 || tok !== this.endS1Token;

    const { stats, breakdown, finalRank, reason } = run;
    const rankZone = this.root.querySelector<HTMLDivElement>('#end-rank-zone')!;
    const vTitle = this.root.querySelector<HTMLDivElement>('#end-rank')!;
    const vSub = this.root.querySelector<HTMLDivElement>('#end-verdict-sub')!;
    const readout = this.root.querySelector<HTMLSpanElement>('#end-tuner-readout')!;
    const scoreEl = this.root.querySelector<HTMLSpanElement>('#end-v-score')!;

    this.endPanelEl.classList.remove('end-jolt');
    rankZone.classList.remove('end-xerox-flash');
    this.endGoS2Btn.style.opacity = '0.35';
    this.endGoS2Btn.style.background = '#f0f0e8';
    this.endGoS2Btn.style.borderColor = '#f0f0e8';

    const vTime = this.root.querySelector<HTMLSpanElement>('#end-v-time')!;
    const bTime = this.root.querySelector<HTMLSpanElement>('#end-b-time')!;
    const vVelox = this.root.querySelector<HTMLSpanElement>('#end-v-velox')!;
    const bVelox = this.root.querySelector<HTMLSpanElement>('#end-b-velox')!;
    const vSecret = this.root.querySelector<HTMLSpanElement>('#end-v-secret')!;
    const bSecret = this.root.querySelector<HTMLSpanElement>('#end-b-secret')!;
    const vPee = this.root.querySelector<HTMLSpanElement>('#end-v-pee')!;
    const vSubstats = this.root.querySelector<HTMLSpanElement>('#end-v-substats')!;

    vTime.textContent = '--:--';
    bTime.textContent = '';
    vVelox.textContent = '- / 4';
    bVelox.textContent = '';
    vSecret.textContent = `- / ${stats.secretRoomsTotal}`;
    vSecret.style.color = '#f0f0e8';
    bSecret.textContent = '';
    vPee.textContent = '---';
    vSubstats.textContent = '';
    scoreEl.textContent = '0';

    vTitle.textContent = '---';
    vTitle.style.color = '#555555';
    vSub.textContent = 'CLICCA O PREMI SPAZIO PER SALTARE';
    vSub.style.color = '#777770';
    readout.textContent = `0 / ${fmtPts(MAX_RANK_SCALE)}`;
    requestAnimationFrame(() => this.drawEndTuner(0, false));

    let running = 0;
    await this.endSleep(160, stop);
    if (tok !== this.endS1Token) return;

    // 1. TEMPO
    await this.endTween(0, stats.timeSeconds, 320, stop, (v) => {
      vTime.textContent = formatDuration(Math.round(v));
    });
    if (tok !== this.endS1Token) return;
    bTime.textContent = breakdown.timeBonus > 0 ? `+${fmtPts(breakdown.timeBonus)}` : '';
    this.playEndClick(740, 0.04, 0.04);
    running += breakdown.timeBonus;
    scoreEl.textContent = fmtPts(running);
    await this.endSleep(140, stop);

    // 2. VELOX & CASSE
    const veloxCount = Math.min(4, Math.max(0, stats.totalAutoveloxFried));
    await this.endTween(0, veloxCount, 240, stop, (v) => {
      vVelox.textContent = `${Math.round(v)} / 4`;
    });
    if (tok !== this.endS1Token) return;
    bVelox.textContent = breakdown.veloxBonus > 0 ? `+${fmtPts(breakdown.veloxBonus)}` : '';
    this.playEndClick(740, 0.04, 0.04);
    running += breakdown.veloxBonus;
    scoreEl.textContent = fmtPts(running);
    await this.endSleep(140, stop);

    // 3. STANZE SEGRETE
    const foundSecret = stats.secretRoomsFound > 0;
    vSecret.textContent = `${stats.secretRoomsFound} / ${stats.secretRoomsTotal}`;
    vSecret.style.color = foundSecret ? '#a8d0e6' : '#d61f2c';
    bSecret.textContent = foundSecret ? `+${fmtPts(breakdown.secretBonus)}` : '???';
    bSecret.style.color = foundSecret ? '#a8d0e6' : '#884444';
    this.playEndClick(foundSecret ? 920 : 210, 0.07, 0.05);
    running += breakdown.secretBonus;
    scoreEl.textContent = fmtPts(running);
    await this.endSleep(150, stop);

    // 4. LITRI DI PISCIO
    vPee.textContent = `${stats.litersPeed.toFixed(1)} L`;
    this.playEndClick(680, 0.035, 0.035);
    await this.endSleep(130, stop);

    // 5. TOTALE (with Spritz + KO inline)
    vSubstats.textContent = `(SPRITZ ${stats.spritzDrunk} · ${stats.totalEnemiesDown} KO)`;
    await this.endTween(running, breakdown.totalScore, 360, stop, (v) => {
      scoreEl.textContent = fmtPts(v);
    });
    if (tok !== this.endS1Token) return;
    scoreEl.textContent = fmtPts(breakdown.totalScore);
    this.playEndClick(820, 0.05, 0.045);
    await this.endSleep(150, stop);

    if (reason === 'dead') {
      this.drawEndTuner(breakdown.totalScore, true);
      readout.textContent = `${fmtPts(breakdown.totalScore)} / ${fmtPts(MAX_RANK_SCALE)}`;
      vTitle.textContent = 'CADUTO IN PADANIA';
      vTitle.style.color = '#d61f2c';
      vSub.textContent = `CADUTO ALL’ATTO ${stats.actNumber} · LASCIATO AGLI SCIACALLI`;
      vSub.style.color = '#d61f2c';
      this.playEndThud(false);
      return;
    }

    // 6. ANALOG CRT NEEDLE SWEEP
    const sweepDur = Math.min(1750, Math.max(820, 620 + finalRank.index * 200));
    let lastNotch = -1;
    let lastRankIdx = -1;
    await new Promise<void>((res) => {
      if (stop()) {
        this.drawEndTuner(breakdown.totalScore, true);
        return res();
      }
      const t0 = performance.now();
      const step = (now: number): void => {
        if (stop()) {
          this.drawEndTuner(breakdown.totalScore, true);
          return res();
        }
        const u = Math.min(1, (now - t0) / sweepDur);
        let eased: number;
        if (u < 0.86) {
          const p = u / 0.86;
          eased = (1 - Math.pow(1 - p, 3.4)) * 1.025;
        } else {
          const p = (u - 0.86) / 0.14;
          eased = 1.025 - 0.025 * Math.sin(p * Math.PI * 0.5);
        }
        const cur = Math.max(0, breakdown.totalScore * eased);
        const notch = Math.floor(cur / 1000);
        if (notch !== lastNotch && u < 0.88) {
          lastNotch = notch;
          this.playEndClick(260 + Math.min(25, notch) * 24, 0.018, 0.025, 'square');
        }
        const rk = getRankTierForScore(cur);
        if (rk.index !== lastRankIdx) {
          lastRankIdx = rk.index;
          vTitle.textContent = rk.name;
          vTitle.style.color = rk.color;
          this.playEndClick(340 + rk.index * 110, 0.055, 0.045, 'square');
        }
        const trackW = (this.endTunerCanvas.clientWidth || 500) - 24;
        this.endNeedleTrail.push(12 + Math.min(1, cur / MAX_RANK_SCALE) * trackW);
        if (this.endNeedleTrail.length > 7) this.endNeedleTrail.shift();
        readout.textContent = `${fmtPts(Math.min(breakdown.totalScore, cur))} / ${fmtPts(MAX_RANK_SCALE)}`;
        this.drawEndTuner(cur, false);
        if (u < 1) requestAnimationFrame(step);
        else res();
      };
      requestAnimationFrame(step);
    });
    if (tok !== this.endS1Token) return;

    // 7. LOCK + XEROX FLASH
    this.drawEndTuner(breakdown.totalScore, true);
    readout.textContent = `${fmtPts(breakdown.totalScore)} / ${fmtPts(MAX_RANK_SCALE)}`;
    vTitle.textContent = finalRank.name;
    vTitle.style.color = finalRank.color;
    if (finalRank.index === END_RANK_TIERS.length - 1) {
      vSub.textContent = 'RANGO MASSIMO · LEGGENDA DELLA BASSA';
      vSub.style.color = '#a8d0e6';
    } else {
      const nextR = END_RANK_TIERS[finalRank.index + 1];
      vSub.textContent = `-${fmtPts(Math.max(0, nextR.min - breakdown.totalScore))} PTS A ${nextR.name}`;
      vSub.style.color = '#f0f0e8';
    }

    rankZone.classList.remove('end-xerox-flash');
    this.endPanelEl.classList.remove('end-jolt');
    void rankZone.offsetWidth;
    rankZone.classList.add('end-xerox-flash');
    this.endPanelEl.classList.add('end-jolt');
    this.playEndThud(finalRank.index === END_RANK_TIERS.length - 1);

    this.endGoS2Btn.style.opacity = '1';
    this.endGoS2Btn.style.background = '#a8d0e6';
    this.endGoS2Btn.style.borderColor = '#a8d0e6';
  }

  private buildClimbList(): {
    rows: Array<{ rank: number; username: string; score: number; rankBadge: string; isMe: boolean }>;
    finalPos: number;
    startPos: number;
    aboveScore: number | null;
    top10: Array<{ rank: number; username: string; score: number; rankBadge: string; isMe: boolean }>;
  } {
    const run = this.endLastRun!;
    const res = this.endLastResult;
    const myScore = run.breakdown.totalScore;
    const myBadge = run.finalRank.short;
    const myName = run.username;

    const rawWindow = (res?.aroundEntries?.length ? res.aroundEntries : res?.entries) ?? [];
    const baseEntries = rawWindow.map((e, idx) => ({
      rank: typeof e.rank === 'number' ? e.rank : idx + 1,
      username: e.username,
      score: Math.round(e.score),
      rankBadge: getRankTierForScore(Math.round(e.score)).short,
      isMe: false,
    }));

    // Build rivals list (exclude exact saved self row if already present so we can animate our own row cleanly!)
    let removedSelf = false;
    const rivals: typeof baseEntries = [];
    for (const row of baseEntries) {
      if (
        res?.saved &&
        !removedSelf &&
        row.username.toLowerCase() === myName.toLowerCase() &&
        Math.abs(row.score - myScore) <= 1
      ) {
        removedSelf = true;
        continue;
      }
      rivals.push(row);
    }

    const finalPos = Math.max(
      1,
      typeof res?.placement === 'number'
        ? res.placement
        : rivals.filter((r) => r.score > myScore).length + 1
    );

    // Normalize consecutive rank slots around finalPos so every rival sits in its real relative rank
    const higherRivals = rivals.filter((r) => r.score > myScore || (r.score === myScore && r.rank < finalPos));
    const lowerRivals = rivals.filter((r) => !higherRivals.includes(r));

    const aboveRows = higherRivals
      .slice(-4)
      .map((r, i, arr) => ({ ...r, rank: finalPos - (arr.length - i) }))
      .filter((r) => r.rank >= 1);
    const belowRows = lowerRivals.slice(0, 12).map((r, i) => ({ ...r, rank: finalPos + 1 + i }));

    const rows = [
      ...aboveRows,
      { rank: finalPos, username: myName, score: myScore, rankBadge: myBadge, isMe: true },
      ...belowRows,
    ];
    const startPos = belowRows.length > 0 ? belowRows[belowRows.length - 1].rank : finalPos;
    const aboveScore = aboveRows.length > 0 ? aboveRows[aboveRows.length - 1].score : null;

    const topRaw = res?.entries ?? [];
    const top10 = topRaw.map((e, i) => ({
      rank: typeof e.rank === 'number' ? e.rank : i + 1,
      username: e.username,
      score: Math.round(e.score),
      rankBadge: getRankTierForScore(Math.round(e.score)).short,
      isMe:
        e.username.toLowerCase() === myName.toLowerCase() &&
        Math.abs(Math.round(e.score) - myScore) <= 1,
    }));

    return { rows, finalPos, startPos, aboveScore, top10 };
  }

  private renderClimbFrame(
    rivals: Array<{ rank: number; username: string; score: number; rankBadge: string }>,
    minRank: number,
    maxRank: number,
    currentFloatRank: number,
    currentDisplayScore: number,
    myName: string,
    myShortBadge: string,
    isLocked: boolean
  ): void {
    const rowH = 26;
    const visibleRows = this.endLbClimbViewEl.clientHeight
      ? Math.max(4, Math.round(this.endLbClimbViewEl.clientHeight / rowH))
      : 7;
    const centerOffset = (visibleRows - 1) * 0.5;
    const totalWindow = Math.max(1, maxRank - minRank + 1);
    const slotIdx0 = Math.max(0, Math.min(totalWindow - 1, currentFloatRank - minRank));
    const maxTopIdx = Math.max(0, totalWindow - visibleRows);
    const viewTopFloat = Math.max(0, Math.min(maxTopIdx, slotIdx0 - centerOffset));
    const playerZeroSlot = Math.round(slotIdx0);

    let html = '';
    for (let visualIdx = 0; visualIdx < totalWindow; visualIdx++) {
      if (visualIdx === playerZeroSlot) continue;
      const rivalIdx = visualIdx < playerZeroSlot ? visualIdx : visualIdx - 1;
      const rv = rivals[rivalIdx];
      if (!rv) continue;
      const yPx = (visualIdx - viewTopFloat) * rowH;
      if (yPx < -rowH * 2 || yPx > visibleRows * rowH + rowH * 2) continue;
      const passed = visualIdx > playerZeroSlot;
      const shownRank = minRank + visualIdx;
      const rvTier = getRankTierForScore(rv.score);
      html += `
        <div class="end-lb-row" style="position:absolute;left:0;right:0;top:0;transform:translateY(${yPx.toFixed(1)}px);border-left:2px solid ${rvTier.color};padding-left:6px;color:${passed ? '#6b6b64' : '#b8b8b0'}">
          <span style="overflow:hidden;text-overflow:ellipsis">
            <span class="end-lb-rank-col" style="color:${passed ? '#555550' : rvTier.color}">#${shownRank}</span>
            <span>${escapeHtml(rv.username)}</span>
            <span class="end-lb-badge-tag" style="color:${passed ? '#5a5a54' : rvTier.color}">[${escapeHtml(rvTier.short)}]</span>
          </span>
          <span style="flex-shrink:0;color:${passed ? '#6b6b64' : rvTier.color}">${fmtPts(rv.score)}</span>
        </div>
      `;
    }
    this.endLbRivalsEl.innerHTML = html;

    const shownRankNum = Math.max(1, Math.round(currentFloatRank));
    const meY = (slotIdx0 - viewTopFloat) * rowH;
    this.endLbMeEl.style.display = 'flex';
    this.endLbMeEl.style.transform = `translateY(${meY.toFixed(1)}px)`;
    this.endLbMeEl.className = isLocked ? 'end-lb-row-me' : 'end-lb-row-me climbing';
    this.endLbMeEl.innerHTML = `
      <span style="overflow:hidden;text-overflow:ellipsis">
        <span class="end-lb-rank-col">#${shownRankNum}</span>
        <span>${escapeHtml(myName)}</span>
        <span class="end-lb-badge-tag">[${escapeHtml(myShortBadge)}]</span>
      </span>
      <span style="flex-shrink:0">${fmtPts(currentDisplayScore)}</span>
    `;
    this.endLbLivePosEl.textContent = `#${shownRankNum}`;
  }

  private async playEndStep2(): Promise<void> {
    const run = this.endLastRun;
    if (!run) return;
    const tok = ++this.endS2Token;
    this.endSkipS2 = false;
    const stop = (): boolean => this.endSkipS2 || tok !== this.endS2Token;

    const summaryEl = this.root.querySelector<HTMLSpanElement>('#end-s2-rank-summary')!;
    summaryEl.textContent =
      run.reason === 'dead'
        ? `CADUTO · ${fmtPts(run.breakdown.totalScore)} PTS`
        : `${run.finalRank.short} · ${fmtPts(run.breakdown.totalScore)} PTS`;
    summaryEl.style.color = run.reason === 'dead' ? '#d61f2c' : run.finalRank.color;

    this.endShowingTop10 = false;
    this.endLbClimbViewEl.classList.remove('hidden');
    this.endLbTop10El.classList.add('hidden');
    this.endLbToggleBtn.textContent = 'TUTTA';

    if (!this.endLastResult) {
      this.endLbLivePosEl.textContent = '...';
      this.endLbGapEl.textContent = '';
      this.endLbMeEl.style.display = 'none';
      this.endLbRivalsEl.innerHTML = `<div class="end-lb-row" style="justify-content:center;color:#788894">Caricamento classifica...</div>`;
      return;
    }

    const { rows, finalPos, startPos, aboveScore, top10 } = this.buildClimbList();
    const rivals = rows.filter((r) => !r.isMe);
    const minRank = rows.length > 0 ? rows[0].rank : finalPos;
    const maxRank = rows.length > 0 ? rows[rows.length - 1].rank : finalPos;

    // Render Top 10 alternate view
    this.endLbTop10El.innerHTML =
      top10.length > 0
        ? top10
            .map((r) => {
              const rTier = getRankTierForScore(r.score);
              return `
          <div class="end-lb-row" style="background:${r.isMe ? rTier.color : 'transparent'};border-left:2px solid ${rTier.color};padding-left:6px;color:${r.isMe ? '#000' : '#b8b8b0'};font-weight:${r.isMe ? 700 : 400}">
            <span style="overflow:hidden;text-overflow:ellipsis">
              <span class="end-lb-rank-col" style="color:${r.isMe ? '#000' : rTier.color}">#${r.rank}</span>
              <span>${escapeHtml(r.username)}</span>
              <span class="end-lb-badge-tag" style="color:${r.isMe ? 'rgba(0,0,0,0.75)' : rTier.color}">[${escapeHtml(rTier.short)}]</span>
            </span>
            <span style="flex-shrink:0;color:${r.isMe ? '#000' : rTier.color}">${fmtPts(r.score)}</span>
          </div>
        `;
            })
            .join('')
        : `<div class="end-lb-row" style="justify-content:center;color:#788894">Nessuna run registrata ancora.</div>`;

    const myScore = run.breakdown.totalScore;
    this.endLbGapEl.textContent = startPos > finalPos ? 'SCALATA...' : '';
    this.endLbGapEl.style.color = '#8c8c84';

    this.renderClimbFrame(rivals, minRank, maxRank, startPos, 0, run.username, run.finalRank.short, false);
    await this.endSleep(200, stop);
    if (tok !== this.endS2Token) return;

    const climbSteps = Math.max(0, startPos - finalPos);
    if (climbSteps > 0) {
      const climbDur = Math.min(1650, Math.max(600, 420 + climbSteps * 95));
      let lastRankTick = startPos;
      await new Promise<void>((res) => {
        if (stop()) {
          this.renderClimbFrame(rivals, minRank, maxRank, finalPos, myScore, run.username, run.finalRank.short, true);
          return res();
        }
        const t0 = performance.now();
        const step = (now: number): void => {
          if (stop()) {
            this.renderClimbFrame(rivals, minRank, maxRank, finalPos, myScore, run.username, run.finalRank.short, true);
            return res();
          }
          const u = Math.min(1, (now - t0) / climbDur);
          const eased = 1 - Math.pow(1 - u, 3.1);
          const curPos = startPos - (startPos - finalPos) * eased;
          const curScore = Math.round(myScore * (0.4 + 0.6 * eased));
          this.renderClimbFrame(rivals, minRank, maxRank, curPos, curScore, run.username, run.finalRank.short, false);
          const intRank = Math.round(curPos);
          if (intRank < lastRankTick) {
            lastRankTick = intRank;
            this.playEndClick(Math.min(1100, 380 + (startPos - intRank) * 32), 0.032, 0.038, 'square');
          }
          if (u < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
      if (tok !== this.endS2Token) return;
    }

    this.renderClimbFrame(rivals, minRank, maxRank, finalPos, myScore, run.username, run.finalRank.short, true);
    this.playEndClick(880, 0.09, 0.05, 'triangle');

    if (finalPos === 1) {
      this.endLbGapEl.textContent = 'PRIMO A CONSELVE!';
      this.endLbGapEl.style.color = '#a8d0e6';
    } else if (aboveScore !== null) {
      const diff = Math.max(1, aboveScore - myScore);
      this.endLbGapEl.textContent = `-${fmtPts(diff)} PTS A #${finalPos - 1}`;
      this.endLbGapEl.style.color = '#ebcc5e';
    } else {
      this.endLbGapEl.textContent = '';
    }
  }

  public showEndScreen(
    player: PlayerState,
    stats: LevelStats,
    reason: 'victory' | 'dead',
    username = 'BOCIA',
    precomputed?: EndScoreBreakdown
  ): void {
    this.stopRewardAudio();
    this.showPlayHUD(false);
    this.bookOverlayEl.style.display = 'none';
    this.endScreen.style.display = 'flex';

    const breakdown = precomputed ?? computeEndScoreBreakdown(player.score, stats, reason);
    const finalRank = getRankTierForScore(breakdown.totalScore);
    this.endLastRun = { reason, username, stats: { ...stats }, breakdown, finalRank };
    this.endLastResult = null;

    const headlineEl = this.root.querySelector<HTMLSpanElement>('#end-headline')!;
    const statusRightEl = this.root.querySelector<HTMLSpanElement>('#end-status-right')!;

    if (reason === 'victory') {
      headlineEl.textContent = 'TELECONSELVE · EDIZIONE STRAORDINARIA';
      statusRightEl.textContent = 'DISCO LIBERATO';
      this.endTgFrameEl.src = 'assets/existing/frames/teleconselve-pae.jpg';
      this.endGoS2Btn.style.display = 'block';
      this.endDeadActionsEl.style.display = 'none';
      this.rewardBoxEl.style.display = 'flex';
      this.rewardTitleEl.textContent = 'SBLOCCO IN CORSO...';
      this.rewardBodyEl.textContent = 'Verifica completamento run con Cloudflare...';
    } else {
      headlineEl.textContent = 'TELECONSELVE · BOLLETTINO DI PROVINCIA';
      statusRightEl.textContent = `CADUTO ATTO ${stats.actNumber}`;
      this.endTgFrameEl.src = 'assets/existing/frames/telegiornale.jpg';
      this.endGoS2Btn.style.display = 'none';
      this.endDeadActionsEl.style.display = 'flex';
      this.rewardBoxEl.style.display = 'none';
    }

    this.endLbStatusEl.textContent = 'Aggiornamento classifica...';
    this.showEndStep(1, true);
  }

  public setEndScreenResult(
    result: SubmitRunResult,
    username: string,
    isVictory: boolean,
    fullRun: boolean,
    devPreview: boolean,
    getRewardUrlFn: (token: string, dl: boolean) => string,
    onRewardPlay: () => void
  ): void {
    this.endLastResult = result;
    const modeTag = result.online ? '' : ' (offline locale)';
    if (result.saved && result.placement) {
      this.endLbStatusEl.textContent = result.online
        ? `CLASSIFICA ONLINE · SALVATO COME ${username}`
        : `OFFLINE · SALVATO SOLO SU QUESTO BROWSER (${result.error || 'server non raggiungibile'})`;
    } else if (!isVictory) {
      this.endLbStatusEl.textContent = `CLASSIFICA${modeTag} · Avvia da Atto 1 e fai almeno qualche punto per entrare in classifica.`;
    } else if (devPreview || !fullRun) {
      this.endLbStatusEl.textContent = `CLASSIFICA${modeTag} · Run DEV/parziale (simulazione posizione, non salvata).`;
    } else {
      this.endLbStatusEl.textContent = `CLASSIFICA${modeTag}: ${result.error || 'Impossibile salvare punteggio'}`;
    }

    if (this.endActiveStep === 2) {
      void this.playEndStep2();
    }

    if (!isVictory) {
      this.rewardBoxEl.style.display = 'none';
      return;
    }

    this.rewardBoxEl.style.display = 'flex';
    this.rewardTitleEl.textContent = result.rewardTitle || 'TRACCIA SEGRETA BONUS';
    if (result.rewardReady && result.rewardToken) {
      const streamUrl = escapeHtml(getRewardUrlFn(result.rewardToken, false));
      const dlUrl = escapeHtml(getRewardUrlFn(result.rewardToken, true));
      this.rewardBodyEl.innerHTML = `
        <audio id="reward-audio" class="reward-audio" controls preload="metadata" src="${streamUrl}"></audio>
        <div class="reward-actions" style="margin-top:5px">
          <a class="end-dl-btn" href="${dlUrl}" download>↓ SCARICA MP3</a>
          <span style="font-size:10px;color:#92b0c0">Link privato attivo 10 min.</span>
        </div>
      `;
      const audioEl = this.rewardBodyEl.querySelector<HTMLAudioElement>('#reward-audio');
      audioEl?.addEventListener('play', onRewardPlay);
    } else if (result.online && result.rewardReady && !fullRun) {
      this.rewardBodyEl.innerHTML = `
        <div><b>Premio non sbloccato:</b> completa i 3 Atti partendo dall’Atto 1.</div>
      `;
    } else if (result.online && result.rewardReady) {
      this.rewardBodyEl.innerHTML = `
        <div>Il server non ha rilasciato il link della traccia premio. Riprova più tardi.</div>
      `;
    } else if (result.online) {
      this.rewardBodyEl.innerHTML = `
        <div><b>Accesso premio verificato!</b> La traccia bonus esclusiva sarà sbloccata a breve su Patrizia Artengo Edizioni.</div>
      `;
    } else {
      this.rewardBodyEl.innerHTML = `
        <div>Impossibile contattare il server Cloudflare per sbloccare la traccia premio.</div>
      `;
    }
  }
}
