export interface MobileCallbacks {
  onFire: () => void;
  onKick: () => void;
  onSpritz: () => void;
  onReload: () => void;
  onInteract: () => void;
  onPause: () => void;
  onBook: () => void;
  onCycleGfx: () => void;
  onCycleWeapon: () => void;
}

export interface MobileControlState {
  forward: number;
  strafe: number;
  peeHeld: boolean;
  fireHeld: boolean;
}

export class MobileControls {
  private readonly root: HTMLElement;
  private readonly callbacks: MobileCallbacks;
  private wrap!: HTMLDivElement;
  private moveZone!: HTMLDivElement;
  private lookZone!: HTMLDivElement;
  private joyBase!: HTMLDivElement;
  private joyThumb!: HTMLDivElement;
  private interactBtn!: HTMLButtonElement;
  private kickBtn!: HTMLButtonElement;

  private touchEnabled = false;
  private visible = false;

  private moveTouchId: number | null = null;
  private moveCenterX = 0;
  private moveCenterY = 0;
  private lookTouchId: number | null = null;
  private lookLastX = 0;
  private lookLastY = 0;

  private forward = 0;
  private strafe = 0;
  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private peeHeld = false;
  private fireHeld = false;
  private releaseFire: () => void = () => {};

  constructor(hostRoot: HTMLElement, callbacks: MobileCallbacks) {
    this.root = hostRoot;
    this.callbacks = callbacks;

    this.detectInitialTouch();
    this.buildDOM();
    this.bindEvents();
  }

  private detectInitialTouch(): void {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const hasTouch = 'ontouchstart' in window && navigator.maxTouchPoints > 0;
    const forcedTouch = new URLSearchParams(window.location.search).get('touch') === '1';
    if (coarse || hasTouch || forcedTouch) {
      this.enableTouchMode();
    } else {
      const unlockTouch = (): void => {
        this.enableTouchMode();
      };
      window.addEventListener('touchstart', unlockTouch, { passive: true, once: true });
    }
  }

  private enableTouchMode(): void {
    if (this.touchEnabled) return;
    this.touchEnabled = true;
    document.body.classList.add('touch-device');
  }

  public isTouchDevice(): boolean {
    return this.touchEnabled || document.body.classList.contains('touch-device');
  }

  private buildDOM(): void {
    this.wrap = document.createElement('div');
    this.wrap.id = 'mobile-controls';
    this.wrap.className = 'mobile-controls';
    this.wrap.innerHTML = `
      <div class="touch-move-zone" id="touch-move-zone">
        <div class="joy-base" id="joy-base">
          <div class="joy-thumb" id="joy-thumb"></div>
        </div>
      </div>
      <div class="touch-look-zone" id="touch-look-zone"></div>

      <div class="mobile-top-btns" id="mobile-top-btns">
        <button type="button" class="m-top-btn" id="mbtn-pause">PAUSA</button>
        <button type="button" class="m-top-btn" id="mbtn-book">LIBRO</button>
        <button type="button" class="m-top-btn" id="mbtn-gfx">GFX</button>
      </div>

      <button type="button" class="m-interact-btn" id="mbtn-interact" style="display:none">PARLA / USA</button>

      <div class="mobile-actions">
        <div class="m-sub-row">
          <button type="button" class="m-btn m-btn-sm" id="mbtn-reload">R</button>
          <button type="button" class="m-btn m-btn-sm" id="mbtn-weapon">ARMA</button>
          <button type="button" class="m-btn m-btn-spritz" id="mbtn-spritz">SPRITZ</button>
        </div>
        <div class="m-main-row">
          <button type="button" class="m-btn m-btn-kick" id="mbtn-kick">CALCIO</button>
          <button type="button" class="m-btn m-btn-pee" id="mbtn-pee">PISCIA</button>
          <button type="button" class="m-btn m-btn-fire" id="mbtn-fire">SPARA</button>
        </div>
      </div>
    `;

    this.root.appendChild(this.wrap);
    this.moveZone = this.wrap.querySelector('#touch-move-zone')!;
    this.lookZone = this.wrap.querySelector('#touch-look-zone')!;
    this.joyBase = this.wrap.querySelector('#joy-base')!;
    this.joyThumb = this.wrap.querySelector('#joy-thumb')!;
    this.interactBtn = this.wrap.querySelector('#mbtn-interact')!;
    this.kickBtn = this.wrap.querySelector('#mbtn-kick')!;
  }

