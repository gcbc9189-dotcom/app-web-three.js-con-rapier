import { renderKnock, renderPlate } from './synth.js';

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
    const many = (render) => Array.from({ length: VARIANTS }, () => buffer(render()));
    sounds = {
      wood: many(() => renderKnock('wood', ctx.sampleRate)),
      plastic: many(() => renderKnock('plastic', ctx.sampleRate)),
      metal: many(() => renderPlate(0.12 + Math.random() * 0.36, 0.12 + Math.random() * 0.36, ctx.sampleRate)),
    };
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

  /** bodies: [{ material, radius }] de uno o dos objetos; metal: si golpea la bandeja. */
  function impact({ bodies, metal, speed, pan }) {
    if (muted || ctx?.state !== 'running') return;
    const force = Math.min(1, speed / 9);
    const gain = force ** 1.3;
    if (gain < 0.012) return;
    const cutoff = 900 + 13000 * force; // un golpe suave suena más apagado, no solo más bajo
    for (const { material, radius } of bodies) {
      const rate = (0.62 / radius) * (0.95 + Math.random() * 0.1); // más grande, más grave
      voice(material, { gain: gain * (bodies.length > 1 ? 0.5 : 0.65), rate, cutoff, pan });
    }
    if (metal) {
      // La madera, más blanda, excita menos los agudos del metal que el plástico.
      const wood = bodies[0].material === 'wood';
      voice('metal', { gain: gain * (wood ? 0.6 : 0.5), rate: 0.97 + Math.random() * 0.06, cutoff: cutoff * (wood ? 0.35 : 0.8), pan });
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
