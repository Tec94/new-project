// Turns a video file into frames and sound inside the browser. The video itself never leaves the device.
const STEP = 2.5, PER_SHEET = 6, MAX_SECONDS = 90, W = 320, H = 568; // six sheets at most
const RATE = 16000, CHUNK = 30;

const once = (el, ev, ms = 15000) => new Promise((ok, no) => {
  const done = (f) => (e) => { clearTimeout(t); el.removeEventListener(ev, yes); el.removeEventListener('error', bad); f(e); };
  const yes = done(ok), bad = done(() => no(new Error('This browser cannot open that video. Try a screen recording.')));
  const t = setTimeout(bad, ms);
  el.addEventListener(ev, yes); el.addEventListener('error', bad);
});

export async function readFrames(file, onStep = () => {}) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto';
  const url = URL.createObjectURL(file);
  try {
    const ready = once(v, 'loadeddata');
    v.src = url; v.load();
    await ready;
    // Browser recordings can report an endless duration until the end was visited once.
    if (!Number.isFinite(v.duration)) { const s = once(v, 'seeked'); v.currentTime = 1e6; await s; }
    const length = Math.min(Number.isFinite(v.duration) ? v.duration : v.currentTime, MAX_SECONDS);
    const times = [];
    for (let t = 0.2; t < length; t += STEP) times.push(t);
    const sheets = [];
    for (let i = 0; i < times.length; i += PER_SHEET) {
      const part = times.slice(i, i + PER_SHEET);
      const c = Object.assign(document.createElement('canvas'), { width: W * 3, height: H * Math.ceil(part.length / 3) });
      const g = c.getContext('2d');
      g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
      g.font = '22px monospace'; g.textBaseline = 'top';
      for (const [k, t] of part.entries()) {
        const s = once(v, 'seeked'); v.currentTime = t; await s;
        const x = (k % 3) * W, y = Math.floor(k / 3) * H;
        const z = Math.min(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * z, h = v.videoHeight * z;
        g.drawImage(v, x + (W - w) / 2, y + (H - h) / 2, w, h);
        const label = `${t.toFixed(1)}s`;
        g.fillStyle = '#000'; g.fillRect(x, y, 14 * label.length, 28);
        g.fillStyle = '#fff'; g.fillText(label, x + 5, y + 4);
        onStep((i + k + 1) / times.length);
      }
      sheets.push(c.toDataURL('image/jpeg', 0.7));
    }
    return sheets;
  } finally { URL.revokeObjectURL(url); }
}

/** Sound as 30-second WAV pieces in base64. An empty list when the video has no readable sound. */
export async function readSound(file) {
  let buf;
  try {
    const ctx = new OfflineAudioContext(1, 1, RATE);
    buf = await ctx.decodeAudioData(await file.arrayBuffer()); // resampled to RATE
  } catch { return []; }
  const n = Math.min(buf.length, MAX_SECONDS * RATE), mono = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / buf.numberOfChannels; }
  const out = [];
  for (let at = 0; at < n; at += CHUNK * RATE) out.push({ at: at / RATE, audio: wav(mono.subarray(at, at + CHUNK * RATE)) });
  return out;
}

function wav(samples) {
  const b = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (o, s) => [...s].forEach((ch, i) => b.setUint8(o + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true);
  b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); text(36, 'data'); b.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  const bytes = new Uint8Array(b.buffer); let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
