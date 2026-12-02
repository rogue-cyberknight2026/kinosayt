/**
 * Original Psychological-Drama Film Score Synthesizer for «UÇURUM»
 * Tempo: 66 BPM · Key: D Natural Minor / Phrygian Noir
 * Instrumentation: Stereo Hall Reverb, Warm Analog String Pad, Felt Upright Piano,
 * Expressive Vibrato Cello, and Subtle Psychological Heartbeat Sub-Pulse.
 */

const STEP_SECONDS = 60 / 66 / 2; // Eighth-note step (~0.4545s)
const LOOP_STEPS = 128; // 16 bars of 4/4 (eighth-note resolution, ~58s evolving cycle)

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 8-chord progression (each held for 2 bars = 16 eighth-note steps)
interface ChordVoicing {
  bass: number;
  pad: number[];
  arp: number[];
}

const CHORDS: ChordVoicing[] = [
  // Bars 1-2: Dm(add9)
  { bass: 38, pad: [50, 57, 64, 65], arp: [62, 69, 65, 64, 69, 74, 69, 65] },
  // Bars 3-4: Bbmaj7
  { bass: 34, pad: [46, 53, 57, 62], arp: [58, 65, 62, 69, 65, 62, 69, 65] },
  // Bars 5-6: Gm7
  { bass: 43, pad: [50, 55, 58, 65], arp: [55, 62, 65, 58, 62, 67, 65, 62] },
  // Bars 7-8: A7sus4 -> A(b9) tension
  { bass: 45, pad: [52, 57, 62, 67], arp: [57, 64, 67, 62, 64, 69, 61, 58] },
  // Bars 9-10: Dm(add9) lifted
  { bass: 38, pad: [50, 57, 62, 65], arp: [62, 69, 74, 69, 65, 69, 64, 69] },
  // Bars 11-12: Fmaj7/C
  { bass: 36, pad: [48, 53, 57, 64], arp: [60, 65, 69, 64, 69, 72, 69, 64] },
  // Bars 13-14: Gm9
  { bass: 43, pad: [50, 58, 62, 65], arp: [55, 62, 65, 70, 69, 65, 62, 58] },
  // Bars 15-16: Asus4 -> A7 dark cadence
  { bass: 45, pad: [52, 55, 58, 64], arp: [57, 64, 67, 61, 64, 70, 69, 64] },
];

// Poignant slow cello melody events keyed by 8th-note step (0..127)
const CELLO_PHRASES: Array<{ step: number; midi: number; durSteps: number; gain: number }> = [
  // First theme (bars 5-8)
  { step: 32, midi: 65, durSteps: 6, gain: 0.16 },
  { step: 38, midi: 64, durSteps: 2, gain: 0.14 },
  { step: 40, midi: 62, durSteps: 8, gain: 0.17 },
  { step: 48, midi: 67, durSteps: 6, gain: 0.16 },
  { step: 54, midi: 65, durSteps: 2, gain: 0.14 },
  { step: 56, midi: 64, durSteps: 8, gain: 0.16 },

  // Emotional peak (bars 9-16)
  { step: 64, midi: 69, durSteps: 6, gain: 0.18 },
  { step: 70, midi: 70, durSteps: 2, gain: 0.16 },
  { step: 72, midi: 69, durSteps: 4, gain: 0.17 },
  { step: 76, midi: 65, durSteps: 4, gain: 0.15 },
  { step: 80, midi: 64, durSteps: 8, gain: 0.16 },
  { step: 88, midi: 62, durSteps: 8, gain: 0.15 },
  { step: 96, midi: 67, durSteps: 6, gain: 0.17 },
  { step: 102, midi: 65, durSteps: 2, gain: 0.15 },
  { step: 104, midi: 64, durSteps: 6, gain: 0.16 },
  { step: 110, midi: 61, durSteps: 4, gain: 0.15 },
  { step: 114, midi: 62, durSteps: 12, gain: 0.16 },
];

