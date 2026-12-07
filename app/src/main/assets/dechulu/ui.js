// DeChulu — interfaz del panel dentro de WhatsApp Web.
// Usa el núcleo de conversión (convert.js) y de envío (wa.js) a través de window.WAAS.
(() => {
  const WAAS = (window.WAAS = window.WAAS || {});
  const log = (lvl, ev, data) => (WAAS.log ? WAAS.log(lvl, ev, data) : console.debug(ev, data));

  const APP = !!window.DECHULU_APP; // dentro del APK de Android (WhatsApp Web en un WebView)
  const HS = APP ? 1.6 : 1;          // manijas más grandes para el dedo
  const MAX_SEC = 10;   // duración máxima del sticker (como los de WhatsApp)
  const MIN_SEC = 0.3;
  const PREV = 512;     // lado del lienzo de vista previa
  const SR = 48000;

  // ------------------------------------------------------------------ utilidades
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k in el && k !== "style" && typeof v !== "string") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (s) => {
    s = Math.max(0, s || 0);
    const m = Math.floor(s / 60), r = s - m * 60;
    return String(m).padStart(2, "0") + ":" + r.toFixed(1).padStart(4, "0");
  };
  const store = {
    get(k, d) { try { const v = localStorage.getItem("vg-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("vg-" + k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } },
  };
  const isDark = () => {
    try { return document.body.classList.contains("dark") || document.documentElement.classList.contains("dark"); } catch (e) { return false; }
  };

  const ICON = {
    close: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="16" height="16"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="9" y="3.5" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
    note: '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M9 18.5V6.2l10-2.2v12.3" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linejoin="round"/><circle cx="6.5" cy="18.5" r="2.6" fill="currentColor"/><circle cx="16.5" cy="16.3" r="2.6" fill="currentColor"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 17L17 7M9 7h8v8" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="28" height="28"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    hand: '<svg viewBox="0 0 64 64" width="56" height="56"><path d="M26 30V12a4 4 0 0 1 8 0v15l12.6 2.6a5 5 0 0 1 3.9 5.6l-2 13.2A8 8 0 0 1 40.6 55H31a8 8 0 0 1-6.3-3.1L14.5 38.6a4 4 0 0 1 5.8-5.4z" fill="#fff" stroke="#0b0b0c" stroke-width="2.6" stroke-linejoin="round"/></svg>',
  };
  const MARK = `<svg viewBox="0 0 128 128" width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="vgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF5FA2"/><stop offset=".35" stop-color="#B57CFF"/><stop offset=".65" stop-color="#5CC8FF"/><stop offset="1" stop-color="#9CF5B4"/></linearGradient></defs><path d="M30 8h68a22 22 0 0 1 22 22v44L74 120H30A22 22 0 0 1 8 98V30A22 22 0 0 1 30 8z" fill="url(#vgg)"/><path d="M120 74H90a16 16 0 0 0-16 16v30z" fill="#fff" opacity=".92"/><g fill="#fff"><rect x="34" y="50" width="9" height="28" rx="4.5"/><rect x="50" y="38" width="9" height="52" rx="4.5"/><rect x="66" y="46" width="9" height="36" rx="4.5"/><rect x="82" y="56" width="9" height="16" rx="4.5"/></g></svg>`;

  // ------------------------------------------------------------------ audio: efectos y WAV
  const decoded = new WeakMap();
  function decodeFile(file) {
    if (!decoded.has(file)) {
      const p = (async () => {
        const ctx = new OfflineAudioContext(1, SR, SR);
        return await ctx.decodeAudioData(await file.arrayBuffer());
      })();
      p.catch(() => decoded.delete(file));
      decoded.set(file, p);
    }
    return decoded.get(file);
  }

  // Íconos de línea para los efectos (24×24, trazo actual).
  const FX_ICON = {
    normal: '<path d="M4 12h3l2-5 3 10 3-8 2 3h3"/>',
    ardilla: '<path d="M7 15c-2-4 0-9 5-9 3 0 5 2 5 5"/><circle cx="15.5" cy="10.5" r=".9" fill="currentColor"/><path d="M17 11c2 0 3 1 3 3s-2 4-6 4H8c-2 0-3-1-3-3"/>',
    monstruo: '<path d="M5 18V9a7 7 0 0 1 14 0v9l-2.3-2-2.3 2-2.4-2-2.3 2L7.3 16z"/><circle cx="9.5" cy="10" r="1" fill="currentColor"/><circle cx="14.5" cy="10" r="1" fill="currentColor"/>',
    eco: '<path d="M8 12h.01M12 8.5a4 4 0 0 1 0 7M15 5.5a8 8 0 0 1 0 13M18 3a11.5 11.5 0 0 1 0 18"/>',
    estadio: '<path d="M3 10c0-2 4-4 9-4s9 2 9 4v4c0 2-4 4-9 4s-9-2-9-4z"/><path d="M3 10c0 2 4 4 9 4s9-2 9-4"/>',
    robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5"/>',
    alien: '<path d="M12 3c-4.5 0-7.5 3-7.5 7 0 5 4.5 10 7.5 11 3-1 7.5-6 7.5-11 0-4-3-7-7.5-7z"/><path d="M8 11.5l3 1.5M16 11.5l-3 1.5"/>',
    radio: '<rect x="3" y="8" width="18" height="12" rx="2.5"/><circle cx="15.5" cy="14" r="2.5"/><path d="M6.5 12h4M6.5 15.5h4M7 8l9-4"/>',
    telefono: '<path d="M6 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5.5a2 2 0 0 1 2-2z"/>',
    megafono: '<path d="M4 10v4h3l9 5V5L7 10z"/><path d="M19 9.5a3.5 3.5 0 0 1 0 5"/>',
    vibrato: '<path d="M3 12c1.5-3 3-3 4.5 0s3 3 4.5 0 3-3 4.5 0 3 3 4.5 0"/>',
    reversa: '<path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10"/>',
  };
  const EFFECTS = [
    ["normal", "Normal"], ["ardilla", "Ardilla"], ["monstruo", "Monstruo"], ["eco", "Eco"],
    ["estadio", "Estadio"], ["robot", "Robot"], ["alien", "Alien"], ["radio", "Radio"],
    ["telefono", "Teléfono"], ["megafono", "Megáfono"], ["vibrato", "Vibrato"], ["reversa", "Reversa"],
  ];
  const RATE = { ardilla: 1.45, monstruo: 0.72, alien: 1.12 };
  const TAIL = { eco: 0.7, estadio: 1.2, alien: 0.3 };

  const shaperCurve = (k) => {
    const c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  };
  function impulse(ctx, secs, decay) {
    const n = Math.round(secs * ctx.sampleRate), buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return buf;
  }

  // Efectos cuya intensidad (0–100 %) se puede ajustar. Normal y Reversa no tienen intensidad.
  const FX_AMOUNT = (id) => id !== "normal" && id !== "reversa";

  // Devuelve el tramo con el efecto aplicado a la intensidad pedida (0–1), normalizado a -1 dBFS, mono 48 kHz.
  async function renderAudio(file, start, dur, effect, amount = 1) {
    const buf = await decodeFile(file);
    const k = FX_AMOUNT(effect) ? clamp(amount, 0, 1) : 1;
    const rate = 1 + ((RATE[effect] || 1) - 1) * k;
    const outDur = Math.min(MAX_SEC, dur / rate + (k > 0 ? (TAIL[effect] || 0) : 0));
    const ctx = new OfflineAudioContext(1, Math.max(1, Math.round(outDur * SR)), SR);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const out = ctx.destination;
    const chain = (...nodes) => { nodes.reduce((a, b) => (a.connect(b), b)); return nodes[nodes.length - 1]; };
    const filt = (type, f, q, g) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; if (g != null) n.gain.value = g; return n; };
    const shaper = (kk) => { const n = ctx.createWaveShaper(); n.curve = shaperCurve(kk); n.oversample = "2x"; return n; };
    const gain = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    const ring = (hz) => { const g = gain(0); const o = ctx.createOscillator(); o.frequency.value = hz; o.connect(g.gain); o.start(0); return g; };
    const echo = (t, fbv, wetv) => {
      const d = ctx.createDelay(2); d.delayTime.value = t;
      const fb = gain(fbv), wet = gain(wetv);
      d.connect(fb); fb.connect(d); d.connect(wet);
      return { input: d, output: wet };
    };
    // Mezcla: (1 - k) de sonido original + k de sonido con efecto.
    const mix = (effectOut) => { chain(src, gain(1 - k), out); chain(effectOut, gain(k), out); };
    switch (effect) {
      case "eco": {
        src.connect(out);
        const e = echo(0.19, 0.15 + 0.3 * k, 0.6 * k); src.connect(e.input); e.output.connect(out);
        break;
      }
      case "estadio": {
        const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, 1.8, 2.6);
        chain(src, gain(1 - 0.3 * k), out);
        chain(src, conv, gain(0.7 * k), out);
        break;
      }
      case "robot": mix(chain(src, ring(52), shaper(2.4))); break;
      case "alien": {
        const m = gain(1);
        src.connect(m); chain(src, ring(190), gain(0.7), m);
        const e = echo(0.09, 0.25, 0.35); m.connect(e.input);
        const both = gain(1); m.connect(both); e.output.connect(both);
        mix(both);
        break;
      }
      case "radio": mix(chain(src, filt("highpass", 450, 0.8), filt("lowpass", 3400, 0.8), shaper(1.8), gain(0.9))); break;
      case "telefono": mix(chain(src, filt("highpass", 500, 1.2), filt("lowpass", 2300, 1.2), filt("peaking", 1200, 1, 6), shaper(1.3))); break;
      case "megafono": mix(chain(src, filt("highpass", 750, 1), filt("lowpass", 4200, 1), filt("peaking", 2000, 1.2, 8), shaper(4.5))); break;
      case "vibrato": {
        const d = ctx.createDelay(0.05); d.delayTime.value = 0.006;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 6.2;
        const depth = gain(0.0035 * Math.max(0.05, k)); lfo.connect(depth); depth.connect(d.delayTime); lfo.start(0);
        chain(src, d, out);
        break;
      }
      default: src.connect(out);
    }
    src.start(0, start, dur);
    const rendered = await ctx.startRendering();
    const pcm = rendered.getChannelData(0);
    if (effect === "reversa") pcm.reverse();
    let peak = 0;
    for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > peak) peak = a; }
    if (peak > 0.0005) { const g = 0.89 / peak; for (let i = 0; i < pcm.length; i++) pcm[i] *= g; }
    return rendered;
  }

  function wavFile(audioBuffer) {
    const pcm = audioBuffer.getChannelData(0);
    const n = pcm.length, bytes = 44 + n * 2;
    const dv = new DataView(new ArrayBuffer(bytes));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); dv.setUint32(4, bytes - 8, true); str(8, "WAVE"); str(12, "fmt ");
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, audioBuffer.sampleRate, true); dv.setUint32(28, audioBuffer.sampleRate * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, "data"); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, clamp(pcm[i], -1, 1) * 0x7fff, true);
    return new File([dv.buffer], "dechulu.wav", { type: "audio/wav" });
  }

  // ------------------------------------------------------------------ estilo del sticker (texto libre, borde)
  const PALETTE = ["#FFFFFF", "#0B0B0C", "#FFE14D", "#FF5FA2", "#B57CFF", "#5CC8FF", "#9CF5B4", "#FF7A45"];
  const tmpCanvases = new Map();
  function tmpFor(side) {
    if (!tmpCanvases.has(side)) {
      const c = new OffscreenCanvas(side, side);
      tmpCanvases.set(side, { c, x: c.getContext("2d") });
    }
    return tmpCanvases.get(side);
  }
  function wrapLines(ctx, text, maxW) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  const luminance = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  // Congela los valores del estilo en el momento de llamar (para que crear el sticker no cambie a mitad).
  // onBox(box) recibe la caja del texto en píxeles del lienzo, para arrastrar/rotar en la vista previa.
  function buildStyle(S, onBox) {
    const T = {
      text: (S.text || "").replace(/^\s+|\s+$/g, ""), font: S.font, color: S.color, size: S.textSize,
      x: S.textX, y: S.textY, rot: S.textRot,
      outline: !!S.outline, outlineColor: S.outlineColor,
    };
    return {
      pad: T.outline ? 0.065 : 0,
      radius: T.outline ? 0.16 : 0,
      zoom: S.zoom, ox: S.ox, oy: S.oy,
      draw(ctx, side) {
        if (T.text) {
          const meme = T.font === "meme";
          const body = meme ? T.text.toUpperCase() : T.text;
          const size = side * 0.125 * T.size;
          ctx.font = meme
            ? `900 ${size}px Impact, "Anton", "Arial Black", "Helvetica Neue", sans-serif`
            : `800 ${size}px "SF Pro Display", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`;
          const lines = body.split(/\r?\n/).flatMap((par) => (par.trim() ? wrapLines(ctx, par, side * 0.82) : [""])).slice(0, 6);
          const lh = size * 1.04;
          const w = Math.max(size, ...lines.map((l) => ctx.measureText(l).width));
          const hgt = lh * lines.length;
          const cx = T.x * side, cy = T.y * side;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(T.rot);
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.lineWidth = size * (meme ? 0.17 : 0.14);
          ctx.strokeStyle = luminance(T.color) > 0.55 ? "#0B0B0C" : "#FFFFFF";
          ctx.fillStyle = T.color;
          lines.forEach((l, i) => {
            const y = -hgt / 2 + lh * (i + 0.5);
            ctx.strokeText(l, 0, y);
            ctx.fillText(l, 0, y);
          });
          ctx.restore();
          if (onBox) onBox({ cx, cy, w: w + size * 0.3, h: hgt + size * 0.2, rot: T.rot, side });
        } else if (onBox) onBox(null);
        if (T.outline) {
          const { c, x } = tmpFor(side);
          x.globalCompositeOperation = "source-over";
          x.clearRect(0, 0, side, side);
          x.drawImage(ctx.canvas, 0, 0);
          x.globalCompositeOperation = "source-in";
          x.fillStyle = T.outlineColor;
          x.fillRect(0, 0, side, side);
          x.globalCompositeOperation = "source-over";
          const r = Math.max(2, side * 0.028);
          ctx.save();
          ctx.globalCompositeOperation = "destination-over";
          for (const rr of [r, r * 0.55]) {
            for (let i = 0; i < 20; i++) {
              const a = (i / 20) * Math.PI * 2;
              ctx.drawImage(c, Math.cos(a) * rr, Math.sin(a) * rr);
            }
          }
          ctx.restore();
        }
      },
    };
  }

  // ------------------------------------------------------------------ estilos del panel
  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .wrap {
    --paper: #F7F6F2; --ink: #0B0B0C; --mute: rgba(11,11,12,.5); --line: rgba(11,11,12,.09); --soft: rgba(11,11,12,.045);
    --card: #FFFFFF; --chip: #FFFFFF; --irid: linear-gradient(110deg,#FF5FA2 0%,#B57CFF 30%,#5CC8FF 58%,#9CF5B4 82%,#FFE45C 100%);
    --sans: "SF Pro Display","SF Pro Text",-apple-system,BlinkMacSystemFont,"Inter","Segoe UI",Roboto,sans-serif;
    --mono: "SF Mono",ui-monospace,Menlo,Consolas,monospace;
    --ease: cubic-bezier(.2,.9,.1,1);
    position: fixed; inset: 0; z-index: 2147483000; pointer-events: none;
    font-family: var(--sans); color: var(--ink); -webkit-font-smoothing: antialiased;
  }
  .wrap.dark { --paper: #0E0E10; --ink: #F3F2EE; --mute: rgba(243,242,238,.52); --line: rgba(243,242,238,.1); --soft: rgba(243,242,238,.06); --card: #17171A; --chip: #1F1F23; }
  .panel {
    outline: none; pointer-events: auto; position: absolute; top: 12px; right: 12px; bottom: 12px; width: 420px; max-width: calc(100vw - 24px);
    background: var(--paper); border-radius: 30px; display: flex; flex-direction: column; overflow: hidden;
    box-shadow: 0 0 0 1px var(--line), 0 30px 80px -20px rgba(0,0,0,.35), 0 8px 24px -12px rgba(0,0,0,.25);
    transform: translateX(calc(100% + 40px)); opacity: 0; transition: transform .7s var(--ease), opacity .45s var(--ease);
  }
  .wrap.open .panel { transform: none; opacity: 1; }
  .wrap:not(.open) .panel { pointer-events: none; visibility: hidden; transition: transform .7s var(--ease), opacity .45s var(--ease), visibility 0s linear .7s; }
  .head { display: flex; align-items: center; gap: 10px; padding: 18px 18px 10px 20px; }
  .mark { width: 30px; height: 30px; flex: none; transition: transform .6s var(--ease); }
  .head:hover .mark { transform: rotate(-8deg) scale(1.06); }
  .word { font-size: 17px; font-weight: 700; letter-spacing: -.035em; }
  .word b { font-weight: 800; background: var(--irid); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .head .sp { flex: 1; }
  .ver { font: 500 10.5px/1 var(--mono); color: var(--mute); letter-spacing: .02em; }
  .ib { width: 36px; height: 36px; border-radius: 50%; border: 0; background: var(--soft); color: var(--ink); display: grid; place-items: center; cursor: pointer; transition: transform .4s var(--ease), background .3s; }
  .ib:hover { transform: rotate(90deg); background: var(--line); }
  .scroll { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 4px 18px 18px; scrollbar-width: none; }
  .scroll::-webkit-scrollbar { display: none; }

  /* Escenario */
  .stage { position: relative; aspect-ratio: 1; border-radius: 24px; overflow: hidden; background-color: var(--soft); touch-action: none;
    background-image: linear-gradient(45deg, var(--soft) 25%, transparent 25%, transparent 75%, var(--soft) 75%), linear-gradient(45deg, var(--soft) 25%, transparent 25%, transparent 75%, var(--soft) 75%);
    background-size: 22px 22px; background-position: 0 0, 11px 11px; }
  .stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .stage canvas.ov { z-index: 2; }
  .stage::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; box-shadow: inset 0 0 0 1px var(--line); z-index: 3; }
  .stage.drag::before { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 2px; background: var(--irid); z-index: 4;
    -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude; animation: hue 2.4s linear infinite; }
  @keyframes hue { to { filter: hue-rotate(360deg); } }
  .empty { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: space-between; padding: 26px; cursor: pointer; z-index: 5; background: var(--paper); }
  .empty .big { font-size: 46px; line-height: .95; font-weight: 700; letter-spacing: -.055em; }
  .empty .big i { font-style: normal; color: var(--mute); }
  .empty .row { display: flex; align-items: center; justify-content: space-between; }
  .cap { font: 500 10.5px/1.25 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--mute); }
  .pill { border: 0; cursor: pointer; font: 600 13.5px/1 var(--sans); letter-spacing: -.01em; padding: 12px 18px; border-radius: 999px; background: var(--ink); color: var(--paper); transition: transform .4s var(--ease); }
  .pill:hover { transform: translateY(-1px) scale(1.02); }
  .hud { display: flex; align-items: center; gap: 12px; padding: 12px 2px 2px; }
  .tc { font: 500 11px/1 var(--mono); color: var(--mute); flex: 1; }
  .playb { height: 40px; padding: 0 16px 0 12px; border-radius: 999px; border: 0; cursor: pointer; display: flex; align-items: center; gap: 6px; background: var(--ink); color: var(--paper); font: 600 13px/1 var(--sans); letter-spacing: -.01em; transition: transform .4s var(--ease); }
  .playb:hover { transform: scale(1.04); }
  .playb svg { width: 16px; height: 16px; }
  .swap { border: 0; background: transparent; cursor: pointer; font: 600 13px/1 var(--sans); color: var(--mute); padding: 10px 4px; letter-spacing: -.01em; transition: color .3s; }
  .swap:hover { color: var(--ink); }

  /* Secciones y tarjetas */
  .sec { padding: 22px 0 6px; }
  .sec[hidden] { display: none; }
  .st { display: flex; align-items: baseline; gap: 10px; margin: 0 2px 12px; }
  .st .n { font: 500 10.5px/1 var(--mono); color: var(--mute); letter-spacing: .06em; }
  .st h3 { font-size: 21px; font-weight: 700; letter-spacing: -.04em; }
  .card { background: var(--card); border-radius: 20px; padding: 16px; box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgba(0,0,0,.03); }
  .card + .card { margin-top: 10px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .lbl { display: flex; align-items: center; justify-content: space-between; margin: 16px 0 9px; }
  .lbl:first-child { margin-top: 0; }
  .lbl > span { font: 500 10.5px/1 var(--mono); letter-spacing: .07em; text-transform: uppercase; color: var(--mute); }
  .lbl > b { font: 600 11px/1 var(--mono); color: var(--ink); }
  .note { font-size: 12.5px; color: var(--mute); line-height: 1.45; letter-spacing: -.005em; }
  .hintline { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 12px; color: var(--mute); letter-spacing: -.005em; }
  .hintline svg { width: 16px; height: 16px; flex: none; }

  .seg { display: flex; padding: 3px; gap: 2px; border-radius: 14px; background: var(--soft); }
  .seg button { flex: 1; border: 0; background: transparent; color: var(--mute); font: 600 12.5px/1 var(--sans); padding: 10px 6px; border-radius: 11px; cursor: pointer; transition: background .3s, color .3s; letter-spacing: -.01em; }
  .seg button.on { background: var(--chip); color: var(--ink); box-shadow: 0 1px 2px rgba(0,0,0,.08), 0 0 0 1px var(--line); }
  .seg button:disabled { opacity: .35; cursor: default; }
  .mini { display: flex; align-items: center; gap: 4px; border: 0; cursor: pointer; background: var(--ink); color: var(--paper); font: 600 12px/1 var(--sans); padding: 7px 12px 7px 9px; border-radius: 999px; letter-spacing: -.01em; transition: transform .4s var(--ease); }
  .mini:hover { transform: scale(1.04); }
  .mini svg { width: 14px; height: 14px; }
  .ghostb { border: 1px solid var(--line); background: transparent; color: var(--ink); font: 600 12px/1 var(--sans); padding: 8px 12px; border-radius: 999px; cursor: pointer; transition: background .3s; }
  .ghostb:hover { background: var(--soft); }

  /* Barra deslizante */
  input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 26px; background: transparent; cursor: pointer; }
  input[type=range]::-webkit-slider-runnable-track { height: 4px; border-radius: 4px; background: linear-gradient(90deg, var(--ink) var(--p, 50%), var(--line) var(--p, 50%)); }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; margin-top: -8px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.12), 0 2px 6px rgba(0,0,0,.25); }
  input[type=range]:disabled { opacity: .35; cursor: default; }
  .slide { display: flex; align-items: center; gap: 12px; }
  .slide input[type=range] { flex: 1; }
  .num { display: flex; align-items: center; border-radius: 10px; background: var(--soft); padding: 0 8px 0 2px; flex: none; }
  .num input { width: 42px; border: 0; background: transparent; color: var(--ink); font: 600 13px/1 var(--mono); text-align: right; padding: 8px 2px; outline: none; -moz-appearance: textfield; }
  .num input::-webkit-outer-spin-button, .num input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  .num span { font: 600 12px/1 var(--mono); color: var(--mute); }
  .num:focus-within { box-shadow: 0 0 0 1.5px var(--ink); }

  /* Línea de tiempo */
  .tl { position: relative; height: 58px; border-radius: 14px; overflow: hidden; background: var(--soft); touch-action: none; cursor: pointer; }
  .tl .in { position: absolute; top: 0; bottom: 0; left: 14px; right: 14px; }
  .tl canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .tl .dim { position: absolute; top: 0; bottom: 0; background: var(--card); opacity: .72; pointer-events: none; }
  .tl .sel { position: absolute; top: 0; bottom: 0; border-top: 2px solid var(--ink); border-bottom: 2px solid var(--ink); cursor: grab; }
  .tl .hd { position: absolute; top: 0; bottom: 0; width: 14px; background: var(--ink); cursor: ew-resize; display: grid; place-items: center; z-index: 2; }
  .tl .hd::after { content: ""; width: 2px; height: 18px; border-radius: 2px; background: var(--paper); opacity: .8; pointer-events: none; }
  .tl .hd.l { border-radius: 12px 3px 3px 12px; }
  .tl .hd.r { border-radius: 3px 12px 12px 3px; }
  .tl .ph { position: absolute; top: 6px; bottom: 6px; width: 2px; border-radius: 2px; background: #FF5FA2; pointer-events: none; display: none; z-index: 1; }
  .tlx { display: flex; justify-content: space-between; margin-top: 8px; font: 500 10.5px/1 var(--mono); color: var(--mute); }
  .tlx b { color: var(--ink); font-weight: 600; }
  .ovw { margin-top: 14px; }
  .ovh { display: flex; justify-content: space-between; margin-bottom: 7px; }
  .ov { position: relative; height: 30px; border-radius: 9px; overflow: hidden; background: var(--soft); cursor: pointer; touch-action: none; }
  .ov canvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: .55; }
  .ov .win { position: absolute; top: 0; bottom: 0; border-radius: 7px; background: var(--irid); opacity: .85; box-shadow: inset 0 0 0 2px var(--ink); pointer-events: none; }

  /* Audio: elegir archivo y grabar */
  .pick { display: flex; align-items: center; gap: 12px; padding: 12px; border-radius: 16px; background: var(--soft); cursor: pointer; outline: none; transition: transform .45s var(--ease), box-shadow .45s var(--ease); }
  .pick:hover, .pick.drag { transform: translateY(-1px); box-shadow: 0 0 0 1.5px var(--ink); }
  .pick .ic { width: 44px; height: 44px; flex: none; border-radius: 13px; background: var(--irid); color: #0B0B0C; display: grid; place-items: center; }
  .pick .tx { flex: 1; min-width: 0; }
  .pick .t1 { font: 650 14.5px/1.2 var(--sans); letter-spacing: -.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pick .t2 { font: 500 10.5px/1.2 var(--mono); color: var(--mute); margin-top: 4px; letter-spacing: .02em; }
  .pick .pbtn { flex: none; font: 600 12.5px/1 var(--sans); padding: 10px 14px; border-radius: 999px; background: var(--ink); color: var(--paper); }
  .rec { display: flex; align-items: center; gap: 16px; }
  .recb { position: relative; width: 60px; height: 60px; border-radius: 50%; border: 0; cursor: pointer; background: var(--ink); color: var(--paper); display: grid; place-items: center; flex: none; transition: transform .4s var(--ease); }
  .recb:hover { transform: scale(1.05); }
  .recb.on { background: #FF3B5C; color: #fff; }
  .recb.on::before { content: ""; position: absolute; inset: calc(-6px - var(--lv, 0) * 14px); border-radius: 50%; background: var(--irid); opacity: .45; z-index: -1; transition: inset .08s linear; }
  .rect { font: 600 26px/1 var(--mono); letter-spacing: -.04em; }

  /* Efectos */
  .fx { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .fx button { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 11px 2px 9px; border: 0; border-radius: 14px; background: var(--soft); color: var(--ink); cursor: pointer; font: 600 11px/1 var(--sans); letter-spacing: -.01em; transition: transform .35s var(--ease), background .3s, color .3s; }
  .fx button svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  .fx button:hover { transform: translateY(-2px); }
  .fx button.on { background: var(--ink); color: var(--paper); }
  .fx button.on svg { animation: wob .5s var(--ease); }
  @keyframes wob { 40% { transform: scale(1.18) rotate(-6deg); } }

  /* Texto */
  .tbox { display: flex; align-items: center; gap: 12px; padding: 4px 4px 4px 14px; border-radius: 16px; background: var(--soft); box-shadow: 0 0 0 1.5px transparent; transition: box-shadow .35s var(--ease), background .35s; }
  .tbox:focus-within { box-shadow: 0 0 0 1.5px var(--ink); background: var(--card); }
  .tbox.pulse { animation: pulse 1.6s var(--ease) 2; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 4px rgba(181,124,255,.35); } }
  .tbox .aa { font: 800 17px/1 var(--sans); letter-spacing: -.04em; flex: none; background: var(--irid); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .tin { flex: 1; min-width: 0; border: 0; background: transparent; color: var(--ink); font: 700 18px/1.25 var(--sans); letter-spacing: -.03em; padding: 12px 0; outline: none; resize: none; overflow: hidden; display: block; max-height: 140px; }
  .tin::placeholder { color: var(--mute); font-weight: 600; }
  .tclr { width: 34px; height: 34px; border-radius: 12px; border: 0; background: var(--card); color: var(--mute); cursor: pointer; display: grid; place-items: center; flex: none; }
  .tclr:hover { color: var(--ink); }

  /* Colores */
  .sw { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .dot { position: relative; width: 26px; height: 26px; border-radius: 50%; border: 0; cursor: pointer; box-shadow: inset 0 0 0 1px rgba(0,0,0,.14); transition: transform .35s var(--ease); flex: none; }
  .dot:hover { transform: scale(1.1); }
  .dot.on { transform: scale(1.1); box-shadow: inset 0 0 0 1px rgba(0,0,0,.14), 0 0 0 2px var(--card), 0 0 0 3.5px var(--ink); }
  .dot.custom { background: conic-gradient(#FF5FA2, #FFE45C, #9CF5B4, #5CC8FF, #B57CFF, #FF5FA2); overflow: hidden; }
  .dot.custom input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; border: 0; padding: 0; }
  .dot.custom::after { content: "+"; position: absolute; inset: 0; display: grid; place-items: center; font: 700 16px/1 var(--sans); color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.35); pointer-events: none; }
  .dot.custom.on::after { content: ""; }
  .hex { font: 600 11px/1 var(--mono); color: var(--mute); margin-left: 4px; letter-spacing: .02em; }

  /* Interruptor */
  .tg { display: flex; align-items: center; justify-content: space-between; cursor: pointer; }
  .tg .t { font-size: 14.5px; font-weight: 650; letter-spacing: -.02em; }
  .sw2 { width: 44px; height: 26px; border-radius: 999px; background: var(--line); position: relative; transition: background .35s; flex: none; }
  .sw2::after { content: ""; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.25); transition: transform .45s var(--ease); }
  .tg.on .sw2 { background: var(--ink); }
  .tg.on .sw2::after { transform: translateX(18px); }
  .fold { overflow: hidden; transition: opacity .35s; }
  .fold > .lbl:first-child { margin-top: 18px; }
  .fold.off { opacity: .35; pointer-events: none; }

  /* Pie */
  .foot { padding: 12px 18px 16px; border-top: 1px solid var(--line); background: var(--paper); }
  .dest { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
  .dest .cap { flex: none; }
  .dest .seg { flex: 1; }
  .dest .seg button { padding: 8px 4px; font-size: 12px; }
  .go { position: relative; width: 100%; height: 58px; border: 0; border-radius: 19px; cursor: pointer; overflow: hidden; background: var(--ink); color: var(--paper);
    font: 700 16px/1 var(--sans); letter-spacing: -.025em; display: flex; align-items: center; justify-content: center; gap: 10px; transition: transform .45s var(--ease); }
  .go:hover:not(:disabled) { transform: translateY(-2px); }
  .go::before { content: ""; position: absolute; inset: 0; background: var(--irid); opacity: 0; transition: opacity .5s; }
  .go:hover:not(:disabled)::before { opacity: .22; }
  .go .fill { position: absolute; left: 0; bottom: 0; height: 4px; width: 0; background: var(--irid); transition: width .35s var(--ease); }
  .go .lab { position: relative; display: flex; align-items: center; gap: 10px; }
  .go.busy .lab { animation: blink 1.6s ease-in-out infinite; }
  @keyframes blink { 50% { opacity: .55; } }
  .go:disabled { cursor: default; }
  .go.off { background: var(--soft); color: var(--mute); }
  .status { display: flex; align-items: center; justify-content: center; gap: 7px; font: 500 10.5px/1.3 var(--mono); color: var(--mute); margin-top: 10px; letter-spacing: .02em; min-height: 14px; text-align: center; }
  .status .led { width: 7px; height: 7px; border-radius: 50%; background: var(--line); flex: none; }
  .status.ok .led { background: #2BD67B; }
  .status.work .led { background: #B57CFF; animation: blink 1s ease-in-out infinite; }
  .status.err { color: #FF3B5C; font: 600 12.5px/1.35 var(--sans); letter-spacing: -.01em; }
  .status.err .led { background: #FF3B5C; }

  .done { position: absolute; inset: 0; z-index: 6; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: rgba(247,246,242,.86); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); animation: fin .6s var(--ease); }
  .wrap.dark .done { background: rgba(14,14,16,.86); }
  .done .ok { width: 64px; height: 64px; border-radius: 50%; display: grid; place-items: center; background: var(--irid); color: #0B0B0C; }
  .done .t { font-size: 26px; font-weight: 700; letter-spacing: -.045em; }
  @keyframes fin { from { opacity: 0; transform: scale(.96); } }

  .coach { position: absolute; z-index: 7; pointer-events: none; display: flex; flex-direction: column; align-items: center; gap: 6px; animation: coach 2.6s var(--ease) infinite; }
  .coach .bub { font: 600 12.5px/1 var(--sans); background: var(--ink); color: var(--paper); padding: 9px 13px; border-radius: 999px; letter-spacing: -.01em; white-space: nowrap; }
  @keyframes coach { 0% { transform: translate(-40px, -70px); opacity: 0; } 18% { opacity: 1; } 55% { transform: translate(0, 0); } 65% { transform: translate(0, 0) scale(.9); } 75%, 100% { transform: translate(0, 0) scale(1); opacity: 1; } }
  input[type=file] { display: none; }
  .wrap.app .panel { border-radius: 0; max-width: none; right: auto; bottom: auto; box-shadow: none; transform: translateY(24px); touch-action: pan-y; }
  .wrap.app.open .panel { transform: none; }
  .launch { position: absolute; display: none; align-items: center; gap: 10px; height: 56px; padding: 0 20px 0 8px; border: 0; border-radius: 999px; cursor: pointer; pointer-events: auto;
    background: #0B0B0C; color: #F7F6F2; font: 700 15px/1 var(--sans); letter-spacing: -.02em; box-shadow: 0 10px 30px -8px rgba(0,0,0,.45); }
  .launch .m { width: 40px; height: 40px; }
  .wrap.app.ready:not(.open) .launch { display: flex; }
  .login { position: absolute; display: none; flex-direction: column; pointer-events: auto; background: var(--paper); overflow-y: auto; padding: 28px 24px 24px; }
  .wrap.app:not(.ready):not(.showwa) .login { display: flex; }
  .login .brand { display: flex; align-items: center; gap: 10px; }
  .login .brand .m { width: 34px; height: 34px; }
  .login h1 { margin: 34px 0 10px; font-size: 40px; line-height: .98; font-weight: 750; letter-spacing: -.055em; }
  .login h1 i { font-style: normal; background: var(--irid); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .login .sub { font-size: 14px; line-height: 1.45; color: var(--mute); letter-spacing: -.01em; }
  .login .field { margin-top: 26px; display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 16px; border-radius: 18px; background: var(--card); box-shadow: 0 0 0 1px var(--line); transition: box-shadow .3s; }
  .login .field:focus-within { box-shadow: 0 0 0 2px var(--ink); }
  .login .field input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; color: var(--ink); font: 700 22px/1 var(--sans); letter-spacing: -.02em; padding: 12px 0; }
  .login .ask { margin-top: 12px; height: 56px; border: 0; border-radius: 18px; cursor: pointer; background: var(--ink); color: var(--paper); font: 700 16px/1 var(--sans); letter-spacing: -.02em; }
  .login .ask:disabled { opacity: .55; }
  .login .code { display: none; margin-top: 26px; }
  .login.has .code { display: block; }
  .login .boxes { display: flex; justify-content: space-between; gap: 5px; margin: 10px 0 14px; }
  .login .boxes span { flex: 1; display: grid; place-items: center; height: 58px; border-radius: 13px; background: var(--card); box-shadow: 0 0 0 1px var(--line); font: 700 26px/1 var(--mono); letter-spacing: 0; }
  .login .boxes span.dash { flex: 0 0 10px; background: none; box-shadow: none; color: var(--mute); }
  .login .acts { display: flex; gap: 8px; }
  .login .acts button { flex: 1; height: 48px; border: 0; border-radius: 15px; cursor: pointer; font: 700 14.5px/1 var(--sans); letter-spacing: -.02em; }
  .login .acts .wa { background: var(--irid); color: #0B0B0C; }
  .login .acts .cp { background: var(--soft); color: var(--ink); }
  .login ol { margin: 18px 0 0 18px; font-size: 13.5px; line-height: 1.5; color: var(--ink); letter-spacing: -.01em; }
  .login ol b { font-weight: 700; }
  .login .msg { margin-top: 12px; min-height: 18px; font: 600 13px/1.4 var(--sans); color: var(--mute); }
  .login .msg.err { color: #FF3B5C; }
  .login .sp { flex: 1; min-height: 20px; }
  .login .alt { align-self: center; border: 0; background: none; cursor: pointer; color: var(--mute); font: 600 13px/1 var(--sans); text-decoration: underline; padding: 8px; }
  .backlogin { position: absolute; display: none; pointer-events: auto; height: 46px; padding: 0 18px; border: 0; border-radius: 999px; cursor: pointer; background: #0B0B0C; color: #F7F6F2; font: 700 14px/1 var(--sans); box-shadow: 0 10px 30px -8px rgba(0,0,0,.45); }
  .wrap.app.showwa:not(.ready) .backlogin { display: block; }
  `;

  // ------------------------------------------------------------------ línea de tiempo
  // Con medios largos (más de ZOOM s) la barra principal muestra una ventana ampliada alrededor del
  // tramo, y debajo aparece la barra completa para mover el tramo a cualquier parte.
  const ZOOM = 24;
  function makeTimeline({ onChange, onScrub }) {
    const cv = h("canvas");
    const dimL = h("div", { class: "dim" }), dimR = h("div", { class: "dim" });
    const sel = h("div", { class: "sel" });
    const hl = h("div", { class: "hd l" }), hr = h("div", { class: "hd r" });
    const ph = h("div", { class: "ph" });
    const inner = h("div", { class: "in" }, cv, dimL, dimR, sel, ph, hl, hr);
    const el = h("div", { class: "tl" }, inner);
    const ocv = h("canvas");
    const win = h("div", { class: "win" });
    const ov = h("div", { class: "ov" }, ocv, win);
    const ovLen = h("span", { class: "cap" });
    const ovWrap = h("div", { class: "ovw" }, h("div", { class: "ovh" }, h("span", { class: "cap" }, "Todo el audio · arrastra para moverte"), ovLen), ov);
    const a = h("span"), mid = h("span"), b = h("span");
    const info = h("div", null, h("div", { class: "tlx" }, a, mid, b), ovWrap);
    const st = { dur: 0, start: 0, end: 0, peaks: null, peakMax: 1, thumbs: null, v0: 0, v1: 0 };
    const zoomed = () => st.dur > ZOOM;

    function fitView(force) {
      if (!zoomed()) { st.v0 = 0; st.v1 = st.dur; return; }
      const span = st.v1 - st.v0;
      if (!force && span === ZOOM && st.start >= st.v0 && st.end <= st.v1) return;
      const c = (st.start + st.end) / 2;
      st.v0 = clamp(c - ZOOM / 2, 0, st.dur - ZOOM);
      st.v1 = st.v0 + ZOOM;
    }
    const pct = (t) => ((t - st.v0) / (st.v1 - st.v0 || 1)) * 100;

    function layout() {
      if (!st.dur) return;
      const L = clamp(pct(st.start), 0, 100), R = clamp(pct(st.end), 0, 100);
      dimL.style.cssText = `left:-14px;width:calc(${L}% + 14px)`;
      dimR.style.cssText = `left:${R}%;right:-14px`;
      sel.style.cssText = `left:${L}%;width:${R - L}%`;
      hl.style.left = `calc(${L}% - 14px)`;
      hr.style.left = `${R}%`;
      a.textContent = fmt(st.start);
      b.textContent = fmt(st.end);
      mid.innerHTML = `<b>${(st.end - st.start).toFixed(1)} s</b>`;
      ovWrap.style.display = zoomed() ? "" : "none";
      if (zoomed()) {
        win.style.left = (st.start / st.dur) * 100 + "%";
        win.style.width = `max(8px, ${((st.end - st.start) / st.dur) * 100}%)`;
        ovLen.textContent = fmt(st.dur);
      }
    }
    function drawInto(canvas, box, H, t0, t1, slim) {
      const W = Math.max(1, Math.round(box.width || 330)), d = window.devicePixelRatio || 1;
      canvas.width = W * d; canvas.height = H * d;
      const x = canvas.getContext("2d");
      x.scale(d, d);
      x.clearRect(0, 0, W, H);
      const span = t1 - t0 || 1;
      const hasThumbs = !!(st.thumbs && st.thumbs.length);
      if (hasThumbs) {
        const tw = Math.max(24, H * 1.3), n = Math.ceil(W / tw);
        for (let i = 0; i < n; i++) {
          const t = t0 + ((i + 0.5) / n) * span;
          const bmp = st.thumbs[clamp(Math.floor((t / st.dur) * st.thumbs.length), 0, st.thumbs.length - 1)];
          const sw = W / n, s = Math.max(sw / bmp.width, H / bmp.height), w = bmp.width * s, hh = bmp.height * s;
          x.save(); x.beginPath(); x.rect(i * sw, 0, sw + 0.5, H); x.clip();
          x.drawImage(bmp, i * sw + (sw - w) / 2, (H - hh) / 2, w, hh);
          x.restore();
        }
      }
      if (st.peaks && st.peaks.length) {
        const step = slim ? 3 : 4, bars = Math.floor(W / step);
        const ink = getComputedStyle(el).getPropertyValue("color") || "#000";
        if (hasThumbs) { const g = x.createLinearGradient(0, H * 0.4, 0, H); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.55)"); x.fillStyle = g; x.fillRect(0, 0, W, H); }
        x.fillStyle = hasThumbs ? "rgba(255,255,255,.92)" : ink;
        const P = st.peaks.length, max = st.peakMax || 1;
        for (let i = 0; i < bars; i++) {
          const ta = t0 + (i / bars) * span, tb = t0 + ((i + 1) / bars) * span;
          const j0 = clamp(Math.floor((ta / st.dur) * P), 0, P - 1), j1 = clamp(Math.ceil((tb / st.dur) * P), j0 + 1, P);
          let pk = 0; for (let j = j0; j < j1; j++) pk = Math.max(pk, st.peaks[j] || 0);
          const v = Math.pow(pk / max, 0.7);
          const bh = Math.max(2, v * (hasThumbs ? H * 0.42 : H * 0.62));
          const y = hasThumbs ? H - 5 - bh : (H - bh) / 2;
          x.beginPath(); x.roundRect(i * step + 0.5, y, slim ? 1.5 : 2, bh, 1); x.fill();
        }
      }
    }
    function draw() {
      if (!st.dur) return;
      drawInto(cv, inner.getBoundingClientRect(), 58, st.v0, st.v1, false);
      if (zoomed()) drawInto(ocv, ov.getBoundingClientRect(), 30, 0, st.dur, true);
    }

    // Barra principal: asas, mover el tramo o saltar a un punto.
    let drag = null;
    const tAt = (clientX) => { const r = inner.getBoundingClientRect(); return st.v0 + clamp((clientX - r.left) / r.width, 0, 1) * (st.v1 - st.v0); };
    el.addEventListener("pointerdown", (e) => {
      if (!st.dur) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const t = tAt(e.clientX);
      if (e.target === hl) drag = { m: "l" };
      else if (e.target === hr) drag = { m: "r" };
      else if (e.target === sel) drag = { m: "mv", t0: t, s0: st.start, e0: st.end };
      else { drag = { m: "scrub" }; onScrub && onScrub(t); }
    });
    el.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const t = tAt(e.clientX);
      const span = Math.min(MAX_SEC, st.dur), min = Math.min(MIN_SEC, st.dur);
      if (drag.m === "l") st.start = clamp(t, Math.max(0, st.end - span), st.end - min);
      else if (drag.m === "r") st.end = clamp(t, st.start + min, Math.min(st.dur, st.start + span));
      else if (drag.m === "mv") {
        const w = drag.e0 - drag.s0;
        const s0 = clamp(drag.s0 + (t - drag.t0), 0, st.dur - w);
        st.start = s0; st.end = s0 + w;
      } else { onScrub && onScrub(t); return; }
      layout();
      onScrub && onScrub(drag.m === "r" ? st.end : st.start);
    });
    const up = () => {
      if (drag && drag.m !== "scrub") { fitView(false); layout(); draw(); onChange && onChange(st.start, st.end); }
      drag = null;
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    // Barra completa: el tramo se centra donde tocas y lo puedes arrastrar.
    let odrag = false;
    const moveTo = (clientX) => {
      const r = ov.getBoundingClientRect();
      const c = clamp((clientX - r.left) / r.width, 0, 1) * st.dur;
      const w = st.end - st.start;
      st.start = clamp(c - w / 2, 0, st.dur - w); st.end = st.start + w;
      fitView(true); layout(); draw();
      onScrub && onScrub(st.start);
    };
    ov.addEventListener("pointerdown", (e) => { if (!st.dur) return; e.preventDefault(); ov.setPointerCapture(e.pointerId); odrag = true; moveTo(e.clientX); });
    ov.addEventListener("pointermove", (e) => { if (odrag) moveTo(e.clientX); });
    const oup = () => { if (odrag) { odrag = false; onChange && onChange(st.start, st.end); } };
    ov.addEventListener("pointerup", oup);
    ov.addEventListener("pointercancel", oup);

    new ResizeObserver(() => draw()).observe(el);
    new ResizeObserver(() => draw()).observe(ov);

    return {
      el, info,
      set(o) { Object.assign(st, o); fitView(o.dur != null || o.start != null); layout(); draw(); },
      get: () => ({ start: st.start, end: st.end }),
      playhead(t) {
        if (t == null || !st.dur) { ph.style.display = "none"; return; }
        if (zoomed() && (t < st.v0 || t > st.v1)) { ph.style.display = "none"; return; }
        ph.style.display = "block";
        ph.style.left = `calc(${pct(clamp(t, 0, st.dur))}% - 1px)`;
      },
    };
  }

  // ------------------------------------------------------------------ montaje
  const DEFAULTS = () => ({
    effect: "normal", fxAmount: 100,
    text: "", font: "meme", color: "#FFFFFF", textSize: 1, textX: 0.5, textY: 0.82, textRot: 0,
    outline: true, outlineColor: "#FFFFFF",
    fit: "recortar", zoom: 1, ox: 0, oy: 0,
  });

  function mount() {
    if (document.getElementById("dechulu-root")) return;
    const host = h("div", { id: "dechulu-root" });
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    try { const sh = new CSSStyleSheet(); sh.replaceSync(CSS); root.adoptedStyleSheets = [sh]; }
    catch (e) { root.append(h("style", { textContent: CSS })); }
    root.addEventListener("click", (e) => {
      const b = e.composedPath().find((n) => n.tagName === "BUTTON");
      if (b) { b.blur(); try { panel.focus({ preventScroll: true }); } catch (err) { /* */ } }
    }, true);
    // Que los atajos y el arrastre de WhatsApp no reaccionen a lo que pasa dentro del panel.
    for (const ev of ["keydown", "keyup", "keypress", "paste", "drop", "dragover", "dragenter", "wheel"]) {
      host.addEventListener(ev, (e) => e.stopPropagation());
    }

    // ---------------------------------------------------------------- estado
    const S = Object.assign({
      kind: null, file: null, dur: 0, offset: 0,
      bmp: null, gif: null, video: null, vUrl: null, thumbs: null, vPeaks: null, vHasAudio: false,
      vStart: 0, vEnd: 0,
      aSrc: "none", slots: { file: null, rec: null },
      dest: store.get("dest3", "propio"),
      result: null, building: false, buildFrac: 0, sending: false, sendWhenReady: false, buildErr: null,
      playing: false, playT0: null,
    }, DEFAULTS());

    // ---------------------------------------------------------------- piezas reutilizables
    function segmented(opts, on) {
      const el = h("div", { class: "seg" });
      const btns = new Map();
      for (const [v, t] of opts) {
        const b = h("button", null, t);
        b.addEventListener("click", () => { if (b.disabled) return; set(v); on(v); });
        btns.set(v, b); el.append(b);
      }
      function set(v) { btns.forEach((b, k) => b.classList.toggle("on", k === v)); }
      return { el, set, btn: (v) => btns.get(v) };
    }
    function slider({ min, max, step, value, unit, onInput, onChange }) {
      const r = h("input", { type: "range", min: String(min), max: String(max), step: String(step) });
      const n = h("input", { type: "number", min: String(min), max: String(max), step: String(step), inputmode: "numeric" });
      const el = h("div", { class: "slide" }, r, h("label", { class: "num" }, n, h("span", null, unit)));
      const paint = () => r.style.setProperty("--p", ((r.value - min) / (max - min)) * 100 + "%");
      const set = (v) => { v = clamp(Math.round(v / step) * step, min, max); r.value = v; n.value = v; paint(); };
      r.addEventListener("input", () => { n.value = r.value; paint(); onInput && onInput(+r.value); });
      r.addEventListener("change", () => onChange && onChange(+r.value));
      const commit = () => { const v = clamp(+n.value || 0, min, max); set(v); onInput && onInput(v); onChange && onChange(v); };
      n.addEventListener("change", commit);
      n.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); n.blur(); } });
      set(value);
      return { el, set, disable(d) { r.disabled = d; n.disabled = d; el.style.opacity = d ? 0.4 : 1; } };
    }
    function swatches(initial, onPick) {
      const el = h("div", { class: "sw" });
      const pickIn = h("input", { type: "color", title: "Elegir cualquier color" });
      const custom = h("label", { class: "dot custom", title: "Elegir cualquier color" }, pickIn);
      const hex = h("span", { class: "hex" });
      const dots = PALETTE.map((c) => {
        const d = h("button", { class: "dot", title: c, style: `background:${c}` });
        d.addEventListener("click", () => { set(c); onPick(c); });
        el.append(d);
        return [c, d];
      });
      el.append(custom, hex);
      function set(c) {
        c = c.toUpperCase();
        let found = false;
        dots.forEach(([v, d]) => { const on = v.toUpperCase() === c; d.classList.toggle("on", on); if (on) found = true; });
        custom.classList.toggle("on", !found);
        custom.style.background = found ? "" : c;
        pickIn.value = c.toLowerCase();
        hex.textContent = c;
      }
      pickIn.addEventListener("input", () => { set(pickIn.value); onPick(pickIn.value.toUpperCase()); });
      set(initial);
      return { el, set };
    }
    const LINE = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    const hintline = (icon, text) => h("div", { class: "hintline", html: LINE(icon) + `<span>${text}</span>` });

    // ---------------------------------------------------------------- estructura
    const markEl = h("div", { class: "mark", html: MARK });
    const closeB = h("button", { class: "ib", title: "Cerrar (Esc)", html: ICON.close });
    const head = h("div", { class: "head" }, markEl, h("div", { class: "word", html: "De<b>Chulu</b>" }), h("div", { class: "sp" }), h("span", { class: "ver" }, "v" + (WAAS.VERSION || "1.0")), closeB);

    const fileIn = h("input", { type: "file", accept: "image/*,video/*,.gif,.webp,.apng" });
    const audioIn = h("input", { type: "file", accept: "audio/*,video/*" });
    const canvas = h("canvas", { width: PREV, height: PREV });
    const ov = h("canvas", { class: "ov", width: PREV * 2, height: PREV * 2 });
    const chooseB = h("button", { class: "pill" }, "Elegir archivo");
    const empty = h("div", { class: "empty" },
      h("div", { class: "big", html: "Suelta<br>aquí tu<br><i>imagen.</i>" }),
      h("div", { class: "row" }, h("span", { class: "cap", html: "Imagen · GIF<br>Video" }), chooseB));
    const stage = h("div", { class: "stage" }, canvas, ov, empty);
    const tc = h("span", { class: "tc" }, "00:00.0");
    const PLAY = ICON.play + "<span>Escuchar</span>", STOP = ICON.stop + "<span>Detener</span>";
    const playB = h("button", { class: "playb", html: PLAY });
    const swapB = h("button", { class: "swap" }, "Cambiar archivo");
    const hud = h("div", { class: "hud" }, playB, tc, swapB);

    // 01 — Imagen
    const vTL = makeTimeline({
      onChange: (s, e) => { S.vStart = s; S.vEnd = e; invalidate(); },
      onScrub: (t) => seekVideo(t),
    });
    const vBlk = h("div", null, h("div", { class: "lbl" }, h("span", null, "Tramo del video · máx. " + MAX_SEC + " s")), vTL.el, vTL.info);
    const fitSeg = segmented([["recortar", "Llenar y encuadrar"], ["ajustar", "Ver completa"]], (v) => { S.fit = v; invalidate(); });
    const zoomS = slider({ min: 100, max: 400, step: 5, value: 100, unit: "%", onInput: (v) => { S.zoom = v / 100; clampPan(); invalidate(); } });
    const zoomBlk = h("div", null,
      h("div", { class: "lbl" }, h("span", null, "Zoom")), zoomS.el,
      hintline('<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>', "Arrastra la imagen dentro del cuadro para encuadrarla."));
    const sec1 = h("section", { class: "sec", hidden: true },
      h("div", { class: "st" }, h("span", { class: "n" }, "01"), h("h3", null, "Imagen")),
      h("div", { class: "card" }, vBlk, h("div", { class: "lbl" }, h("span", null, "Encuadre")), fitSeg.el, zoomBlk));

    // 02 — Sonido
    const srcSeg = segmented([["video", "Del video"], ["file", "Archivo"], ["rec", "Grabar"]], (v) => setAudioSource(v));
    const aName = h("div", { class: "t1" }, "Subir audio");
    const aSub = h("div", { class: "t2" }, "MP3 · M4A · WAV · o un video");
    const aBtn = h("span", { class: "pbtn" }, "Elegir");
    const aPick = h("div", { class: "pick", role: "button", tabindex: "0" }, h("div", { class: "ic", html: ICON.note }), h("div", { class: "tx" }, aName, aSub), aBtn);
    const recB = h("button", { class: "recb", html: ICON.mic, title: "Grabar tu voz" });
    const recT = h("span", { class: "rect" }, "00:00.0");
    const recRow = h("div", { class: "rec" }, recB, h("div", null, recT, h("div", { class: "note" }, "Toca para grabar · máx. " + MAX_SEC + " s")));
    const fromVideoNote = h("div", { class: "note" }, "Se usa el sonido del mismo tramo del video.");
    const aTL = makeTimeline({ onChange: (s, e) => { const sl = S.slots[S.aSrc]; if (sl) { sl.start = s; sl.end = e; } invalidate(); }, onScrub: () => {} });
    const aPlayB = h("button", { class: "mini", html: PLAY });
    const aTLBlk = h("div", null, h("div", { class: "lbl" }, h("span", null, "Tramo de audio"), aPlayB), aTL.el, aTL.info);
    const fxGrid = h("div", { class: "fx" });
    const fxBtns = new Map();
    for (const [id, name] of EFFECTS) {
      const b = h("button", { html: `<svg viewBox="0 0 24 24">${FX_ICON[id]}</svg><span>${name}</span>` });
      b.addEventListener("click", () => pickEffect(id));
      fxBtns.set(id, b); fxGrid.append(b);
    }
    const amtS = slider({ min: 0, max: 100, step: 1, value: 100, unit: "%",
      onInput: (v) => { S.fxAmount = v; },
      onChange: (v) => { S.fxAmount = v; invalidate(); previewEffect(); } });
    const sec2 = h("section", { class: "sec", hidden: true },
      h("div", { class: "st" }, h("span", { class: "n" }, "02"), h("h3", null, "Sonido")),
      h("div", { class: "card" }, srcSeg.el, h("div", { style: "margin-top:14px" }, fromVideoNote, aPick, recRow), h("div", { style: "margin-top:4px" }, aTLBlk)),
      h("div", { class: "card" },
        h("div", { class: "lbl" }, h("span", null, "Efecto de voz")), fxGrid,
        h("div", { class: "lbl" }, h("span", null, "Intensidad del efecto")), amtS.el));

    // 03 — Texto
    const tin = h("textarea", { class: "tin", rows: "1", placeholder: "Escribe el texto de tu sticker…", maxlength: "120", spellcheck: false });
    const growTin = () => { tin.style.height = "auto"; tin.style.height = tin.scrollHeight + "px"; };
    const tClr = h("button", { class: "tclr", title: "Borrar texto", html: ICON.close });
    const tbox = h("label", { class: "tbox" }, h("span", { class: "aa" }, "Aa"), tin, tClr);
    const fontSeg = segmented([["meme", "Meme"], ["limpia", "Limpia"]], (v) => { S.font = v; invalidate(); });
    const sizeS = slider({ min: 40, max: 300, step: 5, value: 100, unit: "%", onInput: (v) => { S.textSize = v / 100; invalidate(); } });
    const colorSw = swatches(S.color, (c) => { S.color = c; invalidate(); });
    const centerB = h("button", { class: "ghostb" }, "Centrar");
    const straightB = h("button", { class: "ghostb" }, "Enderezar");
    const textOpts = h("div", { class: "fold" },
      h("div", { class: "lbl" }, h("span", null, "Letra")), fontSeg.el,
      h("div", { class: "lbl" }, h("span", null, "Tamaño")), sizeS.el,
      h("div", { class: "lbl" }, h("span", null, "Color")), colorSw.el,
      h("div", { class: "lbl" }, h("span", null, "Posición"), h("div", { class: "row", style: "gap:6px" }, centerB, straightB)),
      hintline('<path d="M12 3v18M3 12h18M7 7l-4 5 4 5M17 7l4 5-4 5"/>', "Arrastra el texto en la imagen. Gíralo con el círculo y agrándalo con la esquina."));
    const sec3 = h("section", { class: "sec", hidden: true },
      h("div", { class: "st" }, h("span", { class: "n" }, "03"), h("h3", null, "Texto")),
      h("div", { class: "card" }, tbox, textOpts));

    // 04 — Borde
    const outTg = h("div", { class: "tg on" }, h("span", { class: "t" }, "Borde de sticker"), h("span", { class: "sw2" }));
    const outSw = swatches(S.outlineColor, (c) => { S.outlineColor = c; invalidate(); });
    const outFold = h("div", { class: "fold" }, h("div", { class: "lbl" }, h("span", null, "Color del borde")), outSw.el);
    const sec4 = h("section", { class: "sec", hidden: true },
      h("div", { class: "st" }, h("span", { class: "n" }, "04"), h("h3", null, "Borde")),
      h("div", { class: "card" }, outTg, outFold));

    const scroll = h("div", { class: "scroll" }, stage, hud, sec1, sec2, sec3, sec4);

    // Pie
    const destSeg = segmented([["propio", "Yo"], ["varios", "Elegir chat"], ["abierto", "Chat abierto"]], (v) => { S.dest = v; store.set("dest3", v); refresh(); });
    destSeg.set(S.dest);
    const fill = h("span", { class: "fill" });
    const lab = h("span", { class: "lab" });
    const goB = h("button", { class: "go" }, fill, lab);
    const status = h("div", { class: "status" }, h("span", { class: "led" }), h("span"));
    const foot = h("div", { class: "foot" }, h("div", { class: "dest" }, h("span", { class: "cap" }, "Enviar a"), destSeg.el), goB, status);

    const panel = h("div", { class: "panel" }, head, scroll, foot);
    const launch = h("button", { class: "launch" }, h("div", { class: "m", html: MARK }), "Crear sticker");
    // Pantalla de vinculación (solo en el APK): pide el código de WhatsApp con tu número.
    const phoneIn = h("input", { type: "tel", inputmode: "tel", autocomplete: "tel", placeholder: "+51 987 654 321" });
    phoneIn.value = store.get("phone", "+51 ");
    const askB = h("button", { class: "ask" }, "Pedir código");
    const boxes = h("div", { class: "boxes" });
    const waB = h("button", { class: "wa" }, "Abrir WhatsApp aquí");
    const cpB = h("button", { class: "cp" }, "Copiar código");
    const lmsg = h("div", { class: "msg" });
    const altB = h("button", { class: "alt" }, "Usar la página de WhatsApp Web");
    const login = h("div", { class: "login" },
      h("div", { class: "brand" }, h("div", { class: "m", html: MARK }), h("div", { class: "word", html: "De<b>Chulu</b>" })),
      h("h1", { html: "Vincula tu<br><i>WhatsApp.</i>" }),
      h("div", { class: "sub" }, "Solo la primera vez. Escribe el número de tu cuenta de WhatsApp: el código se ingresa en tu teléfono principal, el que tiene ese número."),
      h("label", { class: "field" }, phoneIn), askB,
      h("div", { class: "code" },
        h("div", { class: "cap" }, "Tu código"), boxes,
        h("div", { class: "acts" }, cpB, waB),
        h("ol", { html: "<li>Toma tu <b>teléfono principal</b> (el que tiene tu número; ahí llega la notificación).</li><li>En WhatsApp: <b>Ajustes → Dispositivos vinculados → Vincular un dispositivo → Vincular con el número de teléfono</b>.</li><li>Escribe este código. DeChulu se abre solo aquí.</li>" }),
        h("div", { class: "sub", style: "margin-top:12px" }, "Un teléfono secundario no tiene la opción «Vincular un dispositivo»: eso solo lo permite WhatsApp en el teléfono principal.")),
      lmsg, h("div", { class: "sp" }), altB);
    const backLogin = h("button", { class: "backlogin" }, "← Volver a DeChulu");
    let codeTimer = 0;
    function showCode(code) {
      const c = code.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
      boxes.innerHTML = "";
      [...c].forEach((ch, i) => { if (i === 4 && c.length === 8) boxes.append(h("span", { class: "dash" }, "–")); boxes.append(h("span", null, ch)); });
      login.classList.add("has");
      cpB.onclick = () => {
        try { if (window.DeChuluAndroid) window.DeChuluAndroid.copy(c); else navigator.clipboard.writeText(c); lmsg.className = "msg"; lmsg.textContent = "Código copiado."; } catch (e) { /* */ }
      };
    }
    async function askCode() {
      const phone = phoneIn.value;
      store.set("phone", phone);
      askB.disabled = true; askB.textContent = "Pidiendo código…";
      lmsg.className = "msg"; lmsg.textContent = "";
      try {
        const code = await WAAS.wa.requestLinkCode(phone);
        showCode(code);
        lmsg.textContent = "El código cambia cada pocos minutos. Si vence, pide otro.";
        askB.textContent = "Pedir otro código";
        clearTimeout(codeTimer);
        codeTimer = setTimeout(() => { if (!wrap.classList.contains("ready")) { login.classList.remove("has"); lmsg.textContent = "El código venció. Pide otro."; } }, 170000);
      } catch (e) {
        log("warn", "vincular:error", e);
        lmsg.className = "msg err";
        lmsg.textContent = (e && e.message) || "No se pudo pedir el código. Revisa tu conexión e inténtalo otra vez.";
        askB.textContent = "Pedir código";
      } finally { askB.disabled = false; }
    }
    askB.addEventListener("click", askCode);
    phoneIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); askCode(); } });
    waB.addEventListener("click", () => {
      try { if (window.DeChuluAndroid && window.DeChuluAndroid.openWhatsApp()) return; } catch (e) { /* */ }
      lmsg.className = "msg"; lmsg.textContent = "Abre WhatsApp en tu teléfono.";
    });
    altB.addEventListener("click", () => { wrap.classList.add("showwa"); lastFit = ""; fitApp(); });
    backLogin.addEventListener("click", () => { wrap.classList.remove("showwa"); lastFit = ""; fitApp(); });
    const wrap = h("div", { class: "wrap" + (APP ? " app" : "") }, panel, launch, login, backLogin);
    root.append(wrap, fileIn, audioIn);
    fitSeg.set(S.fit); fontSeg.set(S.font);

    function setStatus(kind, text) {
      status.className = "status" + (kind ? " " + kind : "");
      status.lastChild.textContent = text || "";
    }

    // ---------------------------------------------------------------- vista previa en vivo
    const pctx = canvas.getContext("2d");
    const octx = ov.getContext("2d");
    let gifT0 = performance.now();
    let dirty = true;
    let box = null;          // caja del texto en el lienzo (para arrastrar/rotar)
    let drag = null;         // { mode: "move"|"rot"|"scale"|"pan", ... }
    let hover = null;        // qué hay bajo el puntero
    let inside = false, tfocus = false;
    let snaps = { x: [], y: [] };

    function currentSource() {
      if (S.kind === "image") return S.bmp;
      if (S.kind === "video") return S.video && S.video.readyState >= 2 ? S.video : null;
      if (S.kind === "gif" && S.gif) {
        const total = S.gif.total || 1;
        const t = (performance.now() - gifT0) % total;
        let acc = 0;
        for (const f of S.gif.frames) { acc += f.ms; if (t < acc) return f.bmp; }
        return S.gif.frames[0].bmp;
      }
      return null;
    }
    function drawPreview() {
      if (S.kind === "image" && !dirty) return;
      dirty = false;
      const src = currentSource();
      if (!src) { pctx.clearRect(0, 0, PREV, PREV); return; }
      const prev = WAAS.style;
      WAAS.style = buildStyle(S, (b) => { box = b; });
      try { WAAS.drawFrame(pctx, src, S.fit, PREV, null); } catch (e) { /* cuadro aún no listo */ }
      WAAS.style = prev;
    }

    // Capa encima de la vista previa: guías, caja del texto y manijas (no forma parte del sticker).
    const GRID = [0.25, 0.5, 0.75];
    function drawOverlay() {
      const k = 2;
      octx.setTransform(k, 0, 0, k, 0, 0);
      octx.clearRect(0, 0, PREV, PREV);
      if (!S.kind) return;
      if (drag) {
        octx.lineWidth = 1;
        for (const g of GRID) {
          const sx = snaps.x.includes(g), sy = snaps.y.includes(g);
          octx.setLineDash(sx ? [] : [4, 5]);
          octx.strokeStyle = sx ? "#FF5FA2" : "rgba(255,255,255,.75)";
          octx.beginPath(); octx.moveTo(g * PREV, 0); octx.lineTo(g * PREV, PREV); octx.stroke();
          octx.setLineDash(sy ? [] : [4, 5]);
          octx.strokeStyle = sy ? "#FF5FA2" : "rgba(255,255,255,.75)";
          octx.beginPath(); octx.moveTo(0, g * PREV); octx.lineTo(PREV, g * PREV); octx.stroke();
        }
        octx.setLineDash([]);
      }
      const showBox = box && (APP || inside || tfocus || (drag && drag.mode !== "pan"));
      if (showBox) {
        octx.save();
        octx.translate(box.cx, box.cy);
        octx.rotate(box.rot);
        octx.setLineDash([5, 4]);
        octx.lineWidth = 1.5;
        octx.strokeStyle = "rgba(255,255,255,.95)";
        octx.shadowColor = "rgba(0,0,0,.45)"; octx.shadowBlur = 3;
        octx.beginPath(); octx.roundRect(-box.w / 2, -box.h / 2, box.w, box.h, 8); octx.stroke();
        octx.setLineDash([]);
        // asa para girar
        const RY = -box.h / 2 - 32 * HS;
        octx.beginPath(); octx.moveTo(0, -box.h / 2); octx.lineTo(0, RY + 10 * HS); octx.stroke();
        octx.fillStyle = hover === "rot" || (drag && drag.mode === "rot") ? "#FF5FA2" : "#FFFFFF";
        octx.beginPath(); octx.arc(0, RY, 10 * HS, 0, Math.PI * 2); octx.fill();
        octx.shadowBlur = 0;
        octx.strokeStyle = "#0B0B0C"; octx.lineWidth = 1.6 * HS;
        octx.beginPath(); octx.arc(0, RY, 4.5 * HS, -Math.PI * 0.9, Math.PI * 0.55); octx.stroke();
        // asa para agrandar
        octx.shadowBlur = 3;
        octx.fillStyle = hover === "scale" || (drag && drag.mode === "scale") ? "#FF5FA2" : "#FFFFFF";
        const Q = 7 * HS;
        octx.beginPath(); octx.roundRect(box.w / 2 - Q, box.h / 2 - Q, 2 * Q, 2 * Q, 4); octx.fill();
        octx.restore();
        if (drag && drag.mode === "rot") {
          const deg = Math.round(((box.rot * 180) / Math.PI + 360) % 360);
          pill(`${deg > 180 ? deg - 360 : deg}°`, box.cx, box.cy - box.h / 2 - 62 * HS);
        }
      } else if (!box && (inside || APP) && !drag) {
        pill(APP ? "Toca aquí para escribir un texto" : "Doble clic para escribir un texto", PREV / 2, PREV - 30);
      }
    }
    function pill(text, x, y) {
      octx.save();
      octx.font = '600 13px "SF Pro Text", -apple-system, sans-serif';
      const w = octx.measureText(text).width + 22;
      octx.fillStyle = "rgba(11,11,12,.78)";
      octx.beginPath(); octx.roundRect(x - w / 2, y - 14, w, 28, 14); octx.fill();
      octx.fillStyle = "#fff"; octx.textAlign = "center"; octx.textBaseline = "middle";
      octx.fillText(text, x, y + 0.5);
      octx.restore();
    }

    let lastFit = "";
    function fitApp() {
      if (!APP) return;
      const vv = window.visualViewport;
      if (!vv) return;
      const W = Math.min(screen.width || 400, 560);
      const z = vv.width / W;
      const key = [vv.width, vv.height, vv.offsetLeft, vv.offsetTop, W, wrap.clientHeight].join(",");
      if (key === lastFit) return;
      lastFit = key;
      for (const el of [panel, launch, login, backLogin]) el.style.zoom = z;
      Object.assign(panel.style, { left: vv.offsetLeft / z + "px", top: vv.offsetTop / z + "px", width: vv.width / z + "px", height: vv.height / z + "px" });
      Object.assign(launch.style, { left: vv.offsetLeft / z + 16 + "px", top: (vv.offsetTop + vv.height) / z - 76 + "px" });
      Object.assign(login.style, { left: vv.offsetLeft / z + "px", top: vv.offsetTop / z + "px", width: vv.width / z + "px", height: vv.height / z + "px" });
      Object.assign(backLogin.style, { left: vv.offsetLeft / z + 16 + "px", top: (vv.offsetTop + vv.height) / z - 66 + "px" });
    }
    if (APP && window.visualViewport) {
      window.visualViewport.addEventListener("resize", fitApp);
      window.visualViewport.addEventListener("scroll", fitApp);
      fitApp();
    }

    let raf = 0;
    function loop() {
      raf = 0;
      fitApp();
      if (!wrap.classList.contains("open")) return;
      drawPreview();
      drawOverlay();
      if (S.kind === "video" && S.video && S.playing) {
        const t = S.video.currentTime - S.offset;
        if (t >= S.vEnd - 0.02) S.video.currentTime = S.offset + S.vStart; // la imagen se repite mientras suena
        vTL.playhead(t);
      }
      if (S.playing && S.playT0 != null) {
        const el = (performance.now() - S.playT0) / 1000;
        tc.textContent = fmt(el);
        const sl = S.slots[S.aSrc];
        if (sl && (S.aSrc === "file" || S.aSrc === "rec")) aTL.playhead(Math.min(sl.end, sl.start + el * (RATE[S.effect] || 1)));
      }
      raf = requestAnimationFrame(loop);
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };

    function seekVideo(t) {
      if (!S.video || S.playing) return;
      S.video.currentTime = S.offset + clamp(t, 0, S.dur);
      tc.textContent = fmt(t);
      vTL.playhead(t);
    }

    // ---------------------------------------------------------------- arrastrar texto / encuadrar imagen
    const ptr = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * PREV, y: ((e.clientY - r.top) / r.height) * PREV }; };
    function local(p) {
      const dx = p.x - box.cx, dy = p.y - box.cy, c = Math.cos(-box.rot), s = Math.sin(-box.rot);
      return { x: dx * c - dy * s, y: dx * s + dy * c };
    }
    function hit(p) {
      if (box) {
        const l = local(p);
        if (Math.hypot(l.x, l.y + box.h / 2 + 32 * HS) < 16 * HS) return "rot";
        if (Math.hypot(l.x - box.w / 2, l.y - box.h / 2) < 14 * HS) return "scale";
        if (Math.abs(l.x) <= box.w / 2 && Math.abs(l.y) <= box.h / 2) return "text";
      }
      return S.fit === "recortar" ? "pan" : null;
    }
    const CURSOR = { rot: "grab", scale: "nwse-resize", text: "move", pan: "grab" };
    function imgGeom() {
      const src = currentSource();
      if (!src) return null;
      const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
      const pad = S.outline ? Math.round(0.065 * PREV) : 0, bx = PREV - 2 * pad;
      const s = Math.max(bx / sw, bx / sh) * S.zoom;
      return { w: sw * s, h: sh * s, bx };
    }
    function clampPan() { S.ox = clamp(S.ox, -1, 1); S.oy = clamp(S.oy, -1, 1); }
    const snapTo = (v, list, tol) => { for (const g of list) if (Math.abs(v - g) < tol) return g; return null; };

    stage.addEventListener("pointerdown", (e) => {
      if (!S.kind || empty.contains(e.target) || e.target.closest(".done")) return;
      hideCoach();
      const p = ptr(e), what = hit(p);
      if (!what) return;
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      if (what === "text") drag = { mode: "move", dx: p.x - box.cx, dy: p.y - box.cy };
      else if (what === "rot") drag = { mode: "rot" };
      else if (what === "scale") drag = { mode: "scale", d0: Math.max(10, Math.hypot(p.x - box.cx, p.y - box.cy)), s0: S.textSize };
      else if (what === "pan") { const g = imgGeom(); drag = { mode: "pan", p0: p, ox0: S.ox, oy0: S.oy, g }; }
      drag.start = p; drag.moved = 0;
      stage.style.cursor = what === "rot" || what === "pan" ? "grabbing" : CURSOR[what];
      kick();
    });
    stage.addEventListener("pointermove", (e) => {
      const p = ptr(e);
      if (!drag) {
        hover = S.kind ? hit(p) : null;
        stage.style.cursor = (hover && CURSOR[hover]) || "default";
        return;
      }
      snaps = { x: [], y: [] };
      drag.moved = Math.max(drag.moved, Math.hypot(p.x - drag.start.x, p.y - drag.start.y));
      if (drag.mode === "move") {
        let x = clamp(p.x - drag.dx, 0, PREV) / PREV, y = clamp(p.y - drag.dy, 0, PREV) / PREV;
        const sx = snapTo(x, GRID, 0.018), sy = snapTo(y, GRID, 0.018);
        if (sx != null) { x = sx; snaps.x.push(sx); }
        if (sy != null) { y = sy; snaps.y.push(sy); }
        S.textX = x; S.textY = y;
      } else if (drag.mode === "rot") {
        let a = Math.atan2(p.y - box.cy, p.x - box.cx) + Math.PI / 2;
        const step = Math.PI / 12, near = Math.round(a / step) * step;
        if (Math.abs(a - near) < (4 * Math.PI) / 180) a = near;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        S.textRot = a;
      } else if (drag.mode === "scale") {
        const d = Math.hypot(p.x - box.cx, p.y - box.cy);
        S.textSize = clamp(drag.s0 * (d / drag.d0), 0.4, 3);
        sizeS.set(S.textSize * 100);
      } else if (drag.mode === "pan" && drag.g) {
        const g = drag.g;
        const rx = (g.w - g.bx) / 2, ry = (g.h - g.bx) / 2;
        S.ox = rx > 0.5 ? clamp(drag.ox0 + (p.x - drag.p0.x) / rx, -1, 1) : 0;
        S.oy = ry > 0.5 ? clamp(drag.oy0 + (p.y - drag.p0.y) / ry, -1, 1) : 0;
        if (Math.abs(S.ox) < 0.05) { S.ox = 0; snaps.x.push(0.5); }
        if (Math.abs(S.oy) < 0.05) { S.oy = 0; snaps.y.push(0.5); }
      }
      dirty = true;
      kick();
    });
    const endDrag = () => {
      if (!drag) return;
      const tap = drag.mode === "pan" && drag.moved < 6;
      drag = null; snaps = { x: [], y: [] };
      if (tap && !box && S.kind) { tin.focus(); tbox.scrollIntoView({ behavior: "smooth", block: "center" }); }
      stage.style.cursor = "default";
      invalidate();
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    stage.addEventListener("pointerenter", () => { inside = true; kick(); });
    stage.addEventListener("pointerleave", () => { inside = false; hover = null; kick(); });
    stage.addEventListener("dblclick", () => { if (S.kind) { tin.focus(); tbox.scrollIntoView({ behavior: "smooth", block: "center" }); } });
    stage.addEventListener("wheel", (e) => {
      if (!S.kind || S.fit !== "recortar") return;
      e.preventDefault();
      S.zoom = clamp(S.zoom * Math.exp(-e.deltaY * 0.0015), 1, 4);
      zoomS.set(S.zoom * 100);
      clampPan(); dirty = true; kick();
      clearTimeout(stage._wt); stage._wt = setTimeout(invalidate, 250);
    }, { passive: false });

    // ---------------------------------------------------------------- carga de archivos
    async function loadVisual(file) {
      if (S.sending) return;
      stopPlay();
      setStatus("work", "Leyendo archivo…");
      try {
        resetVisual();
        const isVideo = /^video\//.test(file.type) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name);
        if (isVideo) {
          const info = await WAAS.probeVideo(file);
          S.kind = "video"; S.file = file; S.dur = info.duration; S.offset = info.offset || 0;
          S.vUrl = URL.createObjectURL(file);
          const v = document.createElement("video");
          v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = S.vUrl;
          await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error("No se pudo leer el video")); });
          S.video = v;
          S.vStart = 0; S.vEnd = Math.min(S.dur, 6);
          v.currentTime = S.offset;
          vTL.set({ dur: S.dur, start: S.vStart, end: S.vEnd, thumbs: null, peaks: null });
          try { S.vPeaks = await WAAS.probeAudio(file, 900); S.vHasAudio = true; } catch (e) { S.vHasAudio = false; S.vPeaks = null; }
          makeThumbs(file).then((th) => { S.thumbs = th; vTL.set({ thumbs: th, peaks: S.vHasAudio && S.aSrc === "video" ? S.vPeaks.peaks : null, peakMax: S.vPeaks && S.vPeaks.peakMax }); });
        } else {
          let animated = false;
          if (WAAS.isAnimationFile(file)) { try { animated = (await WAAS.probeAnimation(file)).animated; } catch (e) { animated = false; } }
          S.file = file;
          if (animated) {
            S.kind = "gif";
            S.gif = await decodeGif(file);
            S.dur = Math.min(MAX_SEC, S.gif.total / 1000);
            gifT0 = performance.now();
          } else {
            S.kind = "image";
            S.bmp = await createImageBitmap(file);
          }
        }
        S.ox = 0; S.oy = 0;
        empty.style.display = "none";
        hideCoach();
        if (S.kind === "video" && S.vHasAudio) setAudioSource("video");
        else setAudioSource(S.aSrc === "rec" ? "rec" : "file");
        if (!S.text) { tbox.classList.remove("pulse"); void tbox.offsetWidth; tbox.classList.add("pulse"); }
        log("info", "vg:visual", { tipo: S.kind, bytes: file.size, dur: S.dur });
      } catch (e) {
        log("error", "vg:visual-error", e);
        setStatus("err", (e && e.message) || "No se pudo leer el archivo");
      }
      dirty = true;
      invalidate();
      kick();
    }
    function resetVisual() {
      if (S.vUrl) URL.revokeObjectURL(S.vUrl);
      if (S.bmp) try { S.bmp.close(); } catch (e) { /* */ }
      if (S.gif) S.gif.frames.forEach((f) => { try { f.bmp.close(); } catch (e) { /* */ } });
      Object.assign(S, { kind: null, file: null, dur: 0, offset: 0, bmp: null, gif: null, video: null, vUrl: null, thumbs: null, vPeaks: null, vHasAudio: false });
      box = null;
    }
    async function decodeGif(file) {
      const type = file.type || (/\.webp$/i.test(file.name) ? "image/webp" : /\.a?png$/i.test(file.name) ? "image/png" : "image/gif");
      const dec = new ImageDecoder({ data: await file.arrayBuffer(), type });
      await dec.tracks.ready;
      const n = Math.min(240, dec.tracks.selectedTrack ? dec.tracks.selectedTrack.frameCount : 1);
      const frames = [];
      let total = 0;
      for (let i = 0; i < n; i++) {
        const { image } = await dec.decode({ frameIndex: i });
        const ms = image.duration ? image.duration / 1000 : 0;
        const d = ms > 10 ? ms : 100;
        frames.push({ bmp: await createImageBitmap(image), ms: d });
        total += d;
        image.close();
      }
      dec.close();
      return { frames, total };
    }
    async function makeThumbs(file) {
      const v = document.createElement("video");
      v.muted = true; v.preload = "auto"; v.src = URL.createObjectURL(file);
      await new Promise((r) => { v.onloadeddata = r; v.onerror = r; });
      const N = 8, out = [];
      for (let i = 0; i < N; i++) {
        await new Promise((r) => { const t = setTimeout(r, 1500); v.onseeked = () => { clearTimeout(t); r(); }; v.currentTime = S.offset + ((i + 0.5) / N) * S.dur; });
        try { out.push(await createImageBitmap(v, { resizeHeight: 116, resizeQuality: "medium" })); } catch (e) { /* cuadro no listo */ }
      }
      URL.revokeObjectURL(v.src);
      return out;
    }
    async function loadAudio(file, slot) {
      if (S.sending) return;
      stopPlay();
      setStatus("work", "Leyendo audio…");
      try {
        const pa = await WAAS.probeAudio(file, 900);
        S.slots[slot] = { file, dur: pa.duration, peaks: pa.peaks, peakMax: pa.peakMax, start: 0, end: Math.min(pa.duration, slot === "rec" ? MAX_SEC : 6) };
        if (slot === "file") { aName.textContent = file.name || "Audio"; aSub.textContent = "Duración " + fmt(pa.duration); aBtn.textContent = "Cambiar"; }
      } catch (e) {
        log("error", "vg:audio-error", e);
        setStatus("err", slot === "rec" ? "No se pudo leer la grabación" : "Ese archivo no tiene un audio que se pueda leer");
      }
      setAudioSource(slot);
    }
    function setAudioSource(v) {
      const canVideo = S.kind === "video" && S.vHasAudio;
      if (v === "video" && !canVideo) v = "file";
      if (v === "none") v = "file";
      if (S.aSrc !== v) { S.aSrc = v; stopRec(); }
      srcSeg.set(v);
      srcSeg.btn("video").disabled = !canVideo;
      fromVideoNote.style.display = v === "video" ? "" : "none";
      aPick.style.display = v === "file" ? "" : "none";
      recRow.style.display = v === "rec" ? "" : "none";
      const sl = S.slots[v];
      aTLBlk.style.display = sl ? "" : "none";
      if (sl) aTL.set({ dur: sl.dur, start: sl.start, end: sl.end, peaks: sl.peaks, peakMax: sl.peakMax, thumbs: null });
      if (S.kind === "video") vTL.set({ peaks: v === "video" && S.vPeaks ? S.vPeaks.peaks : null, peakMax: S.vPeaks && S.vPeaks.peakMax });
      invalidate();
    }

    // ---------------------------------------------------------------- grabación de voz
    let rec = null;
    async function startRec() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
        const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        const chunksA = [];
        const ac = new AudioContext();
        const an = ac.createAnalyser(); an.fftSize = 512;
        ac.createMediaStreamSource(stream).connect(an);
        const buf = new Uint8Array(an.fftSize);
        const t0 = performance.now();
        rec = { mr, stream, ac, timer: 0 };
        mr.ondataavailable = (e) => e.data.size && chunksA.push(e.data);
        mr.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          ac.close().catch(() => {});
          await loadAudio(new File(chunksA, "voz.webm", { type: mr.mimeType || "audio/webm" }), "rec");
        };
        mr.start(100);
        recB.classList.add("on"); recB.innerHTML = ICON.stop;
        const tick = () => {
          if (!rec) return;
          const s = (performance.now() - t0) / 1000;
          recT.textContent = fmt(s);
          an.getByteTimeDomainData(buf);
          let p = 0; for (const b of buf) p = Math.max(p, Math.abs(b - 128) / 128);
          recB.style.setProperty("--lv", p.toFixed(2));
          if (s >= MAX_SEC) return stopRec();
          rec.timer = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        log("warn", "vg:microfono", e);
        setStatus("err", "Permite el micrófono para grabar tu voz");
        rec = null;
      }
    }
    function stopRec() {
      if (!rec) return;
      cancelAnimationFrame(rec.timer);
      const r = rec; rec = null;
      recB.classList.remove("on"); recB.innerHTML = ICON.mic; recB.style.removeProperty("--lv");
      try { r.mr.state !== "inactive" && r.mr.stop(); } catch (e) { /* */ }
    }
    recB.addEventListener("click", () => (rec ? stopRec() : startRec()));

    // ---------------------------------------------------------------- audio elegido (con efecto e intensidad)
    function audioSel() {
      if (S.aSrc === "video" && S.kind === "video" && S.vHasAudio) return { file: S.file, start: S.vStart, dur: S.vEnd - S.vStart };
      const sl = S.slots[S.aSrc];
      if (sl && (S.aSrc === "file" || S.aSrc === "rec")) return { file: sl.file, start: sl.start, dur: sl.end - sl.start };
      return null;
    }
    let renderCache = { key: null, buf: null, fileRef: null };
    async function processedAudio() {
      const sel = audioSel();
      if (!sel) return null;
      const key = [sel.start.toFixed(3), sel.dur.toFixed(3), S.effect, S.fxAmount].join("|");
      if (renderCache.key === key && renderCache.fileRef === sel.file) return renderCache.buf;
      const buf = await renderAudio(sel.file, sel.start, sel.dur, S.effect, S.fxAmount / 100);
      renderCache = { key, buf, fileRef: sel.file };
      return buf;
    }
    function pickEffect(id) {
      S.effect = id;
      fxBtns.forEach((b, k) => b.classList.toggle("on", k === id));
      amtS.disable(!FX_AMOUNT(id));
      invalidate();
      previewEffect();
    }
    // Al elegir un efecto o cambiar su intensidad, suena al instante para que se escuche la diferencia.
    function previewEffect() { if (audioSel()) { stopPlay(); startPlay(); } }

    // ---------------------------------------------------------------- reproducir vista previa
    let playCtx = null, playSrc = null;
    async function startPlay() {
      if (S.playing) return stopPlay();
      if (!S.kind) return;
      try {
        const buf = await processedAudio();
        S.playing = true; S.playT0 = performance.now();
        playB.innerHTML = STOP; aPlayB.innerHTML = STOP;
        if (S.kind === "video") { S.video.currentTime = S.offset + S.vStart; S.video.play().catch(() => {}); }
        if (S.kind === "gif") gifT0 = performance.now();
        if (buf) {
          playCtx = new AudioContext();
          playSrc = playCtx.createBufferSource();
          playSrc.buffer = buf;
          playSrc.connect(playCtx.destination);
          playSrc.onended = stopPlay;
          playSrc.start();
        } else {
          setTimeout(stopPlay, Math.max(1000, (S.vEnd - S.vStart) * 1000));
        }
        kick();
      } catch (e) {
        log("error", "vg:play", e);
        setStatus("err", "No se pudo reproducir el audio");
        stopPlay();
      }
    }
    function stopPlay() {
      S.playing = false; S.playT0 = null;
      playB.innerHTML = PLAY; aPlayB.innerHTML = PLAY;
      if (playSrc) { try { playSrc.onended = null; playSrc.stop(); } catch (e) { /* */ } playSrc = null; }
      if (playCtx) { playCtx.close().catch(() => {}); playCtx = null; }
      if (S.video) S.video.pause();
      vTL.playhead(null); aTL.playhead(null);
    }
    playB.addEventListener("click", startPlay);
    aPlayB.addEventListener("click", startPlay);

    // ---------------------------------------------------------------- crear (solo) y enviar
    // El sticker se prepara en segundo plano mientras editas; el botón solo lo envía.
    let buildTimer = 0, buildAbort = null, buildId = 0;
    function invalidate() {
      dirty = true;
      if (S.result) { S.result = null; }
      scheduleBuild();
      refresh();
      kick();
    }
    function missing() {
      if (!S.kind) return "Elige una imagen, GIF o video";
      if (!audioSel()) return S.aSrc === "rec" ? "Graba tu voz" : "Falta el sonido";
      return null;
    }
    function scheduleBuild() {
      clearTimeout(buildTimer);
      if (buildAbort) { buildAbort.abort(); buildAbort = null; }
      S.building = false; S.buildErr = null;
      if (missing() || drag) return;
      buildTimer = setTimeout(build, S.kind === "video" ? 1400 : 700);
    }
    async function build() {
      const id = ++buildId;
      const ac = (buildAbort = new AbortController());
      S.building = true; S.buildFrac = 0; refresh();
      let an = null;
      try {
        await WAAS.run("vg-crear", async () => {
          const buf = await processedAudio();
          if (ac.signal.aborted) throw new DOMException("cancelado", "AbortError");
          const audio = { file: wavFile(buf), start: 0, dur: buf.duration };
          let visual;
          if (S.kind === "image") visual = { kind: "image", file: S.file };
          else if (S.kind === "gif") visual = { kind: "gif", file: S.file, start: 0, dur: Math.max(0.1, S.dur) };
          else visual = { kind: "video", file: S.file, start: S.vStart, dur: S.vEnd - S.vStart, crop: null };
          const style = buildStyle(S);
          const withStyle = (fn) => { WAAS.style = style; return fn(); };
          an = await withStyle(() => WAAS.analyze({ visual, audio, mode: S.fit, fit: "repetir", signal: ac.signal,
            onProgress: (t, f) => { S.buildFrac = 0.05 + 0.55 * (f || 0); refresh(); } }));
          const cell = an.auto;
          if (!cell) throw new Error("No cabe en 1 MB: acorta el tramo");
          const r = await withStyle(() => WAAS.create(an, { side: cell.side, fps: cell.fps, signal: ac.signal, packName: "DeChulu", publisher: "DeChulu",
            onProgress: (t, f) => { S.buildFrac = 0.6 + 0.4 * (f || 0); refresh(); } }));
          if (id === buildId) S.result = r;
        });
      } catch (e) {
        if (!(e && e.name === "AbortError") && id === buildId) { S.buildErr = (e && e.message) || "No se pudo preparar el sticker"; S.sendWhenReady = false; }
      } finally {
        if (an) WAAS.release(an);
        if (id === buildId) { S.building = false; buildAbort = null; refresh(); if (S.result && S.sendWhenReady) send(); }
      }
    }

    async function send() {
      if (S.sending) return;
      if (!S.result) {
        S.sendWhenReady = true;
        if (!S.building) { clearTimeout(buildTimer); build(); }
        refresh();
        return;
      }
      S.sendWhenReady = false;
      stopPlay();
      S.sending = true; goB.classList.add("busy"); refresh();
      try {
        await WAAS.run("vg-enviar", async () => {
          const destino = S.dest === "abierto" ? "abierto" : "propio";
          let step = 0;
          await WAAS.wa.publish(S.result, {
            destino, abrirReenviar: S.dest === "varios",
            onProgress: (t) => { fill.style.width = Math.round(Math.min(0.95, 0.25 + 0.22 * step++) * 100) + "%"; lab.textContent = t; },
          });
        });
        fill.style.width = "100%";
        showDone();
        if (APP && S.dest === "varios") setTimeout(close, 500);
      } catch (e) {
        setStatus("err", (e && e.message) || "No se pudo enviar");
      } finally {
        S.sending = false; goB.classList.remove("busy"); setTimeout(() => { fill.style.width = "0"; }, 400); refresh();
      }
    }
    function showDone() {
      const again = h("button", { class: "pill" }, "Crear otro sticker");
      const keep = h("button", { class: "swap" }, "Seguir editando este");
      const d = h("div", { class: "done" }, h("div", { class: "ok", html: ICON.check }),
        h("div", { class: "t" }, S.dest === "varios" ? "Elige el chat" : "Enviado."), again, keep);
      again.addEventListener("click", resetAll);
      keep.addEventListener("click", () => d.remove());
      stage.append(d);
    }

    // Vuelve todo a cero para empezar otro sticker.
    function resetAll() {
      stopPlay(); stopRec();
      clearTimeout(buildTimer);
      if (buildAbort) { buildAbort.abort(); buildAbort = null; }
      resetVisual();
      Object.assign(S, DEFAULTS(), { aSrc: "none", slots: { file: null, rec: null }, result: null, building: false, sendWhenReady: false, buildErr: null, vStart: 0, vEnd: 0 });
      renderCache = { key: null, buf: null, fileRef: null };
      tin.value = ""; growTin(); fontSeg.set(S.font); sizeS.set(100); colorSw.set(S.color);
      fitSeg.set(S.fit); zoomS.set(100); outTg.classList.add("on"); outSw.set(S.outlineColor);
      pickEffectQuiet("normal"); amtS.set(100);
      aName.textContent = "Subir audio"; aSub.textContent = "MP3 · M4A · WAV · o un video"; aBtn.textContent = "Elegir"; recT.textContent = "00:00.0";
      vTL.set({ dur: 0, start: 0, end: 0, thumbs: null, peaks: null });
      const d = stage.querySelector(".done"); if (d) d.remove();
      empty.style.display = "";
      pctx.clearRect(0, 0, PREV, PREV);
      setAudioSource("file");
      setStatus("", "");
      scroll.scrollTo({ top: 0, behavior: "smooth" });
      refresh();
    }
    function pickEffectQuiet(id) { S.effect = id; fxBtns.forEach((b, k) => b.classList.toggle("on", k === id)); amtS.disable(!FX_AMOUNT(id)); }

    function refresh() {
      const has = !!S.kind;
      [sec1, sec2, sec3, sec4].forEach((s) => (s.hidden = !has));
      hud.style.display = has ? "" : "none";
      vBlk.style.display = S.kind === "video" ? "" : "none";
      zoomBlk.style.display = S.fit === "recortar" ? "" : "none";
      textOpts.classList.toggle("off", !(S.text || "").trim());
      outFold.classList.toggle("off", !S.outline);
      const miss = missing();
      const waiting = S.sendWhenReady && S.building;
      goB.disabled = !!miss || S.sending || waiting;
      goB.classList.toggle("off", !!miss);
      goB.classList.toggle("busy", S.sending || waiting);
      if (!S.sending) {
        if (miss) lab.textContent = miss;
        else if (waiting) lab.textContent = "Preparando… " + Math.round(S.buildFrac * 100) + "%";
        else lab.innerHTML = "Enviar sticker " + ICON.arrow;
      }
      if (!has) { if (!status.classList.contains("err")) setStatus("", ""); }
      else if (S.sending) setStatus("work", "Enviando…");
      else if (S.buildErr) setStatus("err", S.buildErr);
      else if (miss) setStatus("", "");
      else if (S.result) {
        const i = S.result.info;
        setStatus("ok", `Listo para enviar · ${Math.round(i.webpBytes / 1000)} KB · ${i.duracionAudio.toFixed(1)} s`);
      } else if (S.building) setStatus("work", "Preparando sticker… " + Math.round(S.buildFrac * 100) + "%");
      else setStatus("work", "Preparando sticker…");
    }

    goB.addEventListener("click", send);

    // ---------------------------------------------------------------- entradas
    const pickVisual = () => { if (S.sending) return; fileIn.value = ""; fileIn.click(); };
    chooseB.addEventListener("click", (e) => { e.stopPropagation(); pickVisual(); });
    empty.addEventListener("click", pickVisual);
    swapB.addEventListener("click", pickVisual);
    fileIn.addEventListener("change", () => fileIn.files[0] && loadVisual(fileIn.files[0]));
    const pickAudio = () => { audioIn.value = ""; audioIn.click(); };
    aPick.addEventListener("click", pickAudio);
    aPick.addEventListener("keydown", (e) => { if (e.key === "Enter") pickAudio(); });
    audioIn.addEventListener("change", () => { const f = audioIn.files[0]; if (f) loadAudio(f, "file"); });
    stage.addEventListener("dragover", (e) => { e.preventDefault(); stage.classList.add("drag"); });
    stage.addEventListener("dragleave", () => stage.classList.remove("drag"));
    stage.addEventListener("drop", (e) => {
      e.preventDefault(); stage.classList.remove("drag");
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      if (/^audio\//.test(f.type)) loadAudio(f, "file"); else loadVisual(f);
    });
    aPick.addEventListener("dragover", (e) => { e.preventDefault(); aPick.classList.add("drag"); });
    aPick.addEventListener("dragleave", () => aPick.classList.remove("drag"));
    aPick.addEventListener("drop", (e) => { e.preventDefault(); aPick.classList.remove("drag"); const f = e.dataTransfer.files[0]; if (f) loadAudio(f, "file"); });
    tin.addEventListener("input", () => { S.text = tin.value; growTin(); tbox.classList.remove("pulse"); invalidate(); });
    // Shift+Enter: salto de línea. Enter solo: no hace nada (así no se cuela un salto sin querer).
    tin.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) e.preventDefault(); });
    tin.addEventListener("focus", () => { tfocus = true; kick(); });
    tin.addEventListener("blur", () => { tfocus = false; kick(); });
    tClr.addEventListener("click", (e) => { e.preventDefault(); tin.value = ""; S.text = ""; growTin(); invalidate(); tin.focus(); });
    centerB.addEventListener("click", () => { S.textX = 0.5; S.textY = 0.5; invalidate(); });
    straightB.addEventListener("click", () => { S.textRot = 0; invalidate(); });
    outTg.addEventListener("click", () => { S.outline = !S.outline; outTg.classList.toggle("on", S.outline); invalidate(); });

    // ---------------------------------------------------------------- tutorial (primera vez)
    let coach = null;
    function showCoach() {
      if (store.get("coach", false) || S.kind) return;
      coach = h("div", { class: "coach" }, h("div", { html: ICON.hand }), h("div", { class: "bub" }, "Arrastra aquí o toca"));
      stage.append(coach);
      requestAnimationFrame(() => {
        const r = stage.getBoundingClientRect(), b = chooseB.getBoundingClientRect();
        coach.style.left = (b.left - r.left + b.width / 2 - 40) + "px";
        coach.style.top = (b.top - r.top + b.height / 2 - 6) + "px";
      });
    }
    function hideCoach() { if (coach) { coach.remove(); coach = null; } store.set("coach", true); }
    stage.addEventListener("pointerdown", hideCoach, { capture: true });

    // ---------------------------------------------------------------- abrir / cerrar y teclado
    function open() {
      wrap.classList.toggle("dark", isDark());
      wrap.classList.add("open");
      panel.tabIndex = -1;
      setTimeout(() => { try { panel.focus({ preventScroll: true }); } catch (e) { /* */ } }, 50);
      refresh(); kick();
      setTimeout(showCoach, 700);
      log("info", "ui:abrir", null);
    }
    function close() {
      if (S.sending) return;
      stopPlay(); stopRec();
      wrap.classList.remove("open");
    }
    const toggle = () => (wrap.classList.contains("open") ? close() : open());
    closeB.addEventListener("click", close);
    const typing = (e) => { const t = e.composedPath()[0]; return t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable); };
    host.addEventListener("keyup", (e) => { if (e.code === "Space" && !typing(e)) e.preventDefault(); });
    host.addEventListener("keydown", (e) => {
      if (e.code === "Space" && !typing(e)) {
        e.preventDefault();
        if (e.repeat || S.sending) return;
        if (rec) stopRec(); else if (S.kind) startPlay();
        return;
      }
      if (e.key === "Escape") close();
    });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape" && wrap.classList.contains("open") && !S.sending) close(); });
    window.addEventListener("message", (ev) => { if (ev.source === window && ev.data && ev.data.__waas === "togglePanel") toggle(); });
    WAAS.togglePanel = toggle;
    launch.addEventListener("click", open);
    // El APK avisa cuando WhatsApp ya inició sesión: aparece el botón y se abre el panel.
    WAAS.appReady = () => { if (!APP || wrap.classList.contains("ready")) return; clearTimeout(codeTimer); wrap.classList.add("ready"); wrap.classList.remove("showwa"); lastFit = ""; fitApp(); open(); };
    WAAS.appLoggedOut = () => { if (!APP || !wrap.classList.contains("ready")) return; wrap.classList.remove("ready"); close(); lastFit = ""; fitApp(); };
    // Botón «Atrás» de Android: primero cierra el panel.
    window.DECHULU_BACK = () => { if (wrap.classList.contains("open")) { close(); return true; } return false; };
    WAAS._vg = { S, renderAudio, open, close, loadVisual, loadAudio, setAudioSource, pickEffect, resetAll, send, get box() { return box; } };

    pickEffectQuiet("normal");
    setAudioSource("file");
    refresh();
    log("info", "ui:montada", null);
    window.postMessage({ __waas: "uiReady" }, location.origin);
  }

  WAAS.mountUI = mount;
})();
