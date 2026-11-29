// Tạo giọng đọc thật cho câu hỏi bằng Gemini TTS → public/audio/<key>.mp3
// Chạy:  node tools/make-audio.mjs            (đề Speaking Test trước, rồi các Unit)
//        node tools/make-audio.mjs tests      (chỉ đề Speaking Test)
//        node tools/make-audio.mjs units      (chỉ câu hỏi các Unit)
// Cần biến môi trường GEMINI_KEY và ffmpeg. File đã có sẽ được bỏ qua, nên chạy lại bao nhiêu lần cũng được
// (gói miễn phí giới hạn số lượt mỗi ngày – hết lượt thì mai chạy tiếp).
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'audio');
const { SPEAKING_TESTS, TEST_SAY, testSteps } = await import('../public/js/tests.js');
const { TOPICS, EXTRA_INTRO, examSteps } = await import('../public/js/topics.js');

// Khoá: lấy từ biến GEMINI_KEY, nếu không có thì đọc khoá cô đã lưu trong Cài đặt của app (Firebase)
async function keyFromApp() {
  const { FIREBASE_CONFIG: fc } = await import('../public/js/config.js');
  if (!fc.apiKey) return '';
  const a = await (await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${fc.apiKey}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true })
  })).json();
  if (!a.idToken) return '';
  const d = await (await fetch(`https://firestore.googleapis.com/v1/projects/${fc.projectId}/databases/(default)/documents/settings/app`, {
    headers: { Authorization: `Bearer ${a.idToken}` }
  })).json();
  return d.fields?.geminiKey?.stringValue || '';
}
const KEY = process.env.GEMINI_KEY || await keyFromApp();
if (!KEY) { console.error('Chưa có khoá Gemini: cô dán khoá vào Cài đặt của app (hoặc đặt biến GEMINI_KEY).'); process.exit(1); }
const VOICE = process.env.VOICE || 'Kore';
const API = 'https://generativelanguage.googleapis.com/v1beta';
const only = process.argv[2] || 'all';

// ---- danh sách câu cần đọc (giống hệt câu app đọc khi thi)
const items = new Map();
const add = (key, text) => { if (key && !items.has(key)) items.set(key, text); };
if (only !== 'units') {
  add('test-part1', TEST_SAY.part1); add('test-part2', TEST_SAY.part2); add('test-talk', TEST_SAY.talk);
  add('test-part3', TEST_SAY.part3); add('test-end', TEST_SAY.end);
  for (const t of SPEAKING_TESTS) for (const tp of t.topics) for (const st of testSteps(t, tp.key)) {
    if (st.part !== 2) add(st.audioKey, `Question ${st.no}. ${st.text}`);
  }
}
if (only !== 'tests') {
  add('extra', EXTRA_INTRO);
  for (const t of TOPICS) for (const st of examSteps(t)) {
    add(st.audioKey, st.part === 'topic' ? `Question 4. ${st.text} You should talk about: ${st.points.join(' ')}` : `Question ${st.no}. ${st.text}`);
  }
}

// ---- chọn mô hình TTS mới nhất mà khoá dùng được
const lm = await (await fetch(`${API}/models?pageSize=200`, { headers: { 'x-goog-api-key': KEY } })).json();
if (lm.error) { console.error('Khoá lỗi:', lm.error.message); process.exit(1); }
const tts = (lm.models || []).map(m => m.name.replace('models/', '')).filter(n => /tts/.test(n))
  .sort((a, b) => (/flash/.test(b) - /flash/.test(a)) || b.localeCompare(a));
const MODELS = process.env.TTS_MODEL ? [process.env.TTS_MODEL] : tts; // hết lượt mô hình này thì sang mô hình sau
let MODEL = MODELS[0];
if (!MODEL) { console.error('Khoá này chưa dùng được mô hình đọc (TTS) của Gemini.'); process.exit(1); }

