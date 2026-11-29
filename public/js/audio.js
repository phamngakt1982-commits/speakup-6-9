// Ghi âm, đọc câu hỏi, tiếng "tút", và chuyển mọi file âm thanh / video về WAV mono
// (16 kHz; bài dài trên 7 phút tự hạ xuống 8 kHz để vừa giới hạn gửi lên Gemini).

const LONG_SEC = 420;
const rateFor = (sec) => (sec > LONG_SEC ? 8000 : 16000);

// ------------------------------------------------------------------ ghi âm
export class Recorder {
  constructor(onTick, stream) { this.onTick = onTick; this.chunks = []; this.timer = null; this.sec = 0; this.shared = stream || null; }
  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Trình duyệt này không hỗ trợ ghi âm. Em dùng Chrome hoặc tải file lên nhé.');
    this.stream = this.shared || await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = []; this.sec = 0;
    this.mr = new MediaRecorder(this.stream);
    this.mr.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data); };
    this.mr.start(250);
    this.timer = setInterval(() => { this.sec++; this.onTick && this.onTick(this.sec); }, 1000);
  }
  stop() {
    return new Promise(res => {
      clearInterval(this.timer);
      if (!this.mr || this.mr.state === 'inactive') return res(new Blob(this.chunks, { type: 'audio/webm' }));
      this.mr.onstop = () => { if (!this.shared) this.stream.getTracks().forEach(t => t.stop()); res(new Blob(this.chunks, { type: this.mr.mimeType || 'audio/webm' })); };
      this.mr.stop();
    });
  }
}
export async function openMic() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Trình duyệt này không hỗ trợ ghi âm. Em dùng Chrome trên máy tính hoặc điện thoại nhé.');
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
}

// ------------------------------------------------------------------ giải mã & chuyển WAV
async function decode(blob) {
  const buf = await blob.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try { return await ctx.decodeAudioData(buf.slice(0)); }
  catch { throw new Error('Không đọc được âm thanh của file này. Em thử file mp4, mp3, m4a hoặc wav nhé.'); }
  finally { ctx.close(); }
}
async function resample(decoded, rate) {
  const len = Math.max(1, Math.ceil(decoded.duration * rate));
  const off = new OfflineAudioContext(1, len, rate);
  const src = off.createBufferSource();
  src.buffer = decoded; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}
function loudness(data) {
  let sum = 0, n = 0; for (let i = 0; i < data.length; i += 16) { sum += data[i] * data[i]; n++; }
  return Math.sqrt(sum / (n || 1));
}

// 1 file (ghi âm hoặc video/âm thanh tải lên) → WAV
export async function toWav16k(blob) {
  const decoded = await decode(blob);
  const rate = rateFor(decoded.duration);
  const data = await resample(decoded, rate);
  return { wav: encodeWav(data, rate), duration: decoded.duration, rms: loudness(data), rate };
}

// Nhiều đoạn trả lời → 1 file WAV (chèn 1 giây im lặng giữa các câu) + mốc thời gian từng câu
export async function mergeToWav(blobs, gapSec = 1) {
  const decoded = [];
  for (const b of blobs) { try { decoded.push(await decode(b)); } catch { decoded.push(null); } }
  const total = decoded.reduce((a, d) => a + (d ? d.duration : 0) + gapSec, 0);
  const rate = rateFor(total);
  const parts = []; const marks = []; let t = 0;
  for (const d of decoded) {
    const data = d ? await resample(d, rate) : new Float32Array(0);
    const len = data.length / rate;
    marks.push({ start: Math.round(t), end: Math.round(t + len), length: Math.round(len), rms: loudness(data) });
    parts.push(data, new Float32Array(Math.round(gapSec * rate)));
    t += len + gapSec;
  }
  const all = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0; parts.forEach(p => { all.set(p, o); o += p.length; });
  return { wav: encodeWav(all, rate), duration: all.length / rate, rms: loudness(all), rate, marks };
}

function encodeWav(samples, rate) {
  const b = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([b], { type: 'audio/wav' });
}

export function blobToBase64(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
}

