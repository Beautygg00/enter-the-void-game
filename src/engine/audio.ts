// Zero-spoiler Web Audio engine:
// - Procedural retro PS1/PS2 SFX + ambient foggy Padania night hum
// - Optional instrumental track slot loaded from /assets/audio/instrumentals/manifest.json
//   (remains empty until No Label supplies stem/instrumental files)

interface InstrumentalManifest {
  [slot: string]: string;
}

const TRACK_LABELS: Record<string, string> = {
  'sentirsi-diverso.mp3': 'SENTIRSI DIVERSO',
  'barbero.mp3': 'BARB-ERO',
  'texas-holdem.mp3': "TEXAS HOLD'EM",
  'occhi-marroni.mp3': 'OCCHI MARRONI',
};

function formatTrackLabel(url: string, fallback: string): string {
  const filename = url.split('/').pop() ?? fallback;
  return TRACK_LABELS[filename] ?? filename;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private musicGain: GainNode | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private ambientGain: GainNode | null = null;
  private manifest: InstrumentalManifest = {};
  private voiceManifest: InstrumentalManifest = {};
  private musicCache = new Map<string, AudioBuffer>();
  private voiceCache = new Map<string, AudioBuffer>();
  private sharedNoiseBuffer: AudioBuffer | null = null;
  private musicLoadGen = 0;
  private voiceLoadGen = 0;
  private lifecycleBound = false;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeVoicePriority: 'high' | 'normal' | null = null;
  private lastSporcaAt = 0;
  private lastSporcaId = '';
  private perIdCooldown = new Map<string, number>();
  private muted = false;

  // Continuous pee stream synth nodes
  private peeGain: GainNode | null = null;
  private peeFilter: BiquadFilterNode | null = null;
  private peeNoiseNode: AudioBufferSourceNode | null = null;

  public async init(): Promise<void> {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 900;
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.35;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);

      this.startAmbientHum();
    }

    if (!this.lifecycleBound) {
      this.lifecycleBound = true;
      const resumeIfNeeded = (): void => {
        if (this.ctx && this.ctx.state !== 'running') {
          void this.ctx.resume().catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) resumeIfNeeded();
      });
      window.addEventListener('touchstart', resumeIfNeeded, { passive: true });
      window.addEventListener('pointerdown', resumeIfNeeded, { passive: true });
    }

    if (this.ctx.state !== 'running') {
      await this.ctx.resume().catch(() => {});
    }

    try {
      const res = await fetch('assets/audio/instrumentals/manifest.json');
      if (res.ok) {
        this.manifest = (await res.json()) as InstrumentalManifest;
      }
    } catch {
      // No instrumentals configured yet — silent by design
    }

    try {
      const vRes = await fetch('assets/audio/voices/manifest.json');
      if (vRes.ok) {
        this.voiceManifest = (await vRes.json()) as InstrumentalManifest;
        void Promise.all(Object.keys(this.voiceManifest).map((id) => this.decodeVoice(id)));
      }
    } catch {
      // No voice lines configured yet
    }
  }

  private async decodeVoice(voiceId: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const cached = this.voiceCache.get(voiceId);
    if (cached) return cached;
    const url = this.voiceManifest[voiceId];
    if (!url) return null;
    try {
      const res = await fetch(url.replace(/^\//, ''));
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.voiceCache.set(voiceId, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  public stopVoiceLine(): void {
    this.voiceLoadGen++;
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // ignore
      }
      this.activeVoiceSource = null;
    }
    this.activeVoicePriority = null;
  }

  public async playVoiceLine(voiceId?: string): Promise<void> {
    this.stopVoiceLine();
    const gen = this.voiceLoadGen;
    if (!voiceId || !this.ctx || !this.masterGain) return;
    const decoded = await this.decodeVoice(voiceId);
    if (gen !== this.voiceLoadGen || !decoded || !this.ctx || !this.masterGain) return;

    const src = this.ctx.createBufferSource();
    src.buffer = decoded;
    const g = this.ctx.createGain();
    g.gain.value = 1.05;
    src.connect(g);
    g.connect(this.masterGain);
    src.onended = () => {
      if (this.activeVoiceSource === src) {
        this.activeVoiceSource = null;
        this.activeVoicePriority = null;
      }
    };
    src.start(0);
    this.activeVoiceSource = src;
    this.activeVoicePriority = 'high';
  }

  public playSporca(
    voiceId: string,
    opts?: { priority?: 'high' | 'normal'; cooldownMs?: number; perIdCooldownMs?: number; volume?: number }
  ): boolean {
    if (!this.ctx || !this.masterGain || !this.voiceManifest[voiceId]) return false;
    const priority = opts?.priority ?? 'normal';
    const nowMs = performance.now();

    if (priority === 'normal') {
      if (this.activeVoiceSource && this.activeVoicePriority === 'high') return false;
      if (nowMs - this.lastSporcaAt < (opts?.cooldownMs ?? 1900)) return false;
      if (opts?.perIdCooldownMs && nowMs - (this.perIdCooldown.get(voiceId) ?? 0) < opts.perIdCooldownMs) {
        return false;
      }
    }

    this.lastSporcaAt = nowMs;
    this.lastSporcaId = voiceId;
    this.perIdCooldown.set(voiceId, nowMs);
    const expectedGen = this.voiceLoadGen;

    void this.decodeVoice(voiceId).then((decoded) => {
      if (expectedGen !== this.voiceLoadGen || !decoded || !this.ctx || !this.masterGain) return;
      if (priority === 'normal' && this.activeVoiceSource && this.activeVoicePriority === 'high') return;
      this.stopVoiceLine();

      const src = this.ctx.createBufferSource();
      src.buffer = decoded;
      const g = this.ctx.createGain();
      g.gain.value = (opts?.volume ?? 1.0) * 0.8;
      src.connect(g);
      g.connect(this.masterGain);
      src.onended = () => {
        if (this.activeVoiceSource === src) {
          this.activeVoiceSource = null;
          this.activeVoicePriority = null;
        }
      };
      src.start(0);
      this.activeVoiceSource = src;
      this.activeVoicePriority = priority;
    });
    return true;
  }

  public playRandomSporca(
    ids: string[],
    opts?: { priority?: 'high' | 'normal'; cooldownMs?: number; volume?: number }
  ): string | null {
    if (ids.length === 0) return null;
    const pool = ids.length > 1 ? ids.filter((id) => id !== this.lastSporcaId) : ids;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return this.playSporca(chosen, opts) ? chosen : null;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setAmbientMuted(muted: boolean): void {
    if (!this.ambientGain || !this.ctx) return;
    this.ambientGain.gain.setTargetAtTime(muted ? 0 : 0.045, this.ctx.currentTime, 0.05);
  }

  public stopMusic(): void {
    this.musicLoadGen++;
    if (this.musicSource) {
      try {
        this.musicSource.stop();
      } catch {
        // ignore
      }
      this.musicSource = null;
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  public getAvailableSlots(): string[] {
    return Object.keys(this.manifest);
  }

  public async loadInstrumentalSlot(slot: string): Promise<string | null> {
    if (!this.ctx || !this.musicFilter) return null;
    const url = this.manifest[slot];
    if (!url) return null;
    const gen = ++this.musicLoadGen;

    try {
      let decoded = this.musicCache.get(url);
      if (!decoded) {
        const res = await fetch(url.replace(/^\//, ''));
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        decoded = await this.ctx.decodeAudioData(arr);
        this.musicCache.set(url, decoded);
      }
      if (gen !== this.musicLoadGen || !this.ctx || !this.musicFilter) return null;

      if (this.musicSource) {
        try {
          this.musicSource.stop();
        } catch {
          // ignore
        }
      }
      const src = this.ctx.createBufferSource();
      src.buffer = decoded;
      src.loop = true;
      src.connect(this.musicFilter);
      src.start(0);
      this.musicSource = src;
      return formatTrackLabel(url, slot);
    } catch {
      return null;
    }
  }

  public setDrunkMix(drunk: number): void {
    if (!this.ctx || !this.musicFilter || !this.musicGain) return;
    const d = Math.max(0, Math.min(1, drunk));
    const cutoff = 850 + Math.pow(d, 1.3) * 17000;
    this.musicFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.1);
    this.musicGain.gain.setTargetAtTime(0.28 + d * 0.34, this.ctx.currentTime, 0.1);
  }

  private createNoiseBuffer(_seconds = 2): AudioBuffer {
    if (this.sharedNoiseBuffer) return this.sharedNoiseBuffer;
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * 3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.sharedNoiseBuffer = buf;
    return buf;
  }

  private startAmbientHum(): void {
    if (!this.ctx || !this.masterGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(3);
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180;
    filter.Q.value = 1.4;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.045;

    src.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    src.start(0);
  }

  public playGunshot(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.16);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.65, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(now);

    const punch = this.ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(170, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    const pg = this.ctx.createGain();
    pg.gain.setValueAtTime(0.55, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    punch.connect(pg);
    pg.connect(this.masterGain);
    punch.start(now);
    punch.stop(now + 0.13);
  }

  public playReload(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((offset, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 480 : 690, now + offset);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.14, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });
  }

  public playBottleSwing(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.11);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playGlassSmash(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.25);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
  }

  public playStickHit(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.4, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playSpritzDrink(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Fizz + gulp tones
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.35);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4200;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);

    [0.08, 0.22].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now + offset);
      osc.frequency.exponentialRampToValueAtTime(420, now + offset + 0.09);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.2, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.11);
    });
  }

  public startPeeLoop(): void {
    if (!this.ctx || !this.masterGain || this.peeNoiseNode) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(2);
    src.loop = true;

    this.peeFilter = this.ctx.createBiquadFilter();
    this.peeFilter.type = 'bandpass';
    this.peeFilter.frequency.value = 1800;
    this.peeFilter.Q.value = 2.0;

    this.peeGain = this.ctx.createGain();
    this.peeGain.gain.value = 0.16;

    src.connect(this.peeFilter);
    this.peeFilter.connect(this.peeGain);
    this.peeGain.connect(this.masterGain);
    src.start(0);
    this.peeNoiseNode = src;
  }

  public updatePeeLoop(hittingMetal: boolean): void {
    if (!this.ctx || !this.peeFilter || !this.peeGain) return;
    const targetFreq = hittingMetal ? 3300 + Math.random() * 400 : 1650 + Math.random() * 250;
    this.peeFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.03);
    this.peeGain.gain.setTargetAtTime(hittingMetal ? 0.22 : 0.15, this.ctx.currentTime, 0.03);
  }

  public stopPeeLoop(): void {
    if (this.peeNoiseNode) {
      try {
        this.peeNoiseNode.stop();
        this.peeNoiseNode.disconnect();
      } catch {
        // ignore
      }
      this.peeNoiseNode = null;
      this.peeFilter = null;
      this.peeGain = null;
    }
  }

  public playZap(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.linearRampToValueAtTime(240, now + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playExplosion(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(0.75);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, now);
    lp.frequency.exponentialRampToValueAtTime(95, now + 0.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.85, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    noise.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    noise.start(now);
  }

  public playHurt(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playBlip(pitch = 440): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(pitch, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playKillFlash(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playKick(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.6, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCarAlarm(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const start = now + i * 0.42;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, start);
      osc.frequency.setValueAtTime(660, start + 0.2);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.39);
    }
  }

  public playSlip(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(1250, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playSignClang(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.24);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playEnemyTelegraph(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playCartCrash(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [620, 930].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.03);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.22);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.26, now + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.26);
    });
  }

  public playDoorToggle(opening: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Mechanical latch click
    const latch = this.ctx.createOscillator();
    latch.type = 'square';
    latch.frequency.setValueAtTime(opening ? 320 : 210, now);
    latch.frequency.exponentialRampToValueAtTime(opening ? 140 : 85, now + 0.055);
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.22, now);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    latch.connect(lg);
    lg.connect(this.masterGain);
    latch.start(now);
    latch.stop(now + 0.065);

    // Subtle hinge creak (open) or solid wooden/metal thud (close)
    const body = this.ctx.createOscillator();
    body.type = opening ? 'sawtooth' : 'triangle';
    if (opening) {
      body.frequency.setValueAtTime(195, now + 0.04);
      body.frequency.exponentialRampToValueAtTime(275, now + 0.24);
    } else {
      body.frequency.setValueAtTime(115, now + 0.05);
      body.frequency.exponentialRampToValueAtTime(42, now + 0.2);
    }
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = opening ? 620 : 340;
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(opening ? 0.09 : 0.28, now + 0.04);
    bg.gain.exponentialRampToValueAtTime(0.001, now + (opening ? 0.26 : 0.22));
    body.connect(filter);
    filter.connect(bg);
    bg.connect(this.masterGain);
    body.start(now + 0.04);
    body.stop(now + (opening ? 0.27 : 0.23));
  }

  public playShutterUnlock(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Heavy breaker switch clunk
    const clunk = this.ctx.createOscillator();
    clunk.type = 'square';
    clunk.frequency.setValueAtTime(280, now);
    clunk.frequency.exponentialRampToValueAtTime(70, now + 0.08);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.32, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    clunk.connect(cg);
    cg.connect(this.masterGain);
    clunk.start(now);
    clunk.stop(now + 0.1);

    // Motorized steel rolling shutter rumble + confirmation chime
    const motor = this.ctx.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(68, now + 0.08);
    motor.frequency.linearRampToValueAtTime(96, now + 0.72);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    const mg = this.ctx.createGain();
    mg.gain.setValueAtTime(0.24, now + 0.08);
    mg.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    motor.connect(filter);
    filter.connect(mg);
    mg.connect(this.masterGain);
    motor.start(now + 0.08);
    motor.stop(now + 0.82);

    const chime = this.ctx.createOscillator();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(520, now + 0.12);
    chime.frequency.setValueAtTime(780, now + 0.24);
    const kg = this.ctx.createGain();
    kg.gain.setValueAtTime(0.18, now + 0.12);
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    chime.connect(kg);
    kg.connect(this.masterGain);
    chime.start(now + 0.12);
    chime.stop(now + 0.52);
  }

  public playBossShieldDown(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }
}