function createConcertHallImpulse(ctx: AudioContext, durationSec = 3.2): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const decay = Math.pow(1 - t, 2.75);
      const white = Math.random() * 2 - 1;
      // Warm high-frequency absorption typical of dark cinema halls
      lp = lp * 0.72 + white * 0.28;
      channelData[i] = lp * decay * 0.65;
    }
  }
  return impulse;
}

class CinemaScoreEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;

  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private isPlaying = false;

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.02;
      compressor.release.value = 0.25;

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = 6200;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;

      const dry = ctx.createGain();
      dry.gain.value = 0.72;

      const wet = ctx.createGain();
      wet.gain.value = 0.52;

      const reverb = ctx.createConvolver();
      reverb.buffer = createConcertHallImpulse(ctx, 3.2);

      dry.connect(warmFilter);
      wet.connect(reverb);
      reverb.connect(warmFilter);

      warmFilter.connect(compressor);
      compressor.connect(master);
      master.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.dryBus = dry;
      this.wetBus = wet;
      this.analyser = analyser;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    return this.ctx;
  }

  public async start(): Promise<boolean> {
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return false;

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }

    if (this.isPlaying) return true;
    this.isPlaying = true;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0.62, now + 2.0);

    this.nextStepTime = now + 0.06;
    if (this.schedulerTimer === null) {
      this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 90);
    }
    return true;
  }

  public pause(): void {
    if (!this.ctx || !this.masterGain) return;
    this.isPlaying = false;

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.7);

    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  public getActive(): boolean {
    return this.isPlaying;
  }

  /**
   * Returns 4 normalized bar levels (0..1) directly driven by live FFT energy.
   */
  public sampleMeterLevels(): [number, number, number, number] {
    if (!this.isPlaying || !this.analyser || !this.freqBins) {
      return [0.16, 0.16, 0.16, 0.16];
    }
    this.analyser.getByteFrequencyData(this.freqBins);
    const b0 = Math.min(1, Math.max(0.18, (this.freqBins[1] || 0) / 185));
    const b1 = Math.min(1, Math.max(0.22, (this.freqBins[3] || 0) / 160));
    const b2 = Math.min(1, Math.max(0.2, (this.freqBins[5] || 0) / 145));
    const b3 = Math.min(1, Math.max(0.16, (this.freqBins[8] || 0) / 125));
    return [b0, b1, b2, b3];
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.isPlaying) return;
    const lookAheadSec = 0.25;

    while (this.nextStepTime < this.ctx.currentTime + lookAheadSec) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      this.nextStepTime += STEP_SECONDS;
      this.currentStep = (this.currentStep + 1) % LOOP_STEPS;
    }
  }

  private scheduleStep(step: number, time: number): void {
    const chordIdx = Math.floor(step / 16) % CHORDS.length;
    const chord = CHORDS[chordIdx];
    const stepInChord = step % 16;

    // 1. Deep Pad & Sub Bass swell at the start of every 2-bar chord
    if (stepInChord === 0) {
      const chordDur = STEP_SECONDS * 16;
      this.triggerSubBass(midiToFreq(chord.bass), time, chordDur);
      chord.pad.forEach((note, i) => {
        this.triggerStringPad(midiToFreq(note), time + i * 0.04, chordDur);
      });
    }

    // 2. Felt Upright Piano Motif (quarter notes + delicate syncopated breath)
    if (stepInChord % 2 === 0) {
      const arpNote = chord.arp[(stepInChord / 2) % chord.arp.length];
      const humanOffset = ((step * 7) % 5) * 0.0025;
      const accent = stepInChord === 0 || stepInChord === 8 ? 0.16 : 0.115;
      this.triggerFeltPiano(midiToFreq(arpNote), time + humanOffset, STEP_SECONDS * 3.4, accent);
    }

    // 3. Expressive Solo Cello Lead
    for (const note of CELLO_PHRASES) {
      if (note.step === step) {
        this.triggerCello(
          midiToFreq(note.midi),
          time,
          note.durSteps * STEP_SECONDS,
          note.gain
        );
      }
    }

    // 4. Subtle Psychological Heartbeat Pulse during tense second half (bars 9-16)
    if (step >= 64) {
      const beatInBar = step % 8;
      if (beatInBar === 0) {
        this.triggerHeartbeat(time, 0.18);
      } else if (beatInBar === 2) {
        this.triggerHeartbeat(time + 0.06, 0.1);
      }
    }
  }

  private triggerSubBass(freq: number, time: number, dur: number): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const osc = this.ctx.createOscillator();
    const subOsc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, time);
    filter.frequency.linearRampToValueAtTime(220, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(130, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.24, time + 1.4);
    gain.gain.setValueAtTime(0.22, time + dur - 1.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.3);

    osc.connect(filter);
    subOsc.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(this.wetBus);

    osc.start(time);
    subOsc.start(time);
    osc.stop(time + dur + 0.4);
    subOsc.stop(time + dur + 0.4);
  }

  private triggerStringPad(freq: number, time: number, dur: number): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(freq, time);
    oscA.detune.setValueAtTime(-7, time);

    oscB.type = 'sawtooth';
    oscB.frequency.setValueAtTime(freq, time);
    oscB.detune.setValueAtTime(7, time);

    filter.type = 'lowpass';
    filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(320, time);
    filter.frequency.linearRampToValueAtTime(680, time + dur * 0.5);
    filter.frequency.linearRampToValueAtTime(360, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.038, time + 1.8);
    gain.gain.setValueAtTime(0.036, time + dur - 1.8);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.5);

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(this.wetBus);

    oscA.start(time);
    oscB.start(time);
    oscA.stop(time + dur + 0.6);
    oscB.stop(time + dur + 0.6);
  }

  private triggerFeltPiano(freq: number, time: number, dur: number, peakGain: number): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const overtoneGain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, time);
    overtoneGain.gain.setValueAtTime(0.22, time);
    overtoneGain.gain.exponentialRampToValueAtTime(0.02, time + 0.45);

    // Muffled felt-hammer lowpass sweep
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, time);
    filter.frequency.exponentialRampToValueAtTime(340, time + dur * 0.85);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(this.wetBus);

    osc.start(time);
    overtone.start(time);
    osc.stop(time + dur + 0.1);
    overtone.stop(time + dur + 0.1);
  }

  private triggerCello(freq: number, time: number, dur: number, peakGain: number): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    const osc = this.ctx.createOscillator();
    const vibrato = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.992, time);
    osc.frequency.linearRampToValueAtTime(freq, time + 0.16);

    vibrato.type = 'sine';
    vibrato.frequency.setValueAtTime(5.1, time);
    vibGain.gain.setValueAtTime(0, time);
    vibGain.gain.linearRampToValueAtTime(freq * 0.0055, time + 0.45);

    vibrato.connect(vibGain);
    vibGain.connect(osc.frequency);

    filter.type = 'lowpass';
    filter.Q.value = 2.1;
    filter.frequency.setValueAtTime(520, time);
    filter.frequency.linearRampToValueAtTime(1020, time + dur * 0.4);
    filter.frequency.linearRampToValueAtTime(580, time + dur);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.42);
    gain.gain.setValueAtTime(peakGain * 0.85, time + dur - 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.25);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.dryBus);
    gain.connect(this.wetBus);

    osc.start(time);
    vibrato.start(time);
    osc.stop(time + dur + 0.35);
    vibrato.stop(time + dur + 0.35);
  }

  private triggerHeartbeat(time: number, peakGain: number): void {
    if (!this.ctx || !this.dryBus) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(62, time);
    osc.frequency.exponentialRampToValueAtTime(34, time + 0.18);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(gain);
    gain.connect(this.dryBus);

    osc.start(time);
    osc.stop(time + 0.28);
  }
}

export const cinemaScore = new CinemaScoreEngine();
