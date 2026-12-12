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

export function computeRankBadge(player: PlayerState, reason: 'victory' | 'dead'): string {
  if (reason === 'dead') return 'LASCIATO AGLI SCIACALLI IN PADANIA';
  if (player.score >= 5500) return 'SINDACO DI CONSELVE';
  if (player.score >= 3500) return 'VENETO D’ACCIAIO';
  if (player.score >= 1800) return 'TOSO SVEGLIO';
  return 'ABOCIA';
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
  private endLbStatusEl!: HTMLDivElement;
  private endLbListEl!: HTMLDivElement;
  private rewardBoxEl!: HTMLDivElement;
  private rewardTitleEl!: HTMLDivElement;
  private rewardBodyEl!: HTMLDivElement;
  private assetsReady = false;

  private flashTimeout = 0;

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
        <div style="font-size:10px;color:#9aa4ad;margin-top:4px">[Q] Spritz · [F/DX] Piscia · [V] Calcio · [1-4] Armi</div>
      </div>

      <div class="hud-bottom-right" id="hud-br" style="display:none">
        <div id="track-label" style="color:#d4af37;font-weight:bold">PAE AUDIO: SFX LIVE</div>
        <div id="gfx-label" style="color:#55ffff;font-size:11px;font-weight:bold;margin-top:2px">[G] GRAFICA: PS2 (960×540)</div>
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
              <span>CLASSIFICA TOP 10</span>
              <span class="lb-badge" id="lb-badge">ONLINE</span>
            </div>
            <div class="lb-list" id="lb-list">
              <div class="lb-empty">Caricamento classifica...</div>
            </div>
            <div style="font-size:9.5px;color:#7d8691;line-height:1.35;margin-top:auto">
              Solo le run complete <b>Atto 1 → 3</b> entrano in classifica e sbloccano la <b>traccia regalo segreta</b>.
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
            <div><b>1-4 / R / G</b> — Armi / Ricarica / PS2-HD</div>
            <div><b>N / M</b> — Cambia Traccia / Mute</div>
            <div><b>P / ESC</b> — Pausa / Menu</div>
          </div>
          <div style="font-size:12px;color:#b7bec4;margin-top:12px;line-height:1.45">
            • Gli Atti vanno giocati in ordine (<b>1 → 2 → 3</b>): una volta raggiunto un Atto resta sbloccato.<br/>
            • Completa una run intera dall’<b>Atto 01</b> fino alla sconfitta del <b>SUV Blindato</b> per registrare il punteggio in classifica e ricevere la <b>traccia premio segreta</b> nella schermata TeleConselve.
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
        <div class="end-panel">
          <div id="end-headline" style="color:#39ff14;font-weight:bold;letter-spacing:0.12em;font-size:13px">
            TELECONSELVE // CARCER CITY NEWS — EDIZIONE STRAORDINARIA
          </div>
          <img class="tg-frame" src="assets/existing/frames/telegiornale.jpg" alt="TeleConselve" />
          <div id="end-stats" class="stats-table"></div>
          <div class="rank-badge" id="end-rank"></div>
          <div class="reward-box" id="reward-box" style="display:none">
            <div class="reward-box-title" id="reward-title">PREMIO VITTORIA // TRACCIA SEGRETA</div>
            <div id="reward-body" style="font-size:12px;color:#d8f8e4;line-height:1.4"></div>
          </div>
          <div class="end-lb-box">
            <div id="end-lb-status" style="font-size:11px;color:#88f7ff;font-weight:bold"></div>
            <div class="lb-list" id="end-lb-list" style="max-height:145px"></div>
          </div>
          <button class="btn-primary" id="replay-btn">RIGIOCA DALL’ATTO 01</button>
          <button class="btn-secondary" id="end-menu-btn">TORNA AL MENU</button>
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
    this.endLbStatusEl = this.root.querySelector('#end-lb-status')!;
    this.endLbListEl = this.root.querySelector('#end-lb-list')!;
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
  }

  public onReplay(cb: () => void): void {
    this.root.querySelector('#replay-btn')!.addEventListener('click', cb);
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

  private renderLeaderboardRows(targetEl: HTMLElement, entries: LeaderboardEntry[], limit: number, highlightName?: string): void {
    if (entries.length === 0) {
      targetEl.innerHTML = '<div class="lb-empty">Nessuna run registrata.<br/>Completa Atto 1 → 3 per primo!</div>';
      return;
    }
    const normHighlight = highlightName?.trim().toLowerCase();
    targetEl.innerHTML = entries
      .slice(0, limit)
      .map((entry, idx) => {
        const isMe = Boolean(normHighlight && entry.username.trim().toLowerCase() === normHighlight);
        const cls = ['lb-row', idx === 0 ? 'top1' : '', isMe ? 'me' : ''].filter(Boolean).join(' ');
        return `<div class="${cls}">
          <span class="lb-pos">#${idx + 1}</span>
          <span class="lb-name" title="${escapeHtml(entry.rankBadge)}">${escapeHtml(entry.username)}</span>
          <span class="lb-score">${entry.score}</span>
          <span class="lb-time">${formatDuration(entry.timeSeconds)}</span>
        </div>`;
      })
      .join('');
  }

  public renderBootLeaderboard(entries: LeaderboardEntry[], online: boolean, highlightName?: string): void {
    this.lbBadgeEl.textContent = online ? 'ONLINE' : 'LOCALE';
    this.lbBadgeEl.classList.toggle('offline', !online);
    this.renderLeaderboardRows(this.lbListEl, entries, 10, highlightName);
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
        <div class="book-card"><b>LA SERTE</b><br/>Veneto d’Acciaio, ha un legame controverso col paròn dell’amianto. Ti apre il passaggio al Supermercato Ciano e ti passa lo Sparachiodi [4].</div>
        <div class="book-card"><b>SICKMATTEO665½</b><br/>La costola bolognese di Veneto d’Acciaio. Occhialini ovali, cargo, Salomon. La sua gentilezza contrasta l’eteropessimismo.</div>
        <div class="book-card"><b>JOAQUIM MERDAVIC</b><br/>Grezzo liricista contemporaneo, unico membro di Veneto d’Acciaio riemigrato in Lombardia. Tifa Fleximan.</div>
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
        this.bossNameEl.textContent = `BLACKOUT! PISCIA SUI QUADRI (${fried}/${world.autoveloxes.length})`;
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
    } else {
      this.weaponLabel.textContent = '[4] SPARACHIODI / POMPA';
      this.ammoLabel.textContent = `${player.shotgunAmmo} CARTUCCE`;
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
      if (c.maxY < 3) continue;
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

  public showEndScreen(
    player: PlayerState,
    stats: LevelStats,
    reason: 'victory' | 'dead',
    username = 'BOCIA'
  ): void {
    this.stopRewardAudio();
    this.showPlayHUD(false);
    this.bookOverlayEl.style.display = 'none';
    this.endScreen.style.display = 'flex';
    const headlineEl = this.root.querySelector('#end-headline')!;
    const rankEl = this.root.querySelector('#end-rank')!;
    const statsEl = this.root.querySelector('#end-stats')!;

    headlineEl.textContent =
      reason === 'victory'
        ? 'TELECONSELVE // SCANDALO A CONSELVE: ENTER THE VOID È FUORI!'
        : 'TELECONSELVE // CARCER CITY NEWS — BOLLETTINO DI PROVINCIA';

    const rankTitle = computeRankBadge(player, reason);
    rankEl.textContent = reason === 'dead' ? rankTitle : `RANGO: ${rankTitle}`;
    statsEl.innerHTML = `
      <div>Giocatore</div><b>${escapeHtml(username)}</b>
      <div>Esito operazione</div><b>${reason === 'victory' ? 'DISCO ENTER THE VOID LIBERATO!' : `CADUTO ALL’ATTO ${stats.actNumber}`}</b>
      <div>Tempo</div><b>${formatDuration(stats.timeSeconds)}</b>
      <div>Punteggio Totale (Max ×${stats.maxCombo})</div><b>${player.score} PTS</b>
      <div>Spritz Campari bevuti</div><b>${stats.spritzDrunk}</b>
      <div>Litri pisciati in giro</div><b>${stats.litersPeed.toFixed(1)} L</b>
      <div>Scivoloni causati</div><b>${stats.slipsCaused}</b>
      <div>Autovelox / Casse / Props</div><b>${stats.autoveloxFried} / ${stats.propsBroken + stats.cartsKicked + stats.barrelsExploded}</b>
      <div>Boss SUV Blindato</div><b>${stats.bossDefeated ? 'DISTRUTTO' : 'ANCORA INTERO'}</b>
    `;

    this.rewardBoxEl.style.display = reason === 'victory' ? 'flex' : 'none';
    if (reason === 'victory') {
      this.rewardTitleEl.textContent = 'PREMIO VITTORIA // SBLOCCO IN CORSO...';
      this.rewardBodyEl.textContent = 'Verifica completamento run con Cloudflare in corso...';
    }
    this.endLbStatusEl.textContent = 'Aggiornamento classifica...';
    this.endLbListEl.innerHTML = '';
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
    const modeTag = result.online ? '' : ' (modalità offline locale)';
    if (result.saved && result.placement) {
      this.endLbStatusEl.textContent = `CLASSIFICA${modeTag}: #${result.placement} IN CONSELVE (${username})`;
    } else if (!isVictory) {
      this.endLbStatusEl.textContent = `CLASSIFICA${modeTag} — Completa tutti e 3 gli Atti per entrare in classifica.`;
    } else if (devPreview || !fullRun) {
      this.endLbStatusEl.textContent = `CLASSIFICA${modeTag} — Run DEV/parziale non registrata (solo run complete Atto 1 → 3).`;
    } else {
      this.endLbStatusEl.textContent = `CLASSIFICA${modeTag}: ${result.error || 'Impossibile salvare punteggio'}`;
    }

    this.renderLeaderboardRows(this.endLbListEl, result.entries, 5, username);

    if (!isVictory) {
      this.rewardBoxEl.style.display = 'none';
      return;
    }

    this.rewardBoxEl.style.display = 'flex';
    this.rewardTitleEl.textContent = `PREMIO VITTORIA // ${result.rewardTitle}`;
    if (result.rewardReady && result.rewardToken) {
      const streamUrl = getRewardUrlFn(result.rewardToken, false);
      const dlUrl = getRewardUrlFn(result.rewardToken, true);
      this.rewardBodyEl.innerHTML = `
        <audio id="reward-audio" class="reward-audio" controls preload="metadata" src="${streamUrl}"></audio>
        <div class="reward-actions" style="margin-top:6px">
          <a class="btn-primary" style="text-decoration:none;font-size:0.95rem;padding:8px 14px" href="${dlUrl}" download>SCARICA TRACCIA PREMIO</a>
          <span style="font-size:10px;color:#9de8b8">Link privato attivo per 10 minuti.</span>
        </div>
      `;
      const audioEl = this.rewardBodyEl.querySelector<HTMLAudioElement>('#reward-audio');
      audioEl?.addEventListener('play', onRewardPlay);
    } else if (result.online && result.rewardReady && !fullRun) {
      this.rewardBodyEl.innerHTML = `
        <div><b>Premio non sbloccato:</b> completa i 3 Atti di fila partendo dall'Atto 1, senza usare "ricomincia atto".</div>
      `;
    } else if (result.online && result.rewardReady) {
      this.rewardBodyEl.innerHTML = `
        <div>Il server non ha rilasciato il link della traccia premio. Riprova più tardi.</div>
      `;
    } else if (result.online) {
      this.rewardBodyEl.innerHTML = `
        <div><b>Accesso premio verificato!</b> Server Cloudflare connesso, ma la traccia MP3 non è ancora stata caricata su KV (<code>reward-track.mp3</code>).</div>
      `;
    } else {
      this.rewardBodyEl.innerHTML = `
        <div>Impossibile contattare il server Cloudflare per sbloccare il link della traccia premio. Controlla la connessione e riprova.</div>
      `;
    }
  }
}
