import * as THREE from 'three';
import type { GraphicsMode } from '../engine/ps1Material';
import type { DialogueLine, GameLevel, LevelStats, PlayerState } from '../game/types';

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
        <div class="boss-title" id="boss-name">IL PARON DELL’AMIANTO // SUV BLINDATO</div>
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
        <div id="track-label" style="color:#d4af37;font-weight:bold">PAE AUDIO: SFX LIVE (SLOT PRONTO)</div>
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
              <div style="font-family:Impact,sans-serif;font-size:1.7rem;color:#fff">LIBRO NERO: IL MASTER DI ENTER THE VOID</div>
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
          </div>
          <div class="boot-right">
            <div>
              <div class="boot-kicker">PATRIZIA ARTENGO EDIZIONI // CATALOGO [PART011]</div>
              <h1 class="boot-title">ENTER THE VOID<br/>CONSELVE BOOTLEG</h1>
            </div>
            <div class="boot-quote">
              “IL PARON DELL’AMIANTO HA SEQUESTRATO IL MASTER DI ENTER THE VOID A CONSELVE. BEVI SPRITZ, FAI DEGRADO E RIPRENDITI IL DISCO.”
            </div>
            <div class="controls-grid">
              <div><b>WASD</b> — Muovi il bocia</div>
              <div><b>Mouse / Frecce</b> — Guarda</div>
              <div><b>Click SX / Spazio</b> — Spara / Mena</div>
              <div><b>V / Shift</b> — Calcio / Carrelli</div>
              <div><b>Q</b> — Bevi Spritz (Turbo + Cura)</div>
              <div><b>F / Click DX</b> — Piscia (Pozze + Corto)</div>
              <div><b>E / TAB</b> — Parla / Libro Nero PAE</div>
              <div><b>1-4 / R / G</b> — Armi / Ricarica / PS2-HD-PS1</div>
            </div>
            <div class="roadmap-strip">
              <div class="roadmap-item live" data-act="1">01 PIAZZA CONSELVE<br/><b>[CLICCA PER GIOCARE]</b></div>
              <div class="roadmap-item live" data-act="2">02 SUPERMERCATO CIANO<br/><b>[CLICCA PER GIOCARE]</b></div>
              <div class="roadmap-item live" data-act="3">03 CAPANNONE &amp; BOSS<br/><b>[CLICCA PER GIOCARE]</b></div>
              <div class="roadmap-item" style="cursor:default">AUDIO &amp; VOCI<br/>[SLOT PRONTI]</div>
            </div>
            <button class="btn-primary" id="start-btn">AVVIA BOOTLEG [DA ATTO 01]</button>
          </div>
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

  public hideBootScreen(): void {
    this.bootScreen.style.display = 'none';
    this.endScreen.style.display = 'none';
    this.pauseOverlayEl.style.display = 'none';
  }

  public showBootScreen(): void {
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

  public setTrackName(name: string | null): void {
    this.trackLabel.textContent = name ? `♫ NO LABEL: ${name}` : 'PAE AUDIO: SFX LIVE (SLOT PRONTO)';
  }

  public setGraphicsLabel(mode: GraphicsMode): void {
    const el = this.root.querySelector('#gfx-label');
    if (!el) return;
    if (mode === 'ps2') el.textContent = '[G] GRAFICA: PS2 (960×540)';
    else if (mode === 'hd') el.textContent = '[G] GRAFICA: HD (NATIVA)';
    else el.textContent = '[G] GRAFICA: PS1 (426×240)';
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
        <div class="book-card"><b>NO LABEL (CARLO)</b><br/>Produttore di Cyberpadania e fondatore PAE. Ti ha messo in mano il fascicolo sotto i portici di Conselve.</div>
        <div class="book-card"><b>LA SERTE</b><br/>Veneto d’Acciaio / Amianto-PFAS. Ti apre il passaggio al Supermercato Ciano e ti passa lo Sparachiodi [4].</div>
        <div class="book-card"><b>SICKMATTEO665½</b><br/>Bologna-PD. Occhialini ovali, cargo, Salomon. Dice che la sua gentilezza contrasta l’eteropessimismo.</div>
        <div class="book-card"><b>JOAQUIM MERDAVIC</b><br/>Strategia della Tensione e odio per gli autovelox su Via Roma. Tifa Fleximan.</div>
        <div class="book-card"><b>EL VECIO MARITAN</b><br/>Custode dei campi veneti col bastone contro i cani randagi.</div>
        <div class="book-card"><b>IL PARON DELL’AMIANTO</b><br/>Tiene sequestrato il master di Enter the Void dentro il SUV Blindato al Capannone Nord.</div>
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

  public update(player: PlayerState, stats: LevelStats, world: GameLevel, nowSec: number): void {
    const hpPct = Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100));
    this.hpBar.style.width = `${hpPct}%`;
    this.hpVal.textContent = `${Math.ceil(player.hp)}`;

    const drunkPct = Math.round(player.drunk * 100);
    this.spritzBar.style.width = `${drunkPct}%`;
    this.spritzVal.textContent = `${drunkPct}% (${player.spritzBottles} scorte)`;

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

    if (world.boss && world.boss.state !== 'dead') {
      this.bossHudEl.style.display = 'block';
      this.bossNameEl.textContent =
        world.boss.state === 'staggered' ? 'SCUDI IN CORTO — COLPISCI ORA!' : world.boss.name;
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
      if (av.destroyed) continue;
      const [ax, ay] = toRadar(av.position.x, av.position.z);
      ctx.fillStyle = blink ? '#ff8800' : '#ff3300';
      ctx.beginPath();
      ctx.moveTo(ax, ay - 4);
      ctx.lineTo(ax - 3.5, ay + 3);
      ctx.lineTo(ax + 3.5, ay + 3);
      ctx.closePath();
      ctx.fill();
    }

    if (world.boss && world.boss.state !== 'dead') {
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

  public showEndScreen(player: PlayerState, stats: LevelStats, reason: 'victory' | 'dead'): void {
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

    let rank = 'ABOCIA';
    if (reason === 'dead') {
      rank = 'LASCIATO AGLI SCIACALLI IN PADANIA';
    } else if (player.score >= 5500) {
      rank = 'RANGO: SINDACO DI CONSELVE';
    } else if (player.score >= 3500) {
      rank = 'RANGO: VENETO D’ACCIAIO';
    } else if (player.score >= 1800) {
      rank = 'RANGO: TOSO SVEGLIO';
    }

    rankEl.textContent = rank;
    statsEl.innerHTML = `
      <div>Esito operazione</div><b>${reason === 'victory' ? 'MASTER DI ENTER THE VOID LIBERATO!' : `CADUTO ALL’ATTO ${stats.actNumber}`}</b>
      <div>Punteggio Totale (Max ×${stats.maxCombo})</div><b>${player.score} PTS</b>
      <div>Spritz Campari bevuti</div><b>${stats.spritzDrunk}</b>
      <div>Litri pisciati in giro</div><b>${stats.litersPeed.toFixed(1)} L</b>
      <div>Scivoloni causati</div><b>${stats.slipsCaused}</b>
      <div>Autovelox / Casse fritte</div><b>${stats.autoveloxFried}</b>
      <div>Carrelli / Fusti / Cartelli</div><b>${stats.propsBroken + stats.cartsKicked + stats.barrelsExploded}</b>
      <div>Boss SUV Blindato</div><b>${stats.bossDefeated ? 'DISTRUTTO' : 'ANCORA INTERO'}</b>
    `;
  }
}
