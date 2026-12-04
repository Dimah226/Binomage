// Sons synthétisés (aucun fichier audio) : fonctionnent hors-ligne et sans droit d'auteur.
// Les navigateurs exigent un geste de l'utilisateur avant de jouer un son : on réessaie à chaque cue.
const MUTE_KEY = "dj-muted";
export const isMuted = () => localStorage.getItem(MUTE_KEY) === "1";
export const setMuted = (value) => localStorage.setItem(MUTE_KEY, value ? "1" : "0");

function tone(ctx, { f, to, type = "triangle", at = 0, dur = 0.15, vol = 0.07 }) {
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
  osc.onended = () => { gain.disconnect(); osc.disconnect(); };
}

function noise(ctx, { at = 0, dur = 0.4, vol = 0.12, from = 1800, to = 120, kind = "lowpass", tremolo = 0 }) {
  const t0 = ctx.currentTime + at;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = kind;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  if (tremolo) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = tremolo;
    depth.gain.value = vol * 0.8;
    lfo.connect(depth).connect(gain.gain);
    lfo.start(t0);
    lfo.stop(t0 + dur);
  }
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t0);
  src.onended = () => { gain.disconnect(); filter.disconnect(); src.disconnect(); };
}

const cues = {
  flip: (c) => tone(c, { f: 370, dur: 0.1 }),
  tick: (c) => tone(c, { f: 880, type: "square", dur: 0.07, vol: 0.04 }),
  go: (c) => { tone(c, { f: 523, to: 1047, dur: 0.25, type: "sawtooth", vol: 0.05 }); tone(c, { f: 1047, at: 0.2, dur: 0.3, vol: 0.06 }); },
  miss: (c) => { tone(c, { f: 294, dur: 0.15 }); tone(c, { f: 220, at: 0.12, dur: 0.22 }); },
  empty: (c) => tone(c, { f: 330, to: 262, dur: 0.2 }),
  bonus: (c) => { tone(c, { f: 988, dur: 0.1, type: "square", vol: 0.04 }); tone(c, { f: 1319, at: 0.09, dur: 0.28, type: "square", vol: 0.04 }); },
  found: (c) => [523, 659, 784, 1047].forEach((f, i) => tone(c, { f, at: i * 0.08, dur: 0.22, vol: 0.07 })),
  shuffle: (c) => { noise(c, { dur: 0.55, vol: 0.2, from: 2400, to: 90 }); tone(c, { f: 140, to: 40, dur: 0.5, type: "sine", vol: 0.2 }); },
  swap: (c) => noise(c, { dur: 0.3, vol: 0.08, from: 300, to: 2400, kind: "bandpass" }),
  steal: (c) => [740, 587, 440].forEach((f, i) => tone(c, { f, at: i * 0.07, dur: 0.12, type: "sawtooth", vol: 0.04 })),
  shield: (c) => { tone(c, { f: 880, dur: 0.3, type: "sine", vol: 0.06 }); tone(c, { f: 1320, at: 0.08, dur: 0.35, type: "sine", vol: 0.05 }); },
  skip: (c) => tone(c, { f: 1300, to: 260, dur: 0.45, type: "sine", vol: 0.07 }),
  again: (c) => { tone(c, { f: 440, dur: 0.1 }); tone(c, { f: 660, at: 0.1, dur: 0.14 }); },
  exchange: (c) => noise(c, { dur: 0.3, vol: 0.08, from: 2000, to: 300, kind: "bandpass" }),
  roll: (c) => noise(c, { dur: 1.3, vol: 0.14, from: 500, to: 2500, kind: "lowpass", tremolo: 18 }),
  fanfare: (c) => {
    [523, 659, 784].forEach((f) => tone(c, { f, dur: 0.9, type: "sawtooth", vol: 0.035 }));
    [1047, 1319, 1568].forEach((f, i) => tone(c, { f, at: 0.18 + i * 0.1, dur: 0.7, vol: 0.05 }));
  },
};
cues.match = cues.found;
cues.finish = cues.fanfare;
cues.decision = cues.again;
cues.keep = cues.bonus;
cues.shielded = cues.shield;
cues.open = cues.flip;
cues.newround = cues.go;

export async function playCue(audio, name) {
  if (isMuted() || !cues[name]) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  try {
    const context = audio.current ??= new AudioContext();
    if (context.state === "suspended") await context.resume();
    if (context.state !== "running") return;
    cues[name](context);
  } catch {
    // Audio bloqué tant qu'il n'y a pas eu de geste : le jeu reste jouable sans son.
  }
}