  private bindEvents(): void {
    const joyMaxRadius = 40;

    const updateJoystick = (clientX: number, clientY: number): void => {
      const dx = clientX - this.moveCenterX;
      const dy = clientY - this.moveCenterY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(joyMaxRadius, dist);
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : 0;

      const knobX = nx * clamped;
      const knobY = ny * clamped;
      this.joyThumb.style.transform = `translate(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px)`;

      const mag = clamped / joyMaxRadius;
      const deadzone = 0.14;
      if (mag < deadzone) {
        this.strafe = 0;
        this.forward = 0;
      } else {
        this.strafe = nx * mag;
        this.forward = -ny * mag;
      }
    };

    const resetJoystick = (): void => {
      this.moveTouchId = null;
      this.forward = 0;
      this.strafe = 0;
      this.joyBase.classList.remove('active');
      this.joyThumb.style.transform = 'translate(0px, 0px)';
    };

    this.moveZone.addEventListener(
      'touchstart',
      (e) => {
        if (!this.visible) return;
        e.preventDefault();
        this.enableTouchMode();
        if (this.moveTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.moveTouchId = t.identifier;
        const rect = this.joyBase.getBoundingClientRect();
        if (rect.width > 0) {
          this.moveCenterX = rect.left + rect.width * 0.5;
          this.moveCenterY = rect.top + rect.height * 0.5;
        } else {
          this.moveCenterX = t.clientX;
          this.moveCenterY = t.clientY;
        }
        this.joyBase.classList.add('active');
        updateJoystick(t.clientX, t.clientY);
      },
      { passive: false }
    );

    this.moveZone.addEventListener(
      'touchmove',
      (e) => {
        if (this.moveTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.moveTouchId) {
            e.preventDefault();
            updateJoystick(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const endMoveTouch = (e: TouchEvent): void => {
      if (this.moveTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.moveTouchId) {
          resetJoystick();
          break;
        }
      }
    };
    this.moveZone.addEventListener('touchend', endMoveTouch, { passive: true });
    this.moveZone.addEventListener('touchcancel', endMoveTouch, { passive: true });

    // Right look drag zone
    this.lookZone.addEventListener(
      'touchstart',
      (e) => {
        if (!this.visible) return;
        e.preventDefault();
        this.enableTouchMode();
        if (this.lookTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.lookTouchId = t.identifier;
        this.lookLastX = t.clientX;
        this.lookLastY = t.clientY;
      },
      { passive: false }
    );

    this.lookZone.addEventListener(
      'touchmove',
      (e) => {
        if (this.lookTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === this.lookTouchId) {
            e.preventDefault();
            this.lookDeltaX += t.clientX - this.lookLastX;
            this.lookDeltaY += t.clientY - this.lookLastY;
            this.lookLastX = t.clientX;
            this.lookLastY = t.clientY;
            break;
          }
        }
      },
      { passive: false }
    );

    const endLookTouch = (e: TouchEvent): void => {
      if (this.lookTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.lookTouchId) {
          this.lookTouchId = null;
          break;
        }
      }
    };
    this.lookZone.addEventListener('touchend', endLookTouch, { passive: true });
    this.lookZone.addEventListener('touchcancel', endLookTouch, { passive: true });

    const fireBtn = this.wrap.querySelector<HTMLButtonElement>('#mbtn-fire')!;
    let fireTouchId: number | null = null;
    let fireLastX = 0;
    let fireLastY = 0;
    fireBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        const t = e.changedTouches[0];
        if (!t || fireTouchId !== null) return;
        fireTouchId = t.identifier;
        fireLastX = t.clientX;
        fireLastY = t.clientY;
        this.fireHeld = true;
        fireBtn.classList.add('active');
        this.callbacks.onFire();
      },
      { passive: false }
    );
    // Trascinando il dito partito da SPARA si mira: un solo pollice fa entrambe le cose.
    fireBtn.addEventListener(
      'touchmove',
      (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier !== fireTouchId) continue;
          e.preventDefault();
          this.lookDeltaX += t.clientX - fireLastX;
          this.lookDeltaY += t.clientY - fireLastY;
          fireLastX = t.clientX;
          fireLastY = t.clientY;
        }
      },
      { passive: false }
    );
    const stopFire = (e: TouchEvent): void => {
      if (!Array.from(e.changedTouches).some((t) => t.identifier === fireTouchId)) return;
      fireTouchId = null;
      this.fireHeld = false;
      fireBtn.classList.remove('active');
    };
    this.releaseFire = () => {
      fireTouchId = null;
    };
    fireBtn.addEventListener('touchend', stopFire, { passive: true });
    fireBtn.addEventListener('touchcancel', stopFire, { passive: true });

