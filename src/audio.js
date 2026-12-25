import { SOUNDS, render } from './synth.js';

const VARIANTS = 4;
const MAX_VOICES = 28;
const KEY = 'bandeja-silencio';
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function createAudio() {
  const Ctx = window.AudioContext ?? window.webkitAudioContext;
  let ctx, master, sounds, voices = 0;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* almacenamiento bloqueado */ }

  function build() {
    // «ambient»: respeta el modo silencio y no corta la música del usuario.
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* no disponible */ }
    ctx = new Ctx({ latencyHint: 'interactive' });
    const limiter = ctx.createDynamicsCompressor(); // veinte golpes a la vez no saturan
    limiter.threshold.value = -14; limiter.ratio.value = 12; limiter.attack.value = 0.002; limiter.release.value = 0.12;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(limiter).connect(ctx.destination);
    const buffer = (data) => {
      const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
      b.getChannelData(0).set(data);
      return b;
    };
    sounds = Object.fromEntries(SOUNDS.map((name) => [
      name, Array.from({ length: VARIANTS }, () => buffer(render(name, ctx.sampleRate))),
    ]));
  }

  /** Safari solo deja sonar tras un toque, y puede suspender el audio al salir de la app. */
  function unlock() {
    if (!Ctx || muted) return;
    if (!ctx) build();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, unlock, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else unlock();
  });

  function voice(kind, { gain, rate, cutoff, pan }) {
    if (voices >= MAX_VOICES) return;
    const source = ctx.createBufferSource();
    source.buffer = pick(sounds[kind]);
    source.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    source.connect(filter).connect(amp).connect(panner).connect(master);
    voices++;
    source.onended = () => { voices--; panner.disconnect(); };
    source.start();
  }

  /** kinds: uno o dos objetos ('ball' | 'chalk'); surface: 'cloth' | 'cushion', si golpea la mesa. */
  function impact({ kinds, surface, speed, pan }) {
    if (muted || ctx?.state !== 'running') return;
    const force = Math.min(1, speed / 9);
    const gain = force ** 1.3;
    if (gain < 0.012) return;
    const cutoff = 1200 + 14000 * force; // un golpe suave suena más apagado, no solo más bajo
    const rate = () => 0.95 + Math.random() * 0.1;
    if (surface) {
      // Manda la superficie blanda; del objeto apenas asoma el toque, amortiguado por la tela.
      const heavy = kinds[0] === 'ball';
      voice(surface, { gain: gain * (heavy ? 1 : 0.3), rate: rate() * (heavy ? 1 : 1.5), cutoff: cutoff * 0.4, pan });
      voice(kinds[0], { gain: gain * (heavy ? 0.07 : 0.22), rate: rate(), cutoff: cutoff * 0.4, pan });
    } else {
      for (const kind of kinds) voice(kind, { gain: gain * 0.55, rate: rate(), cutoff, pan });
    }
  }

  return {
    impact,
    get muted() { return muted; },
    get state() { return ctx?.state ?? 'none'; },
    get output() { return ctx && { ctx, master }; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* no se recordará */ }
      unlock();
      master?.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.015);
      return muted;
    },
  };
}
