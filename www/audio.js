/* 程序化 Web Audio 引擎：带感 Darksynth/Cult 配乐 + 枪枪到肉打击音效 */
(function () {
  "use strict";

  class CultAudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.compressor = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.bgmMuted = false;
      this.mode = "idle"; // idle | title | combat | boss | pause
      this.step = 0;
      this.nextNoteTime = 0;
      this.schedulerId = null;
      this.waveIntensity = 1;
      this.lastShotAt = 0;
      this.lastHitAt = 0;
      this.lastGibAt = 0;
      this.lastBleatAt = 0;
      this.lastPickupAt = 0;
      this.pickupStreak = 0;
      this.lastWepAt = 0;
      this.droneOscs = null;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;

      this.ctx = new AC();

      // 动态压缩防止百只羊爆炸削波
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.78;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.38;

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.82;

      this.musicGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.master);
      this.master.connect(this.ctx.destination);

      // 预生成白噪缓冲
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 1.5, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      if (!this.schedulerId) {
        this.schedulerId = setInterval(() => this._tickMusic(), 28);
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.03);
      }
      return this.muted;
    }

    toggleMusic() {
      this.bgmMuted = !this.bgmMuted;
      if (this.musicGain && this.ctx) {
        const target = this.bgmMuted ? 0 : (this.mode === "boss" ? 0.44 : this.mode === "pause" ? 0.14 : 0.36);
        this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
      }
      return this.bgmMuted;
    }

    setMode(mode, intensity = 1) {
      this.mode = mode;
      this.waveIntensity = intensity;
      if (!this.ctx) return;

      if (mode === "title") {
        this._startTitleDrone();
      } else {
        this._stopTitleDrone();
      }

      if (this.bgmMuted) {
        this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        return;
      }

      if (mode === "combat" || mode === "boss") {
        if (this.nextNoteTime < this.ctx.currentTime) {
          this.nextNoteTime = this.ctx.currentTime + 0.04;
        }
        this.musicGain.gain.setTargetAtTime(mode === "boss" ? 0.44 : 0.36, this.ctx.currentTime, 0.15);
      } else if (mode === "pause") {
        this.musicGain.gain.setTargetAtTime(0.14, this.ctx.currentTime, 0.1);
      } else if (mode === "title") {
        this.musicGain.gain.setTargetAtTime(0.32, this.ctx.currentTime, 0.25);
      }
    }

    _startTitleDrone() {
      if (this.droneOscs || !this.ctx) return;
      const now = this.ctx.currentTime;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 185;
      filter.Q.value = 5.5;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.8);

      const o1 = this.ctx.createOscillator();
      o1.type = "sawtooth";
      o1.frequency.value = 41.2; // E1

      const o2 = this.ctx.createOscillator();
      o2.type = "triangle";
      o2.frequency.value = 61.74; // B1

      const lfo = this.ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 0.28;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 70;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      o1.connect(filter);
      o2.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      o1.start(now);
      o2.start(now);
      lfo.start(now);
      this.droneOscs = { o1, o2, lfo, gain };
    }

    _stopTitleDrone() {
      if (!this.droneOscs || !this.ctx) return;
      const now = this.ctx.currentTime;
      const { o1, o2, lfo, gain } = this.droneOscs;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.08);
      setTimeout(() => {
        try {
          o1.stop();
          o2.stop();
          lfo.stop();
        } catch (_) {}
      }, 400);
      this.droneOscs = null;
    }

    /* ====== 带感 Darksynth 节奏调度器 (16分音符步进) ====== */
    _tickMusic() {
      if (!this.ctx || this.ctx.state !== "running") return;
      if (this.mode !== "combat" && this.mode !== "boss") return;

      const bpm = this.mode === "boss" ? 148 : 128 + Math.min(18, (this.waveIntensity - 1) * 4);
      const stepDur = 60 / bpm / 4; // 16th note
      const lookahead = 0.12;

      if (this.nextNoteTime < this.ctx.currentTime - 0.1) {
        this.nextNoteTime = this.ctx.currentTime + 0.03;
      }

      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        this._scheduleMusicStep(this.step, this.nextNoteTime, stepDur);
        this.nextNoteTime += stepDur;
        this.step = (this.step + 1) % 64;
      }
    }

    _scheduleMusicStep(step, t, stepDur) {
      const barStep = step % 16;
      const bar = Math.floor(step / 16);
      const isBoss = this.mode === "boss";

      // 邪典弗里吉亚小调进行: E - F - G - E / C - B
      const bassRoots = isBoss
        ? [41.2, 43.65, 41.2, 38.89]
        : [41.2, 41.2, 43.65, 36.71];
      const root = bassRoots[bar % bassRoots.length];

      // 1) 重低音四拍底鼓 (Four-on-the-floor + Boss双踢)
      if (barStep % 4 === 0 || (isBoss && barStep === 14)) {
        this._playKick(t, isBoss ? 1.0 : 0.9);
      }

      // 2) 工业脆军鼓
      if (barStep === 4 || barStep === 12) {
        this._playSnare(t, isBoss ? 0.65 : 0.55);
      }

      // 3) 反拍金属闭镲
      if (barStep % 2 === 1 || (isBoss && barStep % 2 === 0)) {
        this._playHat(t, barStep % 4 === 2 ? 0.2 : 0.11);
      }

      // 4) 推进感锯齿波 Bassline（热线迈阿密味！）
      const oct = barStep % 2 === 1 ? 2 : 1;
      const bassMute = barStep % 4 === 0 ? 0.45 : 0.92; // 模拟 sidechain 抽吸
      this._playBass(t, root * oct, stepDur * 0.85, bassMute * (isBoss ? 0.46 : 0.4));

      // 5) 邪典分解琶音（第二波起加密，Boss 狂暴）
      const arpNotes = [
        root * 4,
        root * 4 * Math.pow(2, 1 / 12), // b2 弗里吉亚邪味
        root * 4 * Math.pow(2, 7 / 12), // 5th
        root * 4 * Math.pow(2, 10 / 12), // b7
        root * 8,
        root * 4 * Math.pow(2, 7 / 12),
        root * 4 * Math.pow(2, 3 / 12), // b3
        root * 4 * Math.pow(2, 1 / 12),
      ];
      if (isBoss || this.waveIntensity >= 2) {
        if (barStep % 2 === 0 || (isBoss && barStep % 4 === 3)) {
          const note = arpNotes[(barStep + bar * 3) % arpNotes.length];
          this._playLead(t, note, stepDur * 1.1, isBoss ? 0.17 : 0.11, isBoss);
        }
      } else if (barStep === 0 || barStep === 6 || barStep === 10) {
        const note = arpNotes[(barStep + bar) % arpNotes.length];
        this._playLead(t, note, stepDur * 2.2, 0.09, false);
      }

      // 6) 偶尔来一记邪典风琴重音 Stab
      if (bar === 3 && barStep === 12) {
        this._playStab(t, root * 4, stepDur * 3.5);
      }
    }

    _playKick(t, vol) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(148, t);
      osc.frequency.exponentialRampToValueAtTime(36, t + 0.11);
      g.gain.setValueAtTime(vol * 0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.19);
    }

    _playSnare(t, vol) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1750, t);
      bp.Q.value = 0.9;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * 0.55, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.musicGain);
      src.start(t);
      src.stop(t + 0.14);

      const tone = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      tone.type = "triangle";
      tone.frequency.setValueAtTime(210, t);
      tone.frequency.exponentialRampToValueAtTime(95, t + 0.06);
      tg.gain.setValueAtTime(vol * 0.35, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      tone.connect(tg);
      tg.connect(this.musicGain);
      tone.start(t);
      tone.stop(t + 0.09);
    }

    _playHat(t, vol) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 7200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * 0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.musicGain);
      src.start(t);
      src.stop(t + 0.05);
    }

    _playBass(t, freq, dur, vol) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(620, t);
      filter.frequency.exponentialRampToValueAtTime(170, t + dur);
      filter.Q.value = 3.2;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    _playLead(t, freq, dur, vol, harsh) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = harsh ? "sawtooth" : "square";
      osc.frequency.setValueAtTime(freq, t);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(harsh ? 2400 : 1400, t);
      filter.frequency.exponentialRampToValueAtTime(420, t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    _playStab(t, freq, dur) {
      const intervals = [1, 1.0595, 1.498]; // E - F - B 刺耳邪典和弦
      intervals.forEach((ratio) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const f = this.ctx.createBiquadFilter();
        osc.type = "sawtooth";
        osc.frequency.value = freq * ratio;
        f.type = "lowpass";
        f.frequency.setValueAtTime(1800, t);
        f.frequency.exponentialRampToValueAtTime(300, t + dur);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(f);
        f.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    }

    /* ====== 爽感战斗音效 ====== */
    playShot(power = 1, pelletCount = 1) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastShotAt < 0.028) return;
      this.lastShotAt = now;

      const heavy = pelletCount >= 4 || power >= 1.5;

      // 低频枪身撞击
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(heavy ? 185 : 250, now);
      sub.frequency.exponentialRampToValueAtTime(heavy ? 40 : 62, now + (heavy ? 0.13 : 0.075));
      sg.gain.setValueAtTime(heavy ? 0.42 : 0.28, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.14 : 0.08));
      sub.connect(sg);
      sg.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + 0.15);

      // 爆裂火药噪
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(heavy ? 1050 : 1900, now);
      bp.Q.value = heavy ? 0.55 : 0.85;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.46 : 0.3, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.085));
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.17);
    }

    playHit(isCrit = false) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastHitAt < 0.025) return;
      this.lastHitAt = now;

      // 枪枪到肉的湿闷打击
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = isCrit ? "square" : "sine";
      const base = isCrit ? 340 : 175;
      osc.frequency.setValueAtTime(base + Math.random() * 40, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + (isCrit ? 0.095 : 0.055));
      g.gain.setValueAtTime(isCrit ? 0.28 : 0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isCrit ? 0.1 : 0.06));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.11);

      if (isCrit) {
        // 清脆爆头/暴击裂响
        const ping = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        ping.type = "triangle";
        ping.frequency.setValueAtTime(1180, now);
        ping.frequency.exponentialRampToValueAtTime(560, now + 0.07);
        pg.gain.setValueAtTime(0.16, now);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        ping.connect(pg);
        pg.connect(this.sfxGain);
        ping.start(now);
        ping.stop(now + 0.08);
      }
    }

    playGib(big = false) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const minGap = big ? 0.08 : 0.05;
      if (now - this.lastGibAt < minGap) return;
      this.lastGibAt = now;

      // 爆体湿响 + 低音爆破
      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(big ? 130 : 165, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + (big ? 0.25 : 0.13));
      sg.gain.setValueAtTime(big ? 0.55 : 0.34, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.26 : 0.14));
      sub.connect(sg);
      sg.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + 0.27);

      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(big ? 2200 : 1450, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + (big ? 0.28 : 0.12));
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(big ? 0.45 : 0.26, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.3 : 0.13));
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.31);
    }

    playBleat(pitch = 1) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastBleatAt < 0.22) return;
      this.lastBleatAt = now;

      // 诡异羊叫颤音
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const bp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = "sawtooth";
      const baseFreq = (320 + Math.random() * 110) * pitch;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.linearRampToValueAtTime(baseFreq * 0.78, now + 0.22);

      lfo.type = "sine";
      lfo.frequency.value = 18;
      lfoGain.gain.value = 26 * pitch;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      bp.type = "bandpass";
      bp.frequency.value = 1100 * pitch;
      bp.Q.value = 2.6;

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.25);
      lfo.stop(now + 0.25);
    }

    playMelee() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(2200, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.35, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.16);
    }

    playDash() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(700, now);
      hp.frequency.exponentialRampToValueAtTime(2200, now + 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.15);
    }

    playPickup() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastPickupAt < 0.04) return;
      if (now - this.lastPickupAt > 0.6) this.pickupStreak = 0;
      else this.pickupStreak = Math.min(10, this.pickupStreak + 1);
      this.lastPickupAt = now;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const freq = 520 + this.pickupStreak * 48;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.055);
      g.gain.setValueAtTime(0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playHurt() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.25);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.27);
    }

    playLevelUp() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const notes = [329.6, 392.0, 493.9, 659.3];
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        const flt = this.ctx.createBiquadFilter();
        flt.type = "lowpass";
        flt.frequency.value = 1800;
        const t = now + i * 0.065;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.13, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }

    playCardPick() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playBossBell() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const freqs = [146.8, 220.0, 293.7, 466.2];
      freqs.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.22 / (i + 1), now);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 1.85);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 1.9);
      });
    }

    playElementWeapon(el) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      if (now - this.lastWepAt < 0.09) return;
      this.lastWepAt = now;

      if (el === "metal") {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1420 + Math.random() * 240, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.11);
      } else if (el === "wood") {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime(1100, now);
        bp.frequency.exponentialRampToValueAtTime(320, now + 0.11);
        bp.Q.value = 1.6;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.13);
      } else if (el === "water") {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(1680, now);
        osc.frequency.exponentialRampToValueAtTime(290, now + 0.13);
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 650;
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(hp);
        hp.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (el === "fire") {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(135, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.26);
      } else if (el === "earth") {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(112, now);
        osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
        g.gain.setValueAtTime(0.34, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.24);
      }
    }
  }

  window.CultAudio = new CultAudioEngine();
})();
