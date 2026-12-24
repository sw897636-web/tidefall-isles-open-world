// Gentle generated sound, started on the first click or keypress: filtered
// noise breathing like surf, a soft chime when a lighthouse catches, and a
// bright tick for star shards. No audio files, so nothing to download.

let context = null;
let surfGain = null;

export function startAmbientAudio() {
  if (context) {
    if (context.state === "suspended") context.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  context = new AudioCtor();
  const seconds = 3;
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;
    data[i] = last * 3.2;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 520;
  surfGain = context.createGain();
  surfGain.gain.value = 0.05;
  source.connect(filter).connect(surfGain).connect(context.destination);
  source.start();
  const swell = context.createOscillator();
  swell.frequency.value = 0.09;
  const swellDepth = context.createGain();
  swellDepth.gain.value = 0.028;
  swell.connect(swellDepth).connect(surfGain.gain);
  swell.start();
}

function chime(frequencies, spacing, volume) {
  if (!context) return;
  frequencies.forEach((frequency, i) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + i * spacing;
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 1.6);
  });
}

export function playLighthouseChime() {
  chime([523.25, 659.25, 783.99, 1046.5], 0.14, 0.12);
}

export function playShardTick() {
  chime([1318.5, 1760], 0.07, 0.07);
}

export function playBoatSplash() {
  chime([196, 147], 0.1, 0.05);
}
