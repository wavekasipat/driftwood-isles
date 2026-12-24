// A small procedural soundscape: soft wind-and-wave wash plus two plucked notes when the player
// interacts. Everything is synthesised, so there are no files to load; any failure (no audio
// device, autoplay rules) leaves the game silent rather than broken.

export function createAudio() {
  let context = null;
  let master = null;
  let waveTimer = 0;

  function ensure() {
    if (context !== null) return true;
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return false;
    try {
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
    } catch {
      context = null;
      return false;
    }
    return true;
  }

  /** One gentle filtered-noise wash, once every few seconds while playing. */
  function wash() {
    if (!ensure()) return;
    const seconds = 2.6;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = context.createGain();
    gain.gain.value = 0.5;
    source.connect(filter).connect(gain).connect(master);
    source.start();
  }

  /** A short pluck (two partials) for interactions and pickups. */
  function pluck(freq) {
    if (!ensure()) return;
    const now = context.currentTime;
    for (const [partial, level] of [[1, 0.5], [2.01, 0.22]]) {
      const osc = context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq * partial;
      const gain = context.createGain();
      gain.gain.setValueAtTime(level, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain).connect(master);
      osc.start(now);
      osc.stop(now + 0.55);
    }
  }

  return {
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume();
    },
    tick(dt, playing) {
      if (!playing) return;
      waveTimer -= dt;
      if (waveTimer <= 0) {
        wash();
        waveTimer = 3.4 + Math.random() * 2.2;
      }
    },
    interact() {
      pluck(392);
    },
    pickup() {
      pluck(523);
    },
    chime() {
      pluck(659);
      window.setTimeout(() => pluck(880), 160);
    },
  };
}
