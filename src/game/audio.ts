export class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.85;

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.01) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainVal: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 0.94 + Math.random() * 0.12;
    const scaledGain = Math.max(0.001, gainVal * this.volume);

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd * jitter), now + duration);

    gain.gain.setValueAtTime(scaledGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public playShoot(): void {
    this.playTone(540, 140, 0.12, 'sawtooth', 0.11);
  }

  public playTurretShoot(): void {
    this.playTone(760, 240, 0.08, 'square', 0.065);
  }

  public playArmButton(): void {
    this.playTone(880, 1320, 0.09, 'sine', 0.11);
  }

  public playBuild(): void {
    this.playTone(220, 120, 0.11, 'triangle', 0.14);
  }

  public playDelete(): void {
    this.playTone(320, 95, 0.14, 'sawtooth', 0.09);
  }

  public playBreak(): void {
    this.playTone(170, 48, 0.22, 'sawtooth', 0.16);
  }

  public playHit(): void {
    this.playTone(260, 110, 0.08, 'triangle', 0.09);
  }

  public playJump(): void {
    this.playTone(210, 410, 0.11, 'sine', 0.08);
  }

  public playHitch(): void {
    this.playTone(340, 520, 0.12, 'square', 0.1);
  }

  public playZombieDown(): void {
    this.playTone(190, 75, 0.18, 'sawtooth', 0.11);
  }

  public playPlayerHurt(): void {
    this.playTone(150, 65, 0.2, 'sawtooth', 0.16);
  }

  public playCarHorn(isSmallCar: boolean): void {
    const f = isSmallCar ? 520 : 370;
    this.playTone(f, f * 0.98, 0.18, 'sawtooth', 0.08);
  }

  public playLogicClick(active: boolean): void {
    this.playTone(active ? 520 : 340, active ? 780 : 210, 0.08, 'square', 0.09);
  }

  public playWireConnect(): void {
    this.playTone(620, 1180, 0.11, 'sine', 0.1);
  }

  public playDoorSlide(): void {
    this.playTone(180, 260, 0.16, 'triangle', 0.09);
  }

  public playPiston(): void {
    this.playTone(150, 95, 0.14, 'sawtooth', 0.11);
  }

  public playGravGrab(grabbed: boolean): void {
    this.playTone(grabbed ? 220 : 440, grabbed ? 560 : 190, 0.14, 'sine', 0.12);
  }

  public playGravThrow(): void {
    this.playTone(480, 110, 0.18, 'sawtooth', 0.14);
  }

  public playFreezeToggle(frozen: boolean): void {
    this.playTone(frozen ? 740 : 420, frozen ? 1120 : 240, 0.12, 'triangle', 0.11);
  }

  public playWeld(): void {
    this.playTone(920, 420, 0.14, 'sawtooth', 0.12);
    this.playTone(1380, 680, 0.11, 'square', 0.06);
  }

  public playCrash(wrecked = false): void {
    this.playTone(wrecked ? 120 : 190, 42, wrecked ? 0.34 : 0.16, 'sawtooth', wrecked ? 0.22 : 0.14);
    this.playTone(wrecked ? 240 : 320, 75, wrecked ? 0.26 : 0.12, 'square', wrecked ? 0.11 : 0.07);
  }

  public playTrash(): void {
    this.playTone(280, 75, 0.22, 'sawtooth', 0.15);
    this.playTone(180, 45, 0.28, 'triangle', 0.12);
  }

  public playTrainHorn(): void {
    this.playTone(370, 365, 0.52, 'sawtooth', 0.15);
    this.playTone(440, 435, 0.52, 'sawtooth', 0.12);
  }

  public playTrainChime(): void {
    this.playTone(587, 587, 0.28, 'sine', 0.12);
    setTimeout(() => {
      this.playTone(440, 440, 0.38, 'sine', 0.13);
    }, 240);
  }

  public playTrainDoors(open: boolean): void {
    this.playTone(open ? 420 : 280, open ? 760 : 160, 0.25, 'triangle', 0.11);
    this.playTone(180, 110, 0.12, 'square', 0.07);
  }

  public playCrossingBell(): void {
    // Classic metallic railway crossing ringer: "dr-dr-dr" rapid strikes
    this.playTone(1480, 1440, 0.09, 'triangle', 0.11);
    setTimeout(() => {
      this.playTone(1520, 1460, 0.09, 'triangle', 0.1);
    }, 95);
    setTimeout(() => {
      this.playTone(1490, 1420, 0.1, 'triangle', 0.09);
    }, 190);
  }

  public playBarrierMotor(closing: boolean): void {
    this.playTone(closing ? 240 : 180, closing ? 150 : 290, 0.26, 'sawtooth', 0.08);
  }

  public playSwitchClunk(): void {
    this.playTone(210, 90, 0.16, 'square', 0.13);
    this.playTone(540, 320, 0.1, 'triangle', 0.09);
  }
}