mkdirSync(OUT, { recursive: true });
const todo = [...items].filter(([k]) => !existsSync(join(OUT, k + '.mp3')));
console.log(`Mô hình ${MODEL}, giọng ${VOICE}. Cần tạo ${todo.length}/${items.size} file.`);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// So bản nghe lại với câu gốc (dùng mô hình Flash Lite – gói miễn phí nhiều lượt)
const NUM = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' };
const norm = (t) => String(t).toLowerCase().replace(/\d+/g, d => NUM[d] || d).replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter(Boolean);
const CHECKER = (lm.models || []).map(m => m.name.replace('models/', '')).filter(n => /^gemini-[\d.]+-flash-lite$/.test(n)).sort().reverse()[0];
async function checkAudio(file, text) {
  if (!CHECKER) return '';
  try {
    const r = await fetch(`${API}/models/${CHECKER}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(60000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: 'Transcribe this audio exactly, word for word. Output only the words.' }, { inline_data: { mime_type: 'audio/mp3', data: readFileSync(file).toString('base64') } }] }], generationConfig: { temperature: 0 } })
    });
    const j = await r.json(); if (!r.ok) return '';
    const heard = norm(j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join(' ') || '');
    const want = norm(text); const W = new Set(want); const H = new Set(heard);
    const extra = heard.filter(w => !W.has(w)).length; const missing = want.filter(w => !H.has(w)).length;
    if (extra > Math.max(2, want.length * 0.25)) return 'thừa chữ';
    if (missing > Math.max(2, want.length * 0.25)) return 'thiếu chữ';
    return '';
  } catch { return ''; }
}

let made = 0;
for (const [key, text] of todo) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${API}/models/${MODEL}:generateContent`, {
      method: 'POST', signal: AbortSignal.timeout(90000), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICE } } } }
      })
    }).catch(() => ({ ok: false, status: 503, json: async () => ({ error: { message: 'hết thời gian chờ' } }) }));
    const j = await res.json().catch(() => ({}));
    if (res.ok) {
      const part = j.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
      if (!part) { console.warn('  bỏ qua (không có âm thanh):', key); break; }
      const pcm = Buffer.from(part.inlineData.data, 'base64');
      const rate = (part.inlineData.mimeType.match(/rate=(\d+)/) || [])[1] || '24000';
      // file dài bất thường = Gemini đọc cả câu dặn → đọc lại (lần sau chỉ gửi đúng câu hỏi)
      const sec = pcm.length / 2 / Number(rate); const words = text.split(/\s+/).length;
      if (sec > words * 0.9 + 3 && attempt < 5) { console.log(`  … ${key} dài bất thường (${sec.toFixed(1)}s), đọc lại`); continue; }
      const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', rate, '-ac', '1', '-i', 'pipe:0',
        '-af', 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.2',
        '-ac', '1', '-b:a', '64k', join(OUT, key + '.mp3')], { input: pcm });
      if (ff.status !== 0) { console.error('ffmpeg lỗi:', String(ff.stderr)); process.exit(1); }
      // nghe lại bằng Gemini: đọc thừa / thiếu chữ thì xoá và đọc lại
      const bad = await checkAudio(join(OUT, key + '.mp3'), text);
      if (bad && attempt < 5) { console.log(`  … ${key} đọc chưa đúng (${bad}), đọc lại`); rmSync(join(OUT, key + '.mp3'), { force: true }); continue; }
      made++; console.log(`  ✓ ${key}  (${made}/${todo.length})`);
      break;
    }
    const msg = j.error?.message || String(res.status);
    if (res.status === 429 && /per ?day|PerDay/i.test(msg + JSON.stringify(j.error?.details || ''))) {
      MODELS.shift();
      if (MODELS.length) { MODEL = MODELS[0]; console.log(`  … hết lượt trong ngày, chuyển sang ${MODEL}`); continue; }
      console.log(`\nĐã hết lượt miễn phí trong ngày sau ${made} file. Mai chạy lại lệnh này để làm tiếp.`); process.exit(0);
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      const wait = Number(((j.error?.details || []).find(d => d.retryDelay)?.retryDelay || '').replace('s', '')) || 20 * (attempt + 1);
      console.log(`  … Gemini bận (${res.status}), đợi ${wait}s`); await sleep(wait * 1000); continue;
    }
    console.error(`Lỗi ở ${key}: ${msg}`); process.exit(1);
  }
}
console.log(`Xong: tạo thêm ${made} file trong public/audio/.`);