    const peeBtn = this.wrap.querySelector<HTMLButtonElement>('#mbtn-pee')!;
    peeBtn.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.peeHeld = true;
        peeBtn.classList.add('active');
      },
      { passive: false }
    );
    const stopPee = (): void => {
      this.peeHeld = false;
      peeBtn.classList.remove('active');
    };
    peeBtn.addEventListener('touchend', stopPee, { passive: true });
    peeBtn.addEventListener('touchcancel', stopPee, { passive: true });

    const bindTap = (selector: string, cb: () => void): void => {
      const btn = this.wrap.querySelector<HTMLButtonElement>(selector)!;
      btn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          btn.classList.add('active');
          cb();
        },
        { passive: false }
      );
      const clear = (): void => btn.classList.remove('active');
      btn.addEventListener('touchend', clear, { passive: true });
      btn.addEventListener('touchcancel', clear, { passive: true });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this.isTouchDevice()) return;
        cb();
      });
    };

    bindTap('#mbtn-kick', () => this.callbacks.onKick());
    bindTap('#mbtn-spritz', () => this.callbacks.onSpritz());
    bindTap('#mbtn-weapon', () => this.callbacks.onCycleWeapon());
    bindTap('#mbtn-reload', () => this.callbacks.onReload());
    bindTap('#mbtn-interact', () => this.callbacks.onInteract());
    bindTap('#mbtn-pause', () => this.callbacks.onPause());
    bindTap('#mbtn-book', () => this.callbacks.onBook());
    bindTap('#mbtn-gfx', () => this.callbacks.onCycleGfx());
  }

  public setVisible(visible: boolean): void {
    if (this.visible === visible) return;
    this.visible = visible;
    this.wrap.classList.toggle('visible', visible);
    if (!visible) {
      this.reset();
    }
  }

  public setInteractLabel(label: string | null): void {
    if (!label) {
      this.interactBtn.style.display = 'none';
      return;
    }
    this.interactBtn.textContent = label.replace(/^\[E\]\s*/i, '');
    this.interactBtn.style.display = 'block';
  }

  public setKickAvailable(available: boolean): void {
    // visibility e non display, così PISCIA e SPARA non si spostano sotto il pollice.
    this.kickBtn.style.visibility = available ? 'visible' : 'hidden';
  }

  public getState(): MobileControlState {
    return {
      forward: this.forward,
      strafe: this.strafe,
      peeHeld: this.peeHeld,
      fireHeld: this.fireHeld,
    };
  }

  public consumeLookDelta(): { dx: number; dy: number } {
    const out = { dx: this.lookDeltaX, dy: this.lookDeltaY };
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return out;
  }

  public reset(): void {
    this.moveTouchId = null;
    this.lookTouchId = null;
    this.forward = 0;
    this.strafe = 0;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.peeHeld = false;
    this.fireHeld = false;
    this.releaseFire();
    this.joyBase.classList.remove('active');
    this.joyThumb.style.transform = 'translate(0px, 0px)';
    this.wrap.querySelectorAll('.active').forEach((el) => el.classList.remove('active'));
  }
}