// ------------------------------------------------------------------ giọng đọc tiếng Anh
let voice = null;
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices();
    voice = vs.find(v => /en-GB/i.test(v.lang) && /Google|Natural|Online/i.test(v.name))
      || vs.find(v => /en-US/i.test(v.lang) && /Google|Natural|Online/i.test(v.name))
      || vs.find(v => /^en-GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
  } catch { voice = null; }
}
try { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; } catch { /* bỏ qua */ }

const sentences = (text) => String(text).match(/[^.!?]+[.!?]*\s*/g)?.map(s => s.trim()).filter(Boolean) || [String(text)];
export const splitSentences = sentences;

// Đọc 1 đoạn văn (chia câu để Chrome không tự ngắt đoạn dài). Trả về promise khi đọc xong.
export function speakAsync(text, { rate = 0.9, onSentence } = {}) {
  return new Promise((resolve) => {
    try {
      speechSynthesis.cancel();
      const list = sentences(text);
      let done = false; let i = 0;
      const finish = () => { if (!done) { done = true; clearTimeout(guard); resolve(); } };
      const words = String(text).split(/\s+/).length;
      const guard = setTimeout(finish, (words / (2.3 * rate)) * 1000 + 4000);
      list.forEach((s, idx) => {
        const u = new SpeechSynthesisUtterance(s);
        u.lang = voice?.lang || 'en-GB'; if (voice) u.voice = voice; u.rate = rate;
        u.onstart = () => { i = idx; onSentence && onSentence(idx); };
        if (idx === list.length - 1) { u.onend = finish; u.onerror = finish; }
        speechSynthesis.speak(u);
      });
      void i;
    } catch { resolve(); }
  });
}
export function stopSpeaking() { try { speechSynthesis.cancel(); } catch { /* bỏ qua */ } }
export function speak(text) { speakAsync(text); }

// Phát câu hỏi: ưu tiên file mp3 cô đặt trong public/audio/, không có thì máy đọc.
export function playPrompt(key, text) {
  return new Promise((resolve) => {
    if (!key) return speakAsync(text).then(resolve);
    const a = new Audio(`audio/${key}.mp3`);
    let started = false;
    a.oncanplaythrough = () => { if (!started) { started = true; a.play().catch(() => speakAsync(text).then(resolve)); } };
    a.onended = () => resolve();
    a.onerror = () => { if (!started) { started = true; speakAsync(text).then(resolve); } };
    setTimeout(() => { if (!started) { started = true; a.src = ''; speakAsync(text).then(resolve); } }, 2500);
  });
}

// 1 tiếng "tút" dài báo hết giờ
export function longBeep(sec = 0.9) {
  return new Promise((resolve) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(); const g = ctx.createGain(); const s = ctx.currentTime + 0.05;
      o.type = 'square'; o.frequency.value = 660;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.25, s + 0.03);
      g.gain.setValueAtTime(0.25, s + sec - 0.08); g.gain.exponentialRampToValueAtTime(0.0001, s + sec);
      o.connect(g).connect(ctx.destination); o.start(s); o.stop(s + sec + 0.05);
      setTimeout(() => { ctx.close(); resolve(); }, sec * 1000 + 200);
    } catch { resolve(); }
  });
}

// Nhạc chúc mừng ngắn khi hoàn thành bài thi
export function fanfare() {
  return new Promise((resolve) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const notes = [523, 659, 784, 1047, 784, 1047];
      const t0 = ctx.currentTime + 0.05;
      notes.forEach((f, i) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        const s = t0 + i * 0.16; const d = i === notes.length - 1 ? 0.6 : 0.15;
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.3, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
        o.connect(g).connect(ctx.destination); o.start(s); o.stop(s + d + 0.05);
      });
      setTimeout(() => { ctx.close(); resolve(); }, notes.length * 160 + 700);
    } catch { resolve(); }
  });
}

// 3 tiếng "tút" trước khi trả lời
export function beeps(n = 3) {
  return new Promise((resolve) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      const t0 = ctx.currentTime + 0.05;
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = i === n - 1 ? 1175 : 880;
        const s = t0 + i * 0.55;
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.35, s + 0.02);
        g.gain.setValueAtTime(0.35, s + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.26);
        o.connect(g).connect(ctx.destination); o.start(s); o.stop(s + 0.3);
      }
      setTimeout(() => { ctx.close(); resolve(); }, n * 550 + 250);
    } catch { resolve(); }
  });
}
