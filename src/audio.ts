import * as Tone from 'tone';

let piano: Tone.Sampler;
let audioStreamDest: any;

export const initAudio = async () => {
  await Tone.start();
  if (!piano) {
    piano = new Tone.Sampler({
      urls: {
        A0: "A0.mp3",
        C1: "C1.mp3",
        "D#1": "Ds1.mp3",
        "F#1": "Fs1.mp3",
        A1: "A1.mp3",
        C2: "C2.mp3",
        "D#2": "Ds2.mp3",
        "F#2": "Fs2.mp3",
        A2: "A2.mp3",
        C3: "C3.mp3",
        "D#3": "Ds3.mp3",
        "F#3": "Fs3.mp3",
        A3: "A3.mp3",
        C4: "C4.mp3",
        "D#4": "Ds4.mp3",
        "F#4": "Fs4.mp3",
        A4: "A4.mp3",
        C5: "C5.mp3",
        "D#5": "Ds5.mp3",
        "F#5": "Fs5.mp3",
        A5: "A5.mp3",
        C6: "C6.mp3",
        "D#6": "Ds6.mp3",
        "F#6": "Fs6.mp3",
        A6: "A6.mp3",
        C7: "C7.mp3",
        "D#7": "Ds7.mp3",
        "F#7": "Fs7.mp3",
        A7: "A7.mp3",
        C8: "C8.mp3"
      },
      release: 1,
      baseUrl: "https://tonejs.github.io/audio/salamander/"
    });
    
    // Create an effect chain to make it sound a bit better
    const delay = new Tone.PingPongDelay({
      delayTime: "4n",
      feedback: 0.2,
      wet: 0.15
    }).toDestination();

    const reverb = new Tone.Reverb({
      decay: 6.0,
      preDelay: 0.05,
      wet: 0.5
    }).toDestination();
    
    // Lowpass filter for a warm, soft piano tone
    const filter = new Tone.Filter(1100, "lowpass").connect(reverb);
    filter.connect(delay);
    
    piano.connect(filter);
    
    // Create media stream destination for recording
    const ctx = Tone.getContext();
    audioStreamDest = ctx.createMediaStreamDestination();
    reverb.connect(audioStreamDest);
    delay.connect(audioStreamDest);

    // Wait for sampler to load
    await Tone.loaded();
  }
};

export const playNote = (
  note: string,
  timeDelay: number = 0,
  duration: string = "2n",
  sweepProgress: number = 0.5,
) => {
  if (piano && piano.loaded) {
    const octave = parseInt(note.slice(-1));
    const noteName = note.slice(0, -1);

    // Velocity arc: sin curve so melody swells in the middle like a real phrase
    const arcBoost = Math.sin(sweepProgress * Math.PI) * 0.18;
    const baseVelocity = octave >= 5 ? 0.24 : (octave <= 3 ? 0.32 : 0.40);
    const velocity = Math.min(0.85, baseVelocity + arcBoost + Math.random() * 0.1);

    // Micro-timing humanization ±15ms — removes the mechanical grid feel
    const humanize = (Math.random() - 0.5) * 0.03;
    const time = Tone.now() + timeDelay + humanize;

    piano.triggerAttackRelease(note, duration, time, velocity);

    // Bass octave doubling: 20% of C4–G4 notes get a soft lower-octave shadow
    if (octave === 4 && ['C', 'D', 'E', 'G'].includes(noteName) && Math.random() < 0.20) {
      piano.triggerAttackRelease(`${noteName}3`, '1n', time + 0.018, velocity * 0.38);
    }

    // Ghost echo: 12% chance of a quiet repeat ~0.6s later for ambient depth
    if (Math.random() < 0.12) {
      piano.triggerAttackRelease(note, duration, time + 0.5 + Math.random() * 0.25, velocity * 0.22);
    }
  }
};

export const getAudioStream = () => {
  return audioStreamDest ? audioStreamDest.stream : null;
};

// ─── Drum Beat ────────────────────────────────────────────────────────────────

let kickSynth: Tone.MembraneSynth | null = null;
let snareSynth: Tone.NoiseSynth | null = null;
let hihatSynth: Tone.MetalSynth | null = null;

// Three separate sequences so kick+hihat can fire at the same time step
let kickSeq: Tone.Sequence | null = null;
let snareSeq: Tone.Sequence | null = null;
let hihatSeq: Tone.Sequence | null = null;

const initDrumSynths = () => {
  if (kickSynth) return;

  kickSynth = new Tone.MembraneSynth({
    pitchDecay: 0.05,
    octaves: 6,
    envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.1 },
  });
  kickSynth.volume.value = -8;
  kickSynth.toDestination();
  if (audioStreamDest) kickSynth.connect(audioStreamDest);

  snareSynth = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.05 },
  });
  snareSynth.volume.value = -16;
  snareSynth.toDestination();
  if (audioStreamDest) snareSynth.connect(audioStreamDest);

  hihatSynth = new Tone.MetalSynth({
    frequency: 400,
    envelope: { attack: 0.001, decay: 0.04, release: 0.01 },
    harmonicity: 5.1,
    modulationIndex: 32,
    resonance: 4000,
    octaves: 1.5,
  });
  hihatSynth.volume.value = -22;
  hihatSynth.toDestination();
  if (audioStreamDest) hihatSynth.connect(audioStreamDest);
};

export const startDrumBeat = () => {
  initDrumSynths();
  if (kickSeq) return; // already running

  // Flat 8-step patterns — no nested arrays so Tone.js won't create subdivisions
  // Kick on beats 1 & 3, snare on 2 & 4, hi-hat on every 8th note
  kickSeq = new Tone.Sequence(
    (time, note) => { if (note) kickSynth?.triggerAttackRelease('C1', '8n', time); },
    ['K', null, null, null, 'K', null, null, null],
    '8n',
  );
  snareSeq = new Tone.Sequence(
    (time, note) => { if (note) snareSynth?.triggerAttackRelease('8n', time); },
    [null, null, 'S', null, null, null, 'S', null],
    '8n',
  );
  hihatSeq = new Tone.Sequence(
    (time, note) => { if (note) hihatSynth?.triggerAttackRelease('C6', '16n', time); },
    ['H', 'H', 'H', 'H', 'H', 'H', 'H', 'H'],
    '8n',
  );

  Tone.Transport.bpm.value = 80;
  Tone.Transport.position = 0;
  kickSeq.start(0);
  snareSeq.start(0);
  hihatSeq.start(0);
  Tone.Transport.start();
};

export const stopDrumBeat = () => {
  [kickSeq, snareSeq, hihatSeq].forEach(seq => {
    if (seq) { seq.stop(); seq.dispose(); }
  });
  kickSeq = null;
  snareSeq = null;
  hihatSeq = null;
  Tone.Transport.stop();
};
