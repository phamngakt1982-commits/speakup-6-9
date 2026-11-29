import { store, USE_FIREBASE } from './store.js';
import { APP_INFO } from './config.js';
import { TOPICS, GRADES, EXAM_TIME, EXTRA_INTRO, topicsOf, topicById, examSteps } from './topics.js';
import { SPEAKING_TESTS, TEST_TIME, TEST_SAY, testsOf, testById, isTestId, testSteps } from './tests.js';
import { Recorder, openMic, toWav16k, mergeToWav, speak, speakAsync, stopSpeaking, playPrompt, beeps, longBeep, fanfare, splitSentences } from './audio.js';
import { scoreSpeech, scoreAISpeaking, checkGeminiKey, CRITERIA, CRITERIA10, band, band10 } from './scorer.js';

// ------------------------------------------------------------------ tiện ích
const $ = (s, el = document) => el.querySelector(s);
const root = () => $('#app');
const h = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => (Math.round(Number(n || 0) * 100) / 100).toString().replace('.', ',');
const dt = (t) => t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
const mmss = (x) => `${String(Math.floor(Math.max(0, x) / 60)).padStart(2, '0')}:${String(Math.max(0, x) % 60).padStart(2, '0')}`;
const go = (hash) => { location.hash = hash; };
function toast(msg, type = '') {
  const t = document.createElement('div'); t.className = 'toast ' + type; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3800);
}
const SESSION = 'speakup_session';
const getSession = () => { try { return JSON.parse(sessionStorage.getItem(SESSION)); } catch { return null; } };
const setSession = (s) => { try { s ? sessionStorage.setItem(SESSION, JSON.stringify(s)) : sessionStorage.removeItem(SESSION); } catch { /* bỏ qua */ } };
// Chủ đề của bài nộp cũ không còn trong danh sách → hiển thị tạm, không làm hỏng trang
const topicOr = (id, grade) => topicById(id) || { id, grade: Number(grade) || 6, no: '?', unit: '', icon: '❔', title: '(chủ đề cũ)', vi: '', warmup: [], points: [], extra: [], prompt: '', vocab: [], grammar: '', starter: '' };
const KIND = { exam: '🎧 Bài thi nói', upload: '📤 Nộp video/ghi âm', test: '🎤 Speaking Test' };
const PART_NAMES = { 1: 'Introduction', 2: 'Topic', 3: 'Discussion' };
const subLink = (topicId, assignId) => isTestId(topicId) ? `#/s/test/${topicId}${assignId ? `?a=${assignId}` : ''}` : `#/s/topic/${topicId}?tab=exam${assignId ? `&a=${assignId}` : ''}`;
const kindOf = (sub) => KIND[sub.kind] || '📤 Nộp ghi âm';

// Việc cần dọn khi rời trang (tắt micro, dừng đọc…)
let cleanup = null;
const onLeave = (fn) => { cleanup = fn; };

// Điểm chính thức = điểm GV đã duyệt (nếu có), không thì điểm AI.
function official(sub) {
  if (sub.approved && sub.teacherScores) {
    const total = CRITERIA.reduce((a, c) => a + Number(sub.teacherScores[c.key] || 0), 0);
    return { scores: sub.teacherScores, total, byTeacher: true };
  }
  return { scores: sub.result?.scores || {}, total: sub.result?.total_2 || 0, byTeacher: false };
}

// ------------------------------------------------------------------ khung trang
function layout(inner, { nav = publicNav(), cover = 'slim' } = {}) {
  const s = getSession();
  const who = s ? (s.role === 'teacher' ? `👩‍🏫 Giáo viên${s.email ? `<small>${h(s.email)}</small>` : ''}` : `🧑‍🎓 ${h(s.name)}<small>Lớp ${h(s.className)}</small>`) : '';
  const here = location.hash.split('?')[0] || '#/';
  const navHtml = nav.replace(/href="([^"]+)"/g, (m, href) => `${m}${here === href || (href !== '#/' && here.startsWith(href)) ? ' class="on"' : ''}`);
  root().innerHTML = `
  <aside class="side">
    <a class="brand" href="#/"><b>${h(APP_INFO.brand)}</b><span>${h(APP_INFO.appName)}</span><small>${h(APP_INFO.tagline)}</small></a>
    <nav>${navHtml}</nav>
    ${s ? `<div class="who">${who}<button class="out" data-act="logout">⎋ Đăng xuất</button></div>` : ''}
  </aside>
  <div class="colw">
    <header class="cover ${cover}">
      <a href="#/" aria-label="Trang đầu"><img src="img/banner.webp" alt="${h(APP_INFO.brand)} – ${h(APP_INFO.appName)}: Luyện nói Tiếng Anh Global Success"></a>
    </header>
    ${USE_FIREBASE ? '' : '<div class="demo-bar">🧪 CHẾ ĐỘ THỬ: dữ liệu chỉ lưu trên máy này. Cô điền cấu hình Firebase (file js/config.js) để cả trường dùng chung.</div>'}
    <main>${inner}</main>
    <footer class="foot"><div class="foot-in">
      <div class="foot-brand"><b>${h(APP_INFO.brand)} · ${h(APP_INFO.appName)}</b><span>${h(APP_INFO.schoolName)}</span></div>
      <div class="foot-links"><span class="fl"><span class="fi">📘</span><span><small>Bám sách</small><b>Global Success 6–9</b></span></span>
      <span class="fl"><span class="fi">🏅</span><span><small>Chấm theo</small><b>CEFR · tổng 2 điểm</b></span></span>
      <span class="fl"><span class="fi">🤖</span><span><small>AI Speaking</small><b>Thang 10 · chuẩn bản ngữ</b></span></span></div>
    </div></footer>
  </div>`;
}
const publicNav = () => `<a href="#/">🏠 Trang chủ</a><a href="#/s/login">🧑‍🎓 Học sinh</a><a href="#/t/login">👩‍🏫 Giáo viên</a>`;
const studentNav = () => `<a href="#/s/home">📚 12 Unit luyện nói</a><a href="#/s/tests">🎤 Speaking Test</a><a href="#/s/scores">📊 HS xem điểm</a>`;
const teacherNav = () => `<a href="#/t/scores">📋 GV xem điểm</a><a href="#/t/assign">📌 Giao bài</a><a href="#/t/classes">🏫 Lớp & HS</a><a href="#/t/stats">📈 Thống kê</a><a href="#/t/settings">⚙️ Cài đặt</a>`;

// ------------------------------------------------------------------ xử lí click chung
const actions = {};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el.dataset.arg, el, e); }
});
actions.logout = async () => { await store.logout(); setSession(null); go('#/'); };
actions.speak = (arg) => speak(arg);

// ================================================================== TRANG CHÀO
function pageWelcome() {
  layout(`
  <section class="capt">
    <div><h1>Luyện nói Tiếng Anh lớp 6 – 9</h1>
    <p>12 Unit mỗi khối theo SGK Global Success · Bài thi nói theo lượt có câu hỏi đọc sẵn · Chấm theo khung CEFR, tối đa <b>2 điểm</b> · AI Speaking chấm thang <b>10</b> theo chuẩn bản ngữ</p></div>
    <div class="chips"><span>🎧 Bài thi nói</span><span>📤 Nộp video</span><span>🤖 AI Speaking</span></div>
  </section>
  <div class="choose">
    <a class="big-btn student" href="#/s/login"><i>🧑‍🎓</i><span>Em là Học sinh</span><small>Thi nói · Nộp video · AI Speaking · Xem điểm</small></a>
    <a class="big-btn teacher" href="#/t/login"><i>👩‍🏫</i><span>Giáo viên</span><small>Giao bài · Xem & duyệt điểm · Thống kê</small></a>
  </div>
  <div class="stats">${[6, 7, 8, 9].map(g => `<div class="stat"><b>Lớp ${g}</b><span>12 Unit · mục tiêu ${GRADES[g].target}</span></div>`).join('')}</div>`, { cover: 'full' });
}

// ================================================================== ĐĂNG NHẬP
function pageStudentLogin() {
  layout(`
  <section class="card narrow">
    <h2>🧑‍🎓 Đăng nhập học sinh</h2>
    <p class="muted">Nhập <b>mã học sinh</b> cô giáo đã phát cho em.</p>
    <form id="f"><label>Mã học sinh<input name="code" required autocomplete="off" placeholder="Ví dụ: 9A1-07-KM" style="text-transform:uppercase"></label>
    <button class="btn primary">Vào học</button></form>
  </section>`);
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const s = await store.studentLogin(e.target.code.value);
      setSession(s); toast(`Chào ${s.name}!`, 'ok'); go('#/s/home');
    } catch (err) { toast(err.message, 'err'); }
  };
}

function pageTeacherLogin() {
  layout(`
  <section class="card narrow">
    <h2>👩‍🏫 Đăng nhập giáo viên</h2>
    ${USE_FIREBASE
      ? `<p class="muted" id="tMsg">Nhập email đã được cấp quyền và mật khẩu 6 số của cô.</p>
         <form id="f">
           <label>Email<input name="email" type="email" required autocomplete="username" placeholder="tenco@gmail.com"></label>
           <label>Mật khẩu (6 chữ số)<input name="pass" type="password" required inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="current-password" placeholder="••••••"></label>
           <label id="pass2Row" hidden>Nhập lại mật khẩu<input name="pass2" type="password" inputmode="numeric" pattern="\\d{6}" maxlength="6" autocomplete="new-password" placeholder="••••••"></label>
           <button class="btn primary" id="tGo">Đăng nhập</button>
         </form>
         <div class="row between">
           <button class="link" id="tMode">Lần đầu vào app? Tạo mật khẩu</button>
           <button class="link" id="tForgot">Quên mật khẩu?</button>
         </div>
         <p class="muted"><button class="link" id="g">Hoặc đăng nhập bằng Google</button></p>`
      : `<p class="muted">Chế độ thử: mã PIN mặc định là <b>1234</b> (đổi trong mục Cài đặt).</p>
         <form id="f"><label>Mã PIN<input name="pin" type="password" required inputmode="numeric"></label><button class="btn primary">Đăng nhập</button></form>`}
  </section>`);
  const done = (t) => { setSession(t); toast(`Chào cô ${t.name}!`, 'ok'); go('#/t/scores'); };
  if (!USE_FIREBASE) {
    $('#f').onsubmit = async (e) => { e.preventDefault(); try { done(await store.teacherLogin(e.target.pin.value)); } catch (err) { toast(err.message, 'err'); } };
    return;
  }
  let register = false;
  const f = $('#f');
  $('#tMode').onclick = () => {
    register = !register;
    $('#pass2Row').hidden = !register; f.pass2.required = register;
    f.pass.autocomplete = register ? 'new-password' : 'current-password';
    $('#tGo').textContent = register ? 'Tạo mật khẩu & vào app' : 'Đăng nhập';
    $('#tMode').textContent = register ? '← Đã có mật khẩu? Đăng nhập' : 'Lần đầu vào app? Tạo mật khẩu';
    $('#tMsg').innerHTML = register
      ? 'Lần đầu vào app: nhập email đã được cấp quyền và <b>tự đặt mật khẩu gồm 6 chữ số</b>.'
      : 'Nhập email đã được cấp quyền và mật khẩu 6 số của cô.';
  };
  $('#tForgot').onclick = async () => {
    const email = f.email.value.trim();
    if (!email) return toast('Cô nhập email trước, rồi bấm "Quên mật khẩu?".', 'err');
    try { await store.teacherResetPassword(email); toast('Đã gửi thư đặt lại mật khẩu tới ' + email + '. Cô mở hộp thư (cả mục Thư rác) để đặt mật khẩu mới.', 'ok'); }
    catch (err) { toast(err.message, 'err'); }
  };
  $('#g').onclick = async () => { try { done(await store.teacherGoogleLogin()); } catch (err) { toast(err.message, 'err'); } };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const email = f.email.value.trim(), pass = f.pass.value.trim();
    if (!/^\d{6}$/.test(pass)) return toast('Mật khẩu phải gồm đúng 6 chữ số.', 'err');
    if (register && pass !== f.pass2.value.trim()) return toast('Hai lần nhập mật khẩu không giống nhau.', 'err');
    const btn = $('#tGo'); btn.disabled = true;
    try { done(register ? await store.teacherRegister(email, pass) : await store.teacherLogin(email, pass)); }
    catch (err) { toast(err.message, 'err'); }
    finally { btn.disabled = false; }
  };
}

// ------------------------------------------------------------------ lịch sử AI Speaking (lưu trên máy HS)
function getAI(code) { try { return JSON.parse(localStorage.getItem('speakup_ai_' + code)) || []; } catch { return []; } }
function addAI(code, item) { try { const l = getAI(code); l.unshift(item); localStorage.setItem('speakup_ai_' + code, JSON.stringify(l.slice(0, 80))); } catch { /* bỏ qua */ } }

// ================================================================== HỌC SINH: TRANG CHỦ
async function pageStudentHome() {
  const s = getSession();
  const g = GRADES[s.grade];
  const [subs, assigns] = await Promise.all([store.listSubmissions({ studentId: s.code }), store.listAssignments(s.classId)]);
  const best = {}; subs.forEach(x => { const t = official(x).total; best[x.topicId] = Math.max(best[x.topicId] ?? 0, t); });
  const ai = {}; getAI(s.code).forEach(p => { ai[p.topicId] = Math.max(ai[p.topicId] ?? 0, p.total); });
  const aHtml = assigns.length ? assigns.map(a => {
    const t = topicOr(a.topicId, s.grade); const mine = subs.filter(x => x.assignmentId === a.id);
    const late = a.due && Date.now() > new Date(a.due + 'T23:59:59').getTime();
    return `<a class="assign ${mine.length ? 'done' : ''}" href="${subLink(t.id, a.id)}">
      <b>${t.icon} ${h(t.unit)} · ${h(t.title)}</b><span>Hạn nộp: ${a.due ? new Date(a.due).toLocaleDateString('vi-VN') : 'không giới hạn'} ${late ? '(đã hết hạn)' : ''}</span>
      <span>${mine.length ? `Đã nộp ${mine.length}/${a.maxAttempts} lần · Điểm cao nhất ${fmt(Math.max(...mine.map(m => official(m).total)))}/2` : `Chưa nộp · được nộp ${a.maxAttempts} lần`}</span></a>`;
  }).join('') : '<p class="muted">Hiện chưa có bài được giao.</p>';
  layout(`
  <section class="card">
    <h2>📌 Bài được giao</h2><div class="assign-list">${aHtml}</div>
  </section>
  <section class="card st-promo">
    <div><h2>🎤 Speaking Test – Lớp ${s.grade}</h2>
    <p class="muted">Bài thi nói 3 phần: <b>Part 1</b> Introduction · <b>Part 2</b> Topic (chọn 1 trong 2) · <b>Part 3</b> Discussion. Chấm theo thang <b>2 điểm</b>.</p></div>
    <a class="btn primary" href="#/s/tests">Vào phòng thi →</a>
  </section>
  <section>
    <h2 class="sec">Lớp ${s.grade} · 12 Unit luyện nói <span class="pill">Mục tiêu CEFR ${g.target}</span></h2>
    <p class="muted">Mỗi Unit có 3 phần: <b>🎧 Bài thi nói</b> theo lượt (6 câu, chấm /2) · <b>📤 Nộp video/ghi âm sẵn</b> (chấm /2) · <b>🤖 AI Speaking</b> tự luyện (chấm /10).</p>
    <div class="grid">${topicsOf(s.grade).map(t => `
      <a class="topic" href="#/s/topic/${t.id}" style="--c:${g.color}">
        <div class="ic">${t.icon}</div><div class="no">${t.no}</div>
        <h3>${h(t.title)}</h3><p>${h(t.vi)}</p>
        <div class="meta"><span>${h(t.unit)}</span>${best[t.id] !== undefined ? `<span class="pill ok">Đã nộp · ${fmt(best[t.id])}/2</span>` : '<span class="pill grey">Chưa nộp</span>'}${ai[t.id] !== undefined ? `<span class="pill">🤖 ${fmt(ai[t.id])}/10</span>` : ''}</div>
      </a>`).join('')}</div>
  </section>`, { nav: studentNav(), cover: 'full' });
}

// ================================================================== HỌC SINH: TRANG UNIT
async function pageTopic(id, params) {
  const s = getSession();
  const t = topicById(id);
  if (!t || t.grade !== Number(s.grade)) return go('#/s/home');
  const g = GRADES[t.grade];
  let tab = ['exam', 'upload', 'ai'].includes(params.get('tab')) ? params.get('tab') : 'exam';
  const assignId = params.get('a') || '';
  let assignment = null, used = 0;
  if (assignId) {
    assignment = (await store.listAssignments(s.classId)).find(a => a.id === assignId) || null;
    used = (await store.listSubmissions({ studentId: s.code })).filter(x => x.assignmentId === assignId).length;
  }
  const settings = await store.getSettings();
  const steps = examSteps(t);
  const attemptsLeft = () => assignment ? assignment.maxAttempts - used : Infinity;

  layout(`
  <a class="back" href="#/s/home">← Unit list</a>
  <section class="card topic-head" style="--c:${g.color}">
    <div class="ic big">${t.icon}</div>
    <div><div class="muted">Grade ${t.grade} · ${h(t.unit)} · Target ${g.target}</div>
    <h2>${h(t.title)}</h2><p>${h(t.vi)}</p></div>
  </section>
  <div class="tabs big-tabs">
    <button class="tab" data-act="tab" data-arg="exam">🎧 Speaking Test</button>
    <button class="tab" data-act="tab" data-arg="upload">📤 Submit a Video / Recording</button>
    <button class="tab" data-act="tab" data-arg="ai">🤖 AI Speaking</button>
  </div>
  <div class="two">
    <section class="card" id="info"></section>
    <section class="card" id="pane"></section>
  </div>
  <section id="result"></section>`, { nav: studentNav() });

  // ---------- cột trái: nội dung Unit
  const vocabHtml = `<h3>🔤 Useful vocabulary <small class="muted">(tap to listen)</small></h3>
      <div class="chips">${t.vocab.map(v => `<button class="chip" data-act="speak" data-arg="${h(v)}">🔊 ${h(v)}</button>`).join('')}</div>
      <h3>📐 Grammar to use</h3><p>${h(t.grammar)}</p>
      <h3>🚀 Sentence starter</h3><p class="starter">“${h(t.starter)}”</p>`;
  const examOutline = `<h3>📋 Test structure</h3>
      <ol class="parts">
        ${t.warmup.map((q, i) => `<li><b>Question ${i + 1}</b> · warm-up <span class="pill grey">max ${EXAM_TIME.warmup / 60} min</span><br>${h(q)}</li>`).join('')}
        <li><b>Question 4 · Topic talk</b> <span class="pill">max ${EXAM_TIME.topic / 60} min</span><br>${h(t.prompt)}<ul>${t.points.map(p => `<li>${h(p)}</li>`).join('')}</ul></li>
        <li class="extra-intro">🔔 “${h(EXTRA_INTRO)}”</li>
        ${t.extra.map((q, i) => `<li><b>Question ${5 + i}</b> · extra <span class="pill grey">max ${EXAM_TIME.extra / 60} min</span><br>${h(q)}</li>`).join('')}
      </ol>`;
  function renderInfo() {
    if (tab === 'ai') {
      $('#info').innerHTML = `<h3>📝 AI Speaking task</h3><p class="task">${h(t.prompt)}</p>
        <h3>❓ You should talk about</h3><ol>${t.points.map(q => `<li>${h(q)}</li>`).join('')}</ol>${vocabHtml}
        <p class="muted">⏱️ Try to speak for about ${g.minSec}–${g.maxSec * 2} seconds (max 5 minutes).</p>`;
    } else {
      $('#info').innerHTML = examOutline + vocabHtml;
    }
  }

  // ---------- chuyển tab
  function renderTab() {
    document.querySelectorAll('.big-tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.arg === tab));
    stopSpeaking();
    renderInfo();
    $('#result').innerHTML = '';
    if (tab === 'exam') renderExamIntro();
    else if (tab === 'upload') renderUpload();
    else renderAI();
  }
  actions.tab = (x) => {
    if (exam.running && !confirm('You are taking the test. Switching tabs will cancel it. Continue?')) return;
    stopExam(); tab = x; renderTab();
  };

  const quotaHtml = () => {
    if (!assignment) return '<p class="info warn">Your work will be marked right away and saved to your teacher\'s gradebook.</p>';
    const left = attemptsLeft();
    return `<p class="info warn">📌 Assignment: <b>${Math.max(left, 0)}</b>/${assignment.maxAttempts} attempts left. Your work will be marked right away and saved to your teacher's gradebook.</p>`;
  };

  // Lưu bài nộp + hiện kết quả
  async function saveAndShow(result, wav, kind, marks) {
    await store.addSubmission({
      studentId: s.code, studentName: s.name, classId: s.classId, className: s.className, grade: t.grade,
      topicId: t.id, assignmentId: assignId, kind, marks: marks || null, result, approved: false
    }, wav);
    used++;
    $('#result').innerHTML = resultHtml(result, t, {});
    $('#result').scrollIntoView({ behavior: 'smooth' });
  }

  // ======================= 🎧 BÀI THI NÓI THEO LƯỢT =======================
  const exam = { running: false, stream: null, finish: null, skip: null, aborted: false };
  function stopExam() {
    exam.aborted = true; exam.running = false;
    stopSpeaking();
    try { exam.finish && exam.finish(); } catch { /* bỏ qua */ }
    try { exam.skip && exam.skip(); } catch { /* bỏ qua */ }
    if (exam.stream) { exam.stream.getTracks().forEach(x => x.stop()); exam.stream = null; }
  }
  onLeave(() => { stopExam(); stopSpeaking(); });

  function renderExamIntro(msg = '') {
    const left = attemptsLeft();
    $('#pane').innerHTML = `
      <h3>🎧 Speaking Test</h3>
      <p>The app will <b>read each question aloud</b>. After <b>3 beeps</b>, start answering. Your answer is recorded automatically.</p>
      <ul class="rules">
        <li>Questions 1–3: warm-up questions · max <b>1.5 minutes</b> each</li>
        <li>Question 4: topic talk · max <b>5 minutes</b> (1 minute to prepare, you can skip it)</li>
        <li>The app says “<i>${h(EXTRA_INTRO)}</i>”, then Questions 5–6 · max <b>1 minute</b> each</li>
        <li>If you finish early, click <b>✅ Done</b> to go to the next question.</li>
      </ul>
      ${quotaHtml()}
      <label class="check"><input type="checkbox" id="hideText"> 👂 Listen only – hide the question text (like the real test)</label>
      ${msg}
      <button class="btn primary wide" data-act="examStart" ${left <= 0 ? 'disabled' : ''}>🎙️ Start the test</button>
      ${left <= 0 ? '<p class="info err">You have used all your attempts for this task.</p>' : ''}
      <p class="muted">Use headphones so the microphone does not pick up the questions. Allow the browser to use your microphone when asked.</p>`;
  }

  function stageHtml(i, step, hide) {
    return `
      <div class="exam-stage">
        <div class="exam-steps">${steps.map((x, k) => `<span class="${k < i ? 'done' : k === i ? 'cur' : ''}">${x.no}</span>`).join('')}</div>
        <div class="q-card part-${step.part}">
          <div class="q-no">${h(step.label)}</div>
          ${hide ? '<p class="q-text muted">👂 Listen to the question…</p>' : `<p class="q-text">${h(step.text)}</p>${step.points ? `<ul>${step.points.map(p => `<li>${h(p)}</li>`).join('')}</ul>` : ''}`}
        </div>
        <div class="exam-status" id="exSt"></div>
        <div class="countdown" id="exCd" hidden><b id="exT">${mmss(step.max)}</b><div class="bar"><i id="exBar"></i></div><small>Time left to answer · max ${mmss(step.max)}</small></div>
        <div class="row">
          <button class="btn primary" data-act="examNext" id="exNext" hidden>✅ Done – next question</button>
          <button class="btn" data-act="examSkipPrep" id="exSkip" hidden>⏭️ Skip preparation</button>
          <button class="btn danger" data-act="examStop">✖ Stop the test</button>
        </div>
      </div>`;
  }
  const status = (html) => { const el = $('#exSt'); if (el) el.innerHTML = html; };

  function waitPrep(sec) {
    return new Promise((res) => {
      let left = sec; const btn = $('#exSkip'); btn.hidden = false;
      status(`⏳ Prepare your ideas: <b id="prepT">${left}</b> seconds left`);
      const iv = setInterval(() => { left--; const el = $('#prepT'); if (el) el.textContent = left; if (left <= 0) end(); }, 1000);
      const end = () => { clearInterval(iv); exam.skip = null; if ($('#exSkip')) $('#exSkip').hidden = true; res(); };
      exam.skip = end;
    });
  }
  function recordAnswer(step) {
    return new Promise((resolve, reject) => {
      let finished = false;
      const rec = new Recorder((sec) => {
        const left = step.max - sec;
        if ($('#exT')) $('#exT').textContent = mmss(left);
        if ($('#exBar')) $('#exBar').style.width = `${Math.min(100, sec / step.max * 100)}%`;
        if ($('#exCd')) $('#exCd').classList.toggle('low', left <= 10);
        if (sec >= step.max) done();
      }, exam.stream);
      const done = async () => { if (finished) return; finished = true; exam.finish = null; resolve(await rec.stop()); };
      exam.finish = done;
      rec.start().then(() => {
        const cd = $('#exCd'); if (cd) cd.hidden = false;
        const nb = $('#exNext'); if (nb) nb.hidden = false;
        status('🔴 <b>Recording</b> – start answering now!');
      }).catch(reject);
    });
  }

  actions.examStart = async () => {
    const hide = $('#hideText')?.checked;
    try { exam.stream = await openMic(); }
    catch { return renderExamIntro('<p class="info err">Cannot open the microphone. Click the 🔒 icon in the address bar → allow Microphone, then try again.</p>'); }
    exam.running = true; exam.aborted = false;
    const blobs = [];
    try {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        if (step.part === 'extra' && steps[i - 1]?.part === 'topic') {
          $('#pane').innerHTML = stageHtml(i, { ...step, label: '🔔 Extra questions', text: EXTRA_INTRO, points: null }, false);
          status('🔊 Reading…');
          await playPrompt('extra', EXTRA_INTRO);
          if (exam.aborted) return;
        }
        $('#pane').innerHTML = stageHtml(i, step, hide);
        status('🔊 Reading the question… listen carefully');
        const spoken = step.part === 'topic'
          ? `Question 4. ${step.text} You should talk about: ${step.points.join(' ')}`
          : `Question ${step.no}. ${step.text}`;
        await playPrompt(step.audioKey, spoken);
        if (exam.aborted) return;
        if (step.part === 'topic') { await waitPrep(60); if (exam.aborted) return; }
        status('🔔 Get ready… answer after the 3rd beep');
        await beeps(3);
        if (exam.aborted) return;
        blobs.push(await recordAnswer(step));
        if (exam.aborted) return;
      }
    } catch (err) {
      if (exam.aborted) return;
      stopExam(); return renderExamIntro(`<p class="info err">${h(err.message || 'Recording error.')}</p>`);
    }
    exam.running = false;
    if (exam.stream) { exam.stream.getTracks().forEach(x => x.stop()); exam.stream = null; }
    $('#pane').innerHTML = '<h3>🎧 Speaking Test</h3><div class="loading"><span class="spin"></span> You have finished all 6 questions. Marking your test… (about 1–3 minutes, please do not close this page)</div>';
    let merged = null;
    const mark = async () => {
    try {
      if (!merged) merged = await mergeToWav(blobs);
      const ctx = { kind: 'exam', steps, marks: merged.marks };
      const result = await scoreSpeech({ ...merged, topic: t, settings, ctx });
      if (result.is_valid_answer === false) {
        return renderExamIntro(`<p class="info err">⚠️ Could not mark: ${h(result.invalid_reason_vi || 'Invalid answer.')} (This attempt is not counted.)</p>`);
      }
      await saveAndShow(result, merged.wav, 'exam', merged.marks);
      $('#pane').innerHTML = `<h3>🎧 Speaking Test</h3><p class="info ok">✅ Submitted and marked! Your score and feedback are below.</p>
        <p>🎧 Listen to your answers:</p><audio controls src="${URL.createObjectURL(merged.wav)}"></audio>
        <button class="btn" data-act="examAgain">🔁 Take the test again</button>`;
    } catch (err) {
      if (!merged) return renderExamIntro(`<p class="info err">${h(err.message)} Your test was not saved. Please try again.</p>`);
      exam.retry = () => { $('#pane').innerHTML = '<h3>🎧 Speaking Test</h3><div class="loading"><span class="spin"></span> Marking your test again…</div>'; mark(); };
      $('#pane').innerHTML = `<h3>🎧 Speaking Test</h3><p class="info err">${h(err.message)}</p>
        <p>Your recording is kept. Wait a moment, then press <b>Mark again</b> – you do not need to take the test again.</p>
        <p><audio controls src="${URL.createObjectURL(merged.wav)}"></audio></p>
        <div class="row"><button class="btn primary" data-act="examRetry">🔁 Mark again</button>
        <a class="btn" download="speaking-test.wav" href="${URL.createObjectURL(merged.wav)}">💾 Save my recording</a></div>`;
    }
    };
    await mark();
  };
  actions.examRetry = () => { exam.retry && exam.retry(); };
  actions.examNext = () => { exam.finish && exam.finish(); };
  actions.examSkipPrep = () => { exam.skip && exam.skip(); };
  actions.examStop = () => { if (confirm('Stop the test? Your answers will not be saved.')) { stopExam(); renderExamIntro('<p class="info warn">You stopped the test.</p>'); } };
  actions.examAgain = () => { $('#result').innerHTML = ''; renderExamIntro(); };

  // ======================= 📤 NỘP VIDEO / GHI ÂM SẴN =======================
  let upFile = null;
  function renderUpload() {
    upFile = null;
    $('#pane').innerHTML = `
      <h3>📤 Submit a video / recording</h3>
      <p>Record a video or audio of your speaking at home, then upload it. In your recording, you should:</p>
      <ul class="rules"><li>Answer the 3 warm-up questions</li><li>Give your topic talk (Question 4)</li><li>Answer the 2 extra questions</li></ul>
      ${quotaHtml()}
      <label class="upload">🎬 Choose a video or audio file (mp4, mov, mp3, m4a, wav… max 12 minutes)
        <input type="file" id="upf" accept="video/*,audio/*,.mp4,.mov,.m4a,.mp3,.wav,.ogg,.webm,.aac"></label>
      <div id="upPrev"></div>
      <button class="btn primary wide" id="upGo" data-act="upSubmit" disabled>📤 Submit</button>
      <div id="upSt"></div>`;
    if (attemptsLeft() <= 0) { $('#upSt').innerHTML = '<p class="info err">You have used all your attempts for this task.</p>'; }
    $('#upf').onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 300 * 1024 * 1024) { toast('File is too large (max 300 MB).', 'err'); e.target.value = ''; return; }
      upFile = f;
      const url = URL.createObjectURL(f);
      $('#upPrev').innerHTML = /^video\//.test(f.type) || /\.(mp4|mov|webm)$/i.test(f.name)
        ? `<p>🎬 ${h(f.name)}</p><video controls src="${url}" class="vid"></video>`
        : `<p>🎧 ${h(f.name)}</p><audio controls src="${url}"></audio>`;
      $('#upGo').disabled = attemptsLeft() <= 0;
    };
  }
  actions.upSubmit = async () => {
    if (!upFile) return;
    const btn = $('#upGo'); btn.disabled = true;
    const st = $('#upSt');
    st.innerHTML = '<div class="loading"><span class="spin"></span> Processing and marking your recording… (about 1–3 minutes, please do not close this page)</div>';
    try {
      const conv = await toWav16k(upFile);
      if (conv.duration > 725) throw new Error('Your recording is longer than 12 minutes. Please make it shorter.');
      const result = await scoreSpeech({ ...conv, topic: t, settings, ctx: { kind: 'upload' } });
      if (result.is_valid_answer === false) {
        st.innerHTML = `<p class="info err">⚠️ Could not mark: ${h(result.invalid_reason_vi || 'Invalid answer.')} (This attempt is not counted.)</p>`;
        btn.disabled = false; return;
      }
      await saveAndShow(result, conv.wav, 'upload');
      st.innerHTML = '<p class="info ok">✅ Submitted! Your score and feedback are below.</p>';
      btn.disabled = attemptsLeft() <= 0;
    } catch (err) {
      st.innerHTML = `<p class="info err">${h(err.message)}</p>`;
      btn.disabled = false;
    }
  };

  // ======================= 🤖 AI SPEAKING (thang 10) =======================
  let aiAudio = null, aiRec = null, shadowText = '';
  function renderAI() {
    aiAudio = null;
    const hist = getAI(s.code).filter(x => x.topicId === t.id).slice(0, 6);
    $('#pane').innerHTML = `
      <h3>🤖 AI Speaking – free practice</h3>
      <p class="info">Practise as many times as you like – this is <b>not saved to the gradebook</b>. AI marks you <b>out of 10 by native-speaker standards</b>, points out mistakes, suggests improvements and gives you a <b>model answer with audio</b> to listen to and practise again.</p>
      <div id="aiScript">${shadowText ? scriptHtml() : ''}</div>
      <div class="recbox">
        <button class="btn rec" id="aiRecBtn" data-act="aiRec">🎙️ ${shadowText ? 'Speak again with the model' : 'Start recording'}</button>
        <span class="timer" id="aiT">00:00</span>
      </div>
      <div class="or">or</div>
      <label class="upload">📁 Upload an audio / video file
        <input type="file" id="aiFile" accept="audio/*,video/*,.m4a,.mp3,.wav,.ogg,.webm,.aac,.mp4,.mov"></label>
      <div id="aiPrev"></div>
      <button class="btn primary wide" id="aiGo" data-act="aiScore" disabled>✨ AI marking & feedback (out of 10)</button>
      <div id="aiSt"></div>
      ${hist.length ? `<h3>📈 Recent practice</h3><div class="hist-list">${hist.map(x => `<span class="pill ${x.total >= 7.5 ? 'ok' : ''}">${dt(x.at)} · <b>${fmt(x.total)}/10</b>${x.shadow ? ' · with model' : ''}</span>`).join('')}</div>` : ''}`;
    $('#aiFile').onchange = (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 300 * 1024 * 1024) { toast('File is too large.', 'err'); return; } setAI(f, f.name); };
  }
  const scriptHtml = () => `<div class="script"><div class="row between"><b>📜 Model answer – read and speak along</b><button class="link" data-act="aiFree">✖ Speak freely instead</button></div><p>${h(shadowText)}</p></div>`;
  function setAI(blob, name) {
    aiAudio = { blob, name };
    $('#aiPrev').innerHTML = `<p>🎧 Listen again (${h(name)}):</p><audio controls src="${URL.createObjectURL(blob)}"></audio>`;
    $('#aiGo').disabled = false;
  }
  actions.aiRec = async () => {
    const btn = $('#aiRecBtn');
    if (!aiRec) {
      try {
        stopSpeaking();
        aiRec = new Recorder(sec => { $('#aiT') && ($('#aiT').textContent = mmss(sec)); if (sec >= 300) actions.aiRec(); });
        await aiRec.start();
        btn.textContent = '⏹️ Stop recording'; btn.classList.add('on');
      } catch (err) { aiRec = null; toast(err.message || 'Cannot open the microphone. Please allow the browser to use it.', 'err'); }
    } else {
      const blob = await aiRec.stop(); aiRec = null;
      btn.textContent = '🎙️ Record again'; btn.classList.remove('on');
      setAI(blob, 'your recording');
    }
  };
  actions.aiFree = () => { shadowText = ''; renderAI(); };
  actions.aiScore = async () => {
    if (!aiAudio) return;
    const btn = $('#aiGo'); btn.disabled = true;
    const st = $('#aiSt');
    st.innerHTML = '<div class="loading"><span class="spin"></span> AI is listening and giving feedback… (about 15–40 seconds)</div>';
    try {
      const conv = await toWav16k(aiAudio.blob);
      if (conv.duration > 305) throw new Error('Your speaking is longer than 5 minutes. Please keep it shorter.');
      const r = await scoreAISpeaking({ ...conv, topic: t, settings, shadowText });
      if (r.is_valid_answer === false) { st.innerHTML = `<p class="info err">⚠️ Could not mark: ${h(r.invalid_reason_vi || 'Invalid answer.')}</p>`; btn.disabled = false; return; }
      addAI(s.code, { topicId: t.id, at: Date.now(), total: r.total_10, shadow: !!shadowText });
      st.innerHTML = '<p class="info ok">Done! Your score, mistakes to fix and model answer are below.</p>';
      btn.disabled = false;
      lastAI = r;
      $('#result').innerHTML = result10Html(r);
      $('#result').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      st.innerHTML = `<p class="info err">${h(err.message)}</p>`;
      btn.disabled = false;
    }
  };
  let lastAI = null;
  actions.playModel = async () => {
    if (!lastAI) return;
    const rate = Number($('#mSpeed')?.value || 0.9);
    const spans = document.querySelectorAll('.model-text span');
    await speakAsync(lastAI.model_speech, { rate, onSentence: (i) => spans.forEach((sp, k) => sp.classList.toggle('on', k === i)) });
    spans.forEach(sp => sp.classList.remove('on'));
  };
  actions.stopModel = () => { stopSpeaking(); document.querySelectorAll('.model-text span').forEach(sp => sp.classList.remove('on')); };
  actions.shadow = () => {
    if (!lastAI) return;
    stopSpeaking();
    shadowText = lastAI.model_speech;
    renderAI();
    $('#pane').scrollIntoView({ behavior: 'smooth' });
    toast('Listen to the model, then click "Speak again with the model" to practise!', 'ok');
  };

  renderTab();
}

// ================================================================== HỌC SINH: DANH SÁCH SPEAKING TEST
async function pageTests() {
  const s = getSession();
  const g = GRADES[s.grade];
  const subs = await store.listSubmissions({ studentId: s.code });
  const best = {}; subs.filter(x => x.kind === 'test').forEach(x => { best[x.topicId] = Math.max(best[x.topicId] ?? 0, official(x).total); });
  layout(`
  <h2 class="sec">🎤 Speaking Test · Grade ${s.grade} <span class="pill">Target CEFR ${g.target}</span></h2>
  <section class="card">
    <h3>📋 Test format</h3>
    <ol class="parts">
      <li><b>Part 1 · Introduction</b> – answer ${2} questions about yourself <span class="pill grey">max ${TEST_TIME.intro / 60} min each</span></li>
      <li><b>Part 2 · Topic</b> – choose 1 of 2 topics, prepare for 1 minute, then talk <span class="pill">max ${TEST_TIME.topic / 60} min</span></li>
      <li><b>Part 3 · Discussion</b> – answer 3 questions about your topic <span class="pill grey">max ${TEST_TIME.extra / 60} min each</span></li>
    </ol>
    <p class="muted">The app reads every question. After <b>3 beeps</b>, start answering. Total score: <b>2 points</b>.</p>
  </section>
  <div class="grid">${testsOf(s.grade).map(t => `
    <a class="topic" href="#/s/test/${t.id}" style="--c:${g.color}">
      <div class="ic">🎤</div><div class="no">${t.no}</div>
      <h3>Speaking Test ${t.no}</h3><p>${h(t.term)} · ${h(t.units)}</p>
      <p class="muted">Topic A: ${h(t.topics[0].title)}<br>Topic B: ${h(t.topics[1].title)}</p>
      <div class="meta">${best[t.id] !== undefined ? `<span class="pill ok">Done · ${fmt(best[t.id])}/2</span>` : '<span class="pill grey">Not taken</span>'}</div>
    </a>`).join('')}</div>`, { nav: studentNav() });
}

// ================================================================== HỌC SINH: LÀM SPEAKING TEST (3 PHẦN)
const ALARM_SVG = `<svg viewBox="0 0 120 120" class="alarm" aria-hidden="true">
  <circle cx="60" cy="66" r="40" fill="#fff" stroke="#E8461A" stroke-width="8"/>
  <path d="M24 30 L38 16 M96 30 L82 16" stroke="#E8461A" stroke-width="9" stroke-linecap="round"/>
  <path d="M60 66 L60 42 M60 66 L78 76" stroke="#3a2a1a" stroke-width="7" stroke-linecap="round"/>
  <circle cx="60" cy="66" r="5" fill="#3a2a1a"/>
  <path d="M34 108 L42 98 M86 108 L78 98" stroke="#E8461A" stroke-width="7" stroke-linecap="round"/></svg>`;
function showOverlay(html, ms) {
  return new Promise((res) => {
    const d = document.createElement('div'); d.className = 'timeup'; d.innerHTML = `<div class="timeup-box">${html}</div>`;
    document.body.appendChild(d);
    if (ms) setTimeout(() => { d.remove(); res(); }, ms); else res(d);
  });
}

async function pageSpeakingTest(id, params) {
  const s = getSession();
  const test = testById(id);
  if (!test || test.grade !== Number(s.grade)) return go('#/s/tests');
  const g = GRADES[test.grade];
  const assignId = params.get('a') || '';
  let assignment = null, used = 0;
  if (assignId) {
    assignment = (await store.listAssignments(s.classId)).find(a => a.id === assignId) || null;
    used = (await store.listSubmissions({ studentId: s.code })).filter(x => x.assignmentId === assignId).length;
  }
  const settings = await store.getSettings();
  const attemptsLeft = () => assignment ? assignment.maxAttempts - used : Infinity;

  layout(`
  <a class="back" href="#/s/tests">← Speaking Tests</a>
  <section class="card topic-head" style="--c:${g.color}">
    <div class="ic big">🎤</div>
    <div><div class="muted">Grade ${test.grade} · ${h(test.units)} · Target ${g.target}</div>
    <h2>Speaking Test ${test.no}</h2><p>${h(test.term)}</p></div>
  </section>
  <section class="card st-stage" id="tp"></section>
  <section id="result"></section>`, { nav: studentNav() });

  const st = { running: false, aborted: false, stream: null, finish: null, skip: null, pick: null };
  function stopTest() {
    st.aborted = true; st.running = false; stopSpeaking();
    try { st.finish && st.finish(); } catch { /* bỏ qua */ }
    try { st.skip && st.skip(); } catch { /* bỏ qua */ }
    try { st.pick && st.pick(null); } catch { /* bỏ qua */ }
    if (st.stream) { st.stream.getTracks().forEach(x => x.stop()); st.stream = null; }
    document.querySelectorAll('.timeup').forEach(x => x.remove());
  }
  onLeave(stopTest);
  const pane = () => $('#tp');
  const status = (html) => { const el = $('#stSt'); if (el) el.innerHTML = html; };

  function renderIntro(msg = '') {
    const left = attemptsLeft();
    pane().innerHTML = `
      <h3>🎤 Speaking Test ${test.no} – 3 parts</h3>
      <ul class="rules">
        <li><b>Part 1 · Introduction:</b> the app reads 2 questions about you. After <b>3 beeps</b>, answer each one (max <b>1 minute</b>).</li>
        <li><b>Part 2 · Topic:</b> choose <b>1 of 2 topics</b>. You have 1 minute to prepare (you can skip it). The app says “<i>${h(TEST_SAY.talk)}</i>” – then talk for up to <b>5 minutes</b>. When the time is up, you will hear a beep.</li>
        <li><b>Part 3 · Discussion:</b> the app reads 3 questions about your topic. After <b>3 beeps</b>, answer each one (max <b>1 minute</b>).</li>
        <li>If you finish an answer early, click <b>✅ Done</b> to go on.</li>
      </ul>
      ${assignment ? `<p class="info warn">📌 Assignment: <b>${Math.max(left, 0)}</b>/${assignment.maxAttempts} attempts left.</p>` : '<p class="info warn">Your test will be marked right away and saved to your teacher\'s gradebook.</p>'}
      <label class="check"><input type="checkbox" id="hideText"> 👂 Listen only – hide the questions in Part 1 and Part 3 (like the real test)</label>
      ${msg}
      <button class="btn primary wide" data-act="stStart" ${left <= 0 ? 'disabled' : ''}>🎙️ Start the Speaking Test</button>
      ${left <= 0 ? '<p class="info err">You have used all your attempts for this test.</p>' : ''}
      <p class="muted">Use headphones so the microphone does not pick up the questions. Allow the browser to use your microphone when asked.</p>`;
  }

  // Khung một câu hỏi
  function stage(step, idx, total, hide) {
    pane().innerHTML = `
      <div class="exam-stage">
        <div class="st-parts">${[1, 2, 3].map(p => `<span class="${p < step.part ? 'done' : p === step.part ? 'cur' : ''}">Part ${p} · ${PART_NAMES[p]}</span>`).join('')}</div>
        <div class="q-card part-${step.part === 1 ? 'warmup' : step.part === 2 ? 'topic' : 'extra'}">
          <div class="q-no">${h(step.label)}</div>
          ${hide && step.part !== 2 ? '<p class="q-text muted">👂 Listen to the question…</p>' : `<p class="q-text">${h(step.text)}</p>${step.points ? `<ul>${step.points.map(p => `<li>${h(p)}</li>`).join('')}</ul>` : ''}`}
        </div>
        <div class="exam-status" id="stSt"></div>
        <div class="countdown" id="stCd" hidden><b id="stT">${mmss(step.max)}</b><div class="bar"><i id="stBar"></i></div><small>Time left to answer · max ${mmss(step.max)}</small></div>
        <div class="row">
          <button class="btn primary" data-act="stNext" id="stNext" hidden>✅ Done – go on</button>
          <button class="btn" data-act="stSkip" id="stSkipBtn" hidden>⏭️ I'm ready</button>
          <button class="btn danger" data-act="stStop">✖ Stop the test</button>
        </div>
        <p class="muted small">Answer ${idx + 1} of ${total}</p>
      </div>`;
  }
  function record(step) {
    return new Promise((resolve, reject) => {
      let finished = false;
      const rec = new Recorder((sec) => {
        const left = step.max - sec;
        if ($('#stT')) $('#stT').textContent = mmss(left);
        if ($('#stBar')) $('#stBar').style.width = `${Math.min(100, sec / step.max * 100)}%`;
        if ($('#stCd')) $('#stCd').classList.toggle('low', left <= 10);
        if (sec >= step.max) done(true);
      }, st.stream);
      const done = async (timedOut = false) => { if (finished) return; finished = true; st.finish = null; resolve({ blob: await rec.stop(), timedOut }); };
      st.finish = () => done(false);
      rec.start().then(() => {
        const cd = $('#stCd'); if (cd) cd.hidden = false;
        const nb = $('#stNext'); if (nb) nb.hidden = false;
        status('🔴 <b>Recording</b> – start answering now!');
      }).catch(reject);
    });
  }
  function waitPrep(sec) {
    return new Promise((res) => {
      let left = sec; const btn = $('#stSkipBtn'); if (btn) btn.hidden = false;
      status(`⏳ Prepare your talk: <b id="prepT">${left}</b> seconds left`);
      const iv = setInterval(() => { left--; const el = $('#prepT'); if (el) el.textContent = left; if (left <= 0) end(); }, 1000);
      const end = () => { clearInterval(iv); st.skip = null; if ($('#stSkipBtn')) $('#stSkipBtn').hidden = true; res(); };
      st.skip = end;
    });
  }
  function chooseTopic() {
    return new Promise((res) => {
      pane().innerHTML = `
        <div class="exam-stage">
          <div class="st-parts"><span class="done">Part 1 · Introduction</span><span class="cur">Part 2 · Topic</span><span>Part 3 · Discussion</span></div>
          <h3>Part 2 · Choose ONE topic</h3>
          <div class="st-choose">${test.topics.map(tp => `
            <button class="st-topic" data-act="stPick" data-arg="${tp.key}">
              <span class="st-key">Topic ${tp.key}</span><b>${h(tp.prompt)}</b>
              <ul>${tp.points.map(p => `<li>${h(p)}</li>`).join('')}</ul>
              <span class="btn primary">Choose this topic</span></button>`).join('')}</div>
          <div class="exam-status" id="stSt"></div>
          <div class="row"><button class="btn danger" data-act="stStop">✖ Stop the test</button></div>
        </div>`;
      st.pick = (k) => { st.pick = null; res(k); };
    });
  }
  async function timeUp(final) {
    longBeep();
    await showOverlay(`${ALARM_SVG}<h2>TIME IS UP!</h2>${final ? '<p>🎉 You have finished the Speaking Test.</p>' : '<p>Part 2 is over.</p>'}`, final ? 3800 : 2600);
  }
  const say = async (key, text) => { status('🔊 Listen…'); await playPrompt(key, text); };

  actions.stStart = async () => {
    const hide = $('#hideText')?.checked;
    try { st.stream = await openMic(); }
    catch { return renderIntro('<p class="info err">Cannot open the microphone. Click the 🔒 icon in the address bar → allow Microphone, then try again.</p>'); }
    st.running = true; st.aborted = false;
    const blobs = [];
    let chosen = null;
    const total = test.part1.length + 1 + 3;
    let idx = 0;
    const ask = async (step, spoken) => {
      stage(step, idx, total, hide);
      await say(step.audioKey, spoken);
      if (st.aborted) return null;
      status('🔔 Get ready… answer after the 3rd beep');
      await beeps(3);
      if (st.aborted) return null;
      const r = await record(step);
      idx++;
      return r;
    };
    try {
      // -------- PART 1
      const s1 = testSteps(test, 'A').filter(x => x.part === 1);
      stage({ ...s1[0], label: 'Part 1 · Introduction', text: 'Please answer the questions about yourself.', points: null }, idx, total, false);
      await say('test-part1', TEST_SAY.part1); if (st.aborted) return;
      for (const step of s1) {
        const r = await ask(step, `Question ${step.no}. ${step.text}`); if (!r || st.aborted) return;
        blobs.push(r.blob);
      }
      // -------- PART 2
      const pickP = chooseTopic();
      status('🔊 Listen…'); await playPrompt('test-part2', TEST_SAY.part2);
      status('👆 Click the topic you want to talk about.');
      chosen = await pickP; if (!chosen || st.aborted) return;
      stopSpeaking();
      const steps = testSteps(test, chosen);
      const s2 = steps.find(x => x.part === 2);
      stage(s2, idx, total, false);
      await waitPrep(TEST_TIME.prep); if (st.aborted) return;
      await say('test-talk', TEST_SAY.talk); if (st.aborted) return;
      status('🔔 Get ready… start after the 3rd beep');
      await beeps(3); if (st.aborted) return;
      const r2 = await record(s2); idx++; if (st.aborted) return;
      blobs.push(r2.blob);
      if (r2.timedOut) await timeUp(false);
      // -------- PART 3
      const s3 = steps.filter(x => x.part === 3);
      stage({ ...s3[0], label: 'Part 3 · Discussion', text: 'Now answer some questions about your topic.', points: null }, idx, total, false);
      await say('test-part3', TEST_SAY.part3); if (st.aborted) return;
      for (const step of s3) {
        const r = await ask(step, `Question ${step.no}. ${step.text}`); if (!r || st.aborted) return;
        blobs.push(r.blob);
      }
    } catch (err) {
      if (st.aborted) return;
      stopTest(); return renderIntro(`<p class="info err">${h(err.message || 'Recording error.')}</p>`);
    }
    // -------- KẾT THÚC
    st.running = false;
    if (st.stream) { st.stream.getTracks().forEach(x => x.stop()); st.stream = null; }
    const endP = timeUp(true);
    fanfare().then(() => playPrompt('test-end', TEST_SAY.end));
    await endP;
    pane().innerHTML = '<h3>🎤 Speaking Test</h3><div class="loading"><span class="spin"></span> Well done! You have finished all 3 parts. Marking your test… (about 1–3 minutes, please do not close this page)</div>';
    let merged = null;
    const mark = async () => {
    try {
      const steps = testSteps(test, chosen);
      const tp = test.topics.find(x => x.key === chosen);
      if (!merged) merged = await mergeToWav(blobs);
      const ctx = { kind: 'test', steps, marks: merged.marks };
      const topic = { ...tp, grade: test.grade, kind: 'test', no: tp.unit, testNo: test.no, units: test.units, warmup: [], starter: '' };
      const result = await scoreSpeech({ ...merged, topic, settings, ctx });
      if (result.is_valid_answer === false) {
        return renderIntro(`<p class="info err">⚠️ Could not mark: ${h(result.invalid_reason_vi || 'Invalid answer.')} (This attempt is not counted.)</p>`);
      }
      await store.addSubmission({
        studentId: s.code, studentName: s.name, classId: s.classId, className: s.className, grade: test.grade,
        topicId: test.id, assignmentId: assignId, kind: 'test', chosenTopic: chosen, marks: merged.marks, result, approved: false
      }, merged.wav);
      used++;
      pane().innerHTML = `<h3>🎤 Speaking Test ${test.no}</h3><p class="info ok">✅ Submitted and marked! Your score and feedback are below. You can see them again in <a href="#/s/scores">📊 HS xem điểm</a>.</p>
        <p>🎧 Listen to your answers:</p><audio controls src="${URL.createObjectURL(merged.wav)}"></audio>
        <button class="btn" data-act="stAgain">🔁 Take the test again</button>`;
      $('#result').innerHTML = resultHtml(result, test, { chosenTopic: chosen });
      $('#result').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      if (!merged) return renderIntro(`<p class="info err">${h(err.message)} Your test was not saved. Please try again.</p>`);
      // Giữ lại bài đã ghi để chấm lại, không bắt HS thi lại từ đầu
      st.retry = () => { pane().innerHTML = '<h3>🎤 Speaking Test</h3><div class="loading"><span class="spin"></span> Marking your test again…</div>'; mark(); };
      pane().innerHTML = `<h3>🎤 Speaking Test ${test.no}</h3><p class="info err">${h(err.message)}</p>
        <p>Your recording is kept. Wait a moment, then press <b>Mark again</b> – you do not need to take the test again.</p>
        <p><audio controls src="${URL.createObjectURL(merged.wav)}"></audio></p>
        <div class="row"><button class="btn primary" data-act="stRetry">🔁 Mark again</button>
        <a class="btn" download="speaking-test-${h(s.code || 'hs')}.wav" href="${URL.createObjectURL(merged.wav)}">💾 Save my recording</a></div>`;
    }
    };
    await mark();
  };
  actions.stRetry = () => { st.retry && st.retry(); };
  actions.stNext = () => { st.finish && st.finish(); };
  actions.stSkip = () => { st.skip && st.skip(); };
  actions.stPick = (k) => { st.pick && st.pick(k); };
  actions.stStop = () => { if (confirm('Stop the test? Your answers will not be saved.')) { stopTest(); renderIntro('<p class="info warn">You stopped the test.</p>'); } };
  actions.stAgain = () => { $('#result').innerHTML = ''; renderIntro(); };
  renderIntro();
}

// ------------------------------------------------------------------ kết quả AI Speaking (thang 10)
function result10Html(r) {
  const b = band10(r.total_10);
  const bars = CRITERIA10.map(c => `
    <div class="crit"><span>${c.vi}</span><div class="bar"><i style="width:${(r.scores[c.key] / 2.5) * 100}%"></i></div><b>${fmt(r.scores[c.key])}/2,5</b></div>`).join('');
  return `
  <div class="card result ai10">
    ${r.demo ? '<p class="info warn">⚠️ KẾT QUẢ MẪU – app chưa có khoá Gemini nên chưa chấm thật. Cô vào Cài đặt để dán khoá.</p>' : ''}
    <div class="score-head">
      <div class="total ${b.cls}"><b>${fmt(r.total_10)}</b><span>/ 10 điểm</span><em>${b.label}</em></div>
      <div class="crits">${bars}</div>
      <div class="cefr"><span>Trình độ ước lượng</span><b>${h(r.cefr_level)}</b><span>${h(r.native_likeness_vi)}</span></div>
    </div>
    <h3>🗣️ Nhận xét chung</h3><p>${h(r.general_comment_vi)}</p>
    <h3>🔍 Nhận xét chi tiết</h3>
    <div class="details">${CRITERIA10.map(c => `<div><b>${c.vi} (${c.en})</b><p>${h(r.criteria_comments?.[c.key] || '')}</p></div>`).join('')}</div>
    <h3>✏️ Lỗi mắc phải cần sửa</h3>${errTable(r.errors)}
    ${r.better_phrases.length ? `<h3>🌟 Cách nói tự nhiên hơn (như người bản ngữ)</h3><div class="tbl-wrap"><table><thead><tr><th>Em đã nói</th><th>Người bản ngữ hay nói</th><th>Nghĩa</th></tr></thead><tbody>
      ${r.better_phrases.map(p => `<tr><td class="bad">${h(p.instead_of)}</td><td class="good">${h(p.native)} <button class="chip sm" data-act="speak" data-arg="${h(p.native)}">🔊</button></td><td>${h(p.meaning_vi)}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <h3>🚀 Hướng cải thiện cho em</h3><ol>${r.improvements.map(x => `<li>${h(x)}</li>`).join('')}</ol>
    <div class="model-box">
      <h3>🎧 Model answer – listen and practise again</h3>
      <div class="row">
        <button class="btn primary" data-act="playModel">▶️ Listen to the model</button>
        <button class="btn" data-act="stopModel">⏹️ Dừng</button>
        <label class="inline">Tốc độ <select id="mSpeed"><option value="0.7">Chậm</option><option value="0.9" selected>Vừa</option><option value="1">Bình thường</option></select></label>
      </div>
      <p class="model-text">${splitSentences(r.model_speech).map(x => `<span>${h(x)} </span>`).join('')}</p>
      <details><summary>🇻🇳 Bản dịch tiếng Việt</summary><p class="sample">${h(r.model_speech_vi)}</p></details>
      <button class="btn primary wide" data-act="shadow">🎙️ Practise again with the model</button>
    </div>
    <details><summary>📝 Lời em đã nói (transcript)</summary><p class="sample">${h(r.transcript)}</p></details>
  </div>`;
}

function errTable(errors) {
  return errors.length ? `<div class="tbl-wrap"><table class="errs"><thead><tr><th>Em đã nói</th><th>Cách nói đúng</th><th>Giải thích</th><th>Loại lỗi</th></tr></thead><tbody>
      ${errors.map(e => `<tr><td class="bad">${h(e.said)}</td><td class="good">${h(e.correct)} ${e.ipa ? `<small>${h(e.ipa)}</small>` : ''} <button class="chip sm" data-act="speak" data-arg="${h(e.correct)}">🔊</button></td><td>${h(e.explanation_vi)}</td><td>${h(e.type)}</td></tr>`).join('')}
    </tbody></table></div>` : '<p>Không có lỗi đáng kể. Rất tốt!</p>';
}

// ------------------------------------------------------------------ hiển thị kết quả chấm (thang 2)
function resultHtml(r, t, { teacherScores, teacherComment, approved, chosenTopic } = {}) {
  const scores = approved && teacherScores ? teacherScores : r.scores;
  const total = CRITERIA.reduce((a, c) => a + Number(scores[c.key] || 0), 0);
  const b = band(total);
  const bars = CRITERIA.map(c => `
    <div class="crit"><span>${c.vi}</span><div class="bar"><i style="width:${(scores[c.key] / 0.5) * 100}%"></i></div><b>${fmt(scores[c.key])}/0,5</b></div>`).join('');
  const isTest = t.kind === 'test';
  const qs = isTest ? testSteps(t, chosenTopic).map((x, i) => ({ ...x, no: i + 1, text: `${x.label} – ${x.text}` })) : t.warmup?.length ? examSteps(t) : [];
  const tp = isTest ? (t.topics.find(x => x.key === chosenTopic) || null) : null;
  const per = (r.per_question || []).filter(p => p && p.no);
  return `
  <div class="card result">
    ${r.demo ? '<p class="info warn">⚠️ KẾT QUẢ MẪU – app chưa có khoá Gemini nên chưa chấm thật. Cô vào Cài đặt để dán khoá.</p>' : ''}
    ${approved ? '<p class="info ok">✔️ Điểm đã được cô giáo duyệt.</p>' : ''}
    <div class="score-head">
      <div class="total ${b.cls}"><b>${fmt(total)}</b><span>/ 2 điểm</span><em>${b.label}</em></div>
      <div class="crits">${bars}</div>
      <div class="cefr"><span>Trình độ ước lượng</span><b>${h(r.cefr_level)}</b><span>Mục tiêu lớp ${t.grade}: ${GRADES[t.grade].target}</span><em class="pill ${r.meets_target === 'chưa đạt' ? 'bad' : 'ok'}">${h(r.meets_target)}</em></div>
    </div>
    ${teacherComment ? `<div class="tcomment"><b>💬 Lời phê của cô:</b> ${h(teacherComment)}</div>` : ''}
    ${tp ? `<p class="muted">Part 2 – Topic ${tp.key}: <b>${h(tp.prompt)}</b></p>` : ''}
    <h3>🗣️ Nhận xét chung</h3><p>${h(r.general_comment)}</p><p class="vi">${h(r.general_comment_vi)}</p>
    <h3>🔍 Nhận xét chi tiết</h3>
    <div class="details">${CRITERIA.map(c => `<div><b>${c.vi} (${c.en})</b><p>${h(r.detailed_comments?.[c.key] || '')}</p></div>`).join('')}</div>
    ${isTest && r.per_part?.length ? `<h3>🧩 Nhận xét từng phần</h3><div class="details">${r.per_part.map(p => `<div><b>Part ${h(p.part)} · ${PART_NAMES[p.part] || ''}</b><p>${h(p.comment_vi)}</p><p>👉 <b>Hướng khắc phục:</b> ${h(p.improve_vi)}</p></div>`).join('')}</div>` : ''}
    ${per.length ? `<h3>🧾 Nhận xét từng câu</h3><div class="tbl-wrap"><table><thead><tr><th>Câu</th><th>Câu hỏi</th><th>Đã trả lời</th><th>Nhận xét</th></tr></thead><tbody>
      ${per.map(p => { const q = qs.find(x => x.no === Number(p.no)); return `<tr><td><b>${p.no}</b></td><td>${h(q?.text || '')}</td><td>${p.answered ? '✅' : '❌'}</td><td>${h(p.comment_vi)}${p.transcript ? `<br><small class="muted">“${h(p.transcript)}”</small>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div>` : ''}
    <h3>✏️ Lỗi cần sửa</h3>${errTable(r.errors)}
    <h3>${isTest ? '🚀 Hướng khắc phục cho bài Speaking Test lần tới' : '💡 Đánh giá & lời khuyên cho lần sau'}</h3><ul>${r.tips.map(x => `<li>${h(x)}</li>`).join('')}</ul>
    <details><summary>📖 Xem bài nói mẫu tham khảo${isTest ? ' (Part 2)' : ''}</summary><p class="sample">${h(r.sample_answer)}</p>${r.sample_answer ? `<button class="chip" data-act="speak" data-arg="${h(r.sample_answer)}">🔊 Nghe bài mẫu</button>` : ''}</details>
    <details><summary>📝 Lời em đã nói (transcript)</summary><p class="sample">${h(r.transcript)}</p></details>
  </div>`;
}

// ================================================================== HỌC SINH: XEM ĐIỂM
async function pageStudentScores() {
  const s = getSession();
  const subs = await store.listSubmissions({ studentId: s.code });
  const avg = {}; CRITERIA.forEach(c => { avg[c.key] = subs.length ? subs.reduce((a, x) => a + Number(official(x).scores[c.key] || 0), 0) / subs.length : 0; });
  const pts = [...subs].reverse().map(x => official(x).total);
  const ai = getAI(s.code);
  layout(`
  <h2 class="sec">📊 Học sinh xem điểm</h2>
  ${subs.length ? `
  <div class="two">
    <section class="card"><h3>Tiến bộ qua các lần nộp (thang 2)</h3>${sparkline(pts, 2)}</section>
    <section class="card"><h3>Điểm trung bình từng tiêu chí</h3>${CRITERIA.map(c => `<div class="crit"><span>${c.vi}</span><div class="bar"><i style="width:${avg[c.key] / 0.5 * 100}%"></i></div><b>${fmt(avg[c.key])}</b></div>`).join('')}
    <p class="muted">Tiêu chí có thanh ngắn nhất là phần em cần luyện thêm.</p></section>
  </div>
  <section class="card"><h3>📋 Speaking Test, bài thi nói & bài nộp</h3><div class="tbl-wrap"><table><thead><tr><th>Ngày nộp</th><th>Unit</th><th>Hình thức</th>${CRITERIA.map(c => `<th>${c.vi}</th>`).join('')}<th>Tổng /2</th><th>CEFR</th><th></th></tr></thead><tbody>
  ${subs.map(x => { const o = official(x); const t = topicOr(x.topicId, x.grade); return `<tr><td>${dt(x.createdAt)}</td><td>${t.icon} ${h(t.unit)} · ${h(t.title)}</td><td>${kindOf(x)}</td>${CRITERIA.map(c => `<td>${fmt(o.scores[c.key])}</td>`).join('')}<td><b>${fmt(o.total)}</b>${o.byTeacher ? ' ✔️' : ''}</td><td>${h(x.result?.cefr_level)}</td><td><a href="#/s/sub/${x.id}">Xem</a></td></tr>`; }).join('')}
  </tbody></table></div><p class="muted">✔️ = điểm đã được cô duyệt</p></section>` : '<section class="card"><p>Em chưa nộp bài nào. Vào mục <a href="#/s/tests">🎤 Speaking Test</a> hoặc <a href="#/s/home">12 Unit</a> để làm bài thi nói nhé!</p></section>'}
  <section class="card"><h3>🤖 Điểm AI Speaking (thang 10 · chỉ lưu trên máy này)</h3>
  ${ai.length ? `${sparkline([...ai].reverse().map(x => x.total), 10)}<div class="tbl-wrap"><table><thead><tr><th>Thời gian</th><th>Unit</th><th>Kiểu luyện</th><th>Điểm /10</th></tr></thead><tbody>
    ${ai.map(x => { const t = topicOr(x.topicId, s.grade); return `<tr><td>${dt(x.at)}</td><td>${t.icon} ${h(t.unit)} · ${h(t.title)}</td><td>${x.shadow ? 'Nói theo bài mẫu' : 'Nói tự do'}</td><td><b>${fmt(x.total)}</b></td></tr>`; }).join('')}
  </tbody></table></div>` : '<p class="muted">Em chưa luyện AI Speaking lần nào.</p>'}</section>`, { nav: studentNav() });
}

async function pageStudentSub(id) {
  const s = getSession();
  const sub = (await store.listSubmissions({ studentId: s.code })).find(x => x.id === id);
  if (!sub) return go('#/s/scores');
  const t = topicOr(sub.topicId, sub.grade);
  const url = await store.getAudioUrl(sub);
  layout(`<a class="back" href="#/s/scores">← Điểm của em</a>
    <section class="card"><h2>${t.icon} ${h(t.unit)} · ${h(t.title)}</h2>${t.kind === 'test' ? `<p>Part 2 – ${h(t.topics.find(x => x.key === sub.chosenTopic)?.title || '')}</p>` : ''}<p class="muted">${kindOf(sub)} · nộp lúc ${dt(sub.createdAt)}</p>${url ? `<audio controls src="${url}"></audio>` : ''}</section>
    ${resultHtml(sub.result, t, sub)}`, { nav: studentNav() });
}

function sparkline(pts, max) {
  if (!pts.length) return '';
  const W = 420, H = 150, p = 24;
  const x = (i) => p + (pts.length === 1 ? (W - 2 * p) / 2 : i * (W - 2 * p) / (pts.length - 1));
  const y = (v) => H - p - (v / max) * (H - 2 * p);
  const line = pts.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * max);
  return `<svg viewBox="0 0 ${W} ${H}" class="spark" role="img" aria-label="Biểu đồ điểm">
    ${ticks.map(v => `<line x1="${p}" x2="${W - p}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="2" y="${y(v) + 4}">${fmt(v)}</text>`).join('')}
    <polyline points="${line}"/>${pts.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4"><title>Lần ${i + 1}: ${fmt(v)}/${max}</title></circle>`).join('')}</svg>`;
}

// ================================================================== GIÁO VIÊN: XEM ĐIỂM
const tState = { grade: '', classId: '', topic: '', status: '', kind: '' };
async function pageTeacherScores() {
  const [classes, all, assigns] = await Promise.all([store.listClasses(), store.listSubmissions({}), store.listAssignments()]);
  const classesF = classes.filter(c => !tState.grade || String(c.grade) === tState.grade);
  let subs = all.filter(x => (!tState.grade || String(x.grade) === tState.grade) && (!tState.classId || x.classId === tState.classId));
  if (tState.topic.startsWith('a:')) subs = subs.filter(x => x.assignmentId === tState.topic.slice(2));
  else if (tState.topic) subs = subs.filter(x => x.topicId === tState.topic);
  if (tState.kind) subs = subs.filter(x => (x.kind || 'upload') === tState.kind);
  if (tState.status === 'review') subs = subs.filter(x => !x.approved && (x.result?.needs_teacher_review || x.result?.demo));
  if (tState.status === 'approved') subs = subs.filter(x => x.approved);
  if (tState.status === 'pending') subs = subs.filter(x => !x.approved);
  const testOpts = (tState.grade ? testsOf(tState.grade) : SPEAKING_TESTS).map(t => `<option value="${t.id}" ${tState.topic === t.id ? 'selected' : ''}>🎤 Lớp ${t.grade} · Speaking Test ${t.no} (${h(t.term)})</option>`).join('');
  const topicOpts = testOpts + (tState.grade ? topicsOf(tState.grade) : TOPICS).map(t => `<option value="${t.id}" ${tState.topic === t.id ? 'selected' : ''}>Lớp ${t.grade} · ${h(t.unit)}. ${h(t.title)}</option>`).join('');
  const assignOpts = assigns.filter(a => !tState.classId || a.classId === tState.classId).map(a => { const t = topicOr(a.topicId); const c = classes.find(c => c.id === a.classId); return `<option value="a:${a.id}" ${tState.topic === 'a:' + a.id ? 'selected' : ''}>📌 ${h(c?.name)} · ${h(t.unit)} ${h(t.title)}</option>`; }).join('');

  // HS chưa nộp (khi lọc theo bài giao)
  let missing = '';
  if (tState.topic.startsWith('a:')) {
    const a = assigns.find(x => x.id === tState.topic.slice(2));
    if (a) {
      const st = await store.listStudents(a.classId);
      const done = new Set(all.filter(x => x.assignmentId === a.id).map(x => x.studentId));
      const miss = st.filter(x => !done.has(x.code));
      missing = `<section class="card"><h3>⏰ Học sinh chưa nộp (${miss.length}/${st.length})</h3>${miss.length ? `<p>${miss.map(m => h(m.name)).join(', ')}</p>` : '<p>Tất cả đã nộp. 🎉</p>'}</section>`;
    }
  }
  layout(`
  <h2 class="sec">📋 Giáo viên xem điểm</h2>
  <section class="card filters">
    <label>Khối<select id="fg"><option value="">Tất cả</option>${[6, 7, 8, 9].map(g => `<option ${tState.grade === String(g) ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
    <label>Lớp<select id="fc"><option value="">Tất cả</option>${classesF.map(c => `<option value="${c.id}" ${tState.classId === c.id ? 'selected' : ''}>${h(c.name)}</option>`).join('')}</select></label>
    <label>Đề / Unit / Bài giao<select id="ft"><option value="">Tất cả</option>${assignOpts}${topicOpts}</select></label>
    <label>Hình thức<select id="fk"><option value="">Tất cả</option><option value="exam" ${tState.kind === 'exam' ? 'selected' : ''}>🎧 Bài thi nói</option><option value="upload" ${tState.kind === 'upload' ? 'selected' : ''}>📤 Nộp video/ghi âm</option><option value="test" ${tState.kind === 'test' ? 'selected' : ''}>🎤 Speaking Test</option></select></label>
    <label>Trạng thái<select id="fs">
      <option value="">Tất cả</option><option value="review" ${tState.status === 'review' ? 'selected' : ''}>⚠️ Cần GV xem lại</option>
      <option value="pending" ${tState.status === 'pending' ? 'selected' : ''}>Chưa duyệt</option><option value="approved" ${tState.status === 'approved' ? 'selected' : ''}>Đã duyệt</option></select></label>
    <button class="btn" data-act="exportCsv">⬇️ Xuất Excel</button>
  </section>
  ${missing}
  <section class="card">
    <p class="muted">${subs.length} bài nộp. Bấm <b>Chấm lại / Duyệt</b> để nghe bài, sửa điểm và viết lời phê.</p>
    <div class="tbl-wrap"><table><thead><tr><th>Họ tên</th><th>Lớp</th><th>Unit</th><th>Hình thức</th>${CRITERIA.map(c => `<th>${c.vi}<br><small>/0,5</small></th>`).join('')}<th>Tổng<br><small>/2</small></th><th>CEFR</th><th>Nộp lúc</th><th>Trạng thái</th><th></th></tr></thead><tbody>
    ${subs.map(x => { const o = official(x); const t = topicOr(x.topicId, x.grade); const flag = !x.approved && (x.result?.needs_teacher_review || x.result?.demo);
      return `<tr class="${flag ? 'flag' : ''}"><td>${h(x.studentName)}</td><td>${h(x.className)}</td><td>${h(t.unit)}. ${h(t.title)}</td><td>${kindOf(x)}</td>${CRITERIA.map(c => `<td>${fmt(o.scores[c.key])}</td>`).join('')}<td><b>${fmt(o.total)}</b></td><td>${h(x.result?.cefr_level)}</td><td>${dt(x.createdAt)}</td>
      <td>${x.approved ? '<span class="pill ok">Đã duyệt</span>' : flag ? '<span class="pill bad">Cần xem lại</span>' : '<span class="pill grey">Chưa duyệt</span>'}</td><td><a href="#/t/sub/${x.id}">Chấm lại / Duyệt</a></td></tr>`; }).join('') || '<tr><td colspan="13" class="muted">Chưa có bài nộp phù hợp bộ lọc.</td></tr>'}
    </tbody></table></div>
  </section>`, { nav: teacherNav() });
  const re = () => pageTeacherScores();
  $('#fg').onchange = (e) => { tState.grade = e.target.value; tState.classId = ''; tState.topic = ''; re(); };
  $('#fc').onchange = (e) => { tState.classId = e.target.value; re(); };
  $('#ft').onchange = (e) => { tState.topic = e.target.value; re(); };
  $('#fk').onchange = (e) => { tState.kind = e.target.value; re(); };
  $('#fs').onchange = (e) => { tState.status = e.target.value; re(); };
  actions.exportCsv = () => {
    const head = ['Họ tên', 'Mã HS', 'Lớp', 'Khối', 'Unit', 'Hình thức', ...CRITERIA.map(c => c.vi + ' (/0,5)'), 'Tổng (/2)', 'CEFR', 'Đạt mục tiêu', 'GV đã duyệt', 'Lời phê GV', 'Nộp lúc'];
    const rows = subs.map(x => { const o = official(x); const t = topicOr(x.topicId, x.grade); return [x.studentName, x.studentId, x.className, x.grade, `${t.unit}. ${t.title}`, kindOf(x).replace(/^\S+\s/, ''), ...CRITERIA.map(c => fmt(o.scores[c.key])), fmt(o.total), x.result?.cefr_level, x.result?.meets_target, x.approved ? 'Có' : 'Chưa', x.teacherComment || '', dt(x.createdAt)]; });
    const csv = [head, ...rows].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + 'sep=;\r\n' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `bang-diem-noi-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
}

// ================================================================== GIÁO VIÊN: CHI TIẾT BÀI NỘP
async function pageTeacherSub(id) {
  const sub = (await store.listSubmissions({})).find(x => x.id === id);
  if (!sub) return go('#/t/scores');
  const t = topicOr(sub.topicId, sub.grade);
  const url = await store.getAudioUrl(sub);
  const cur = sub.teacherScores || sub.result.scores;
  const opt = (v, sel) => [0, 0.25, 0.5].map(o => `<option value="${o}" ${Number(sel) === o ? 'selected' : ''}>${fmt(o)}</option>`).join('');
  const steps = t.kind === 'test' ? testSteps(t, sub.chosenTopic) : t.warmup.length ? examSteps(t) : [];
  const marks = (sub.kind === 'exam' || sub.kind === 'test') && sub.marks ? `<h3>⏱️ Mốc thời gian từng câu trong file ghi âm</h3><ol class="marks">${sub.marks.map((m, i) => `<li><b>${mmss(m.start)}–${mmss(m.end)}</b> · ${h(steps[i]?.label || 'Câu ' + (i + 1))}: ${h(steps[i]?.text || '')} <span class="muted">(${m.length} giây)</span></li>`).join('')}</ol>` : '';
  layout(`<a class="back" href="#/t/scores">← Bảng điểm</a>
  <section class="card">
    <h2>${h(sub.studentName)} · ${h(sub.className)}</h2>
    <p>${t.icon} Lớp ${t.grade} · ${h(t.unit)} · <b>${h(t.title)}</b> · ${kindOf(sub)} · nộp lúc ${dt(sub.createdAt)}</p>
    ${t.kind === 'test' ? `<p>Part 2 – Topic ${h(sub.chosenTopic)}: <b>${h(t.topics.find(x => x.key === sub.chosenTopic)?.prompt || '')}</b></p>` : ''}
    ${url ? `<audio controls src="${url}"></audio>` : '<p class="muted">Không lưu file âm thanh (xem transcript bên dưới).</p>'}
    ${marks}
    ${sub.result.needs_teacher_review && sub.result.review_reason ? `<p class="info warn">⚠️ AI đề nghị GV xem lại: ${h(sub.result.review_reason)}</p>` : ''}
  </section>
  <section class="card">
    <h3>✍️ Giáo viên chấm lại / duyệt</h3>
    <form id="ed" class="filters">${CRITERIA.map(c => `<label>${c.vi}<select name="${c.key}">${opt(0, cur[c.key])}</select></label>`).join('')}
      <label class="grow">Lời phê của cô<textarea name="comment" rows="2">${h(sub.teacherComment || '')}</textarea></label>
      <div class="row"><button class="btn primary">✔️ Lưu & Duyệt</button><button type="button" class="btn" data-act="print">🖨️ In phiếu nhận xét</button><button type="button" class="btn danger" data-act="delSub">🗑️ Xoá bài nộp</button></div>
    </form>
    <p class="muted">Điểm AI: ${CRITERIA.map(c => `${c.vi} ${fmt(sub.result.scores[c.key])}`).join(' · ')} · Tổng ${fmt(sub.result.total_2)}/2</p>
  </section>
  <div class="print-head"><h2>PHIẾU NHẬN XÉT BÀI NÓI</h2><p>${h(APP_INFO.schoolName)} · Học sinh: ${h(sub.studentName)} – Lớp ${h(sub.className)} · ${h(t.unit)}: ${h(t.title)} · ${dt(sub.createdAt)}</p></div>
  ${resultHtml(sub.result, t, sub)}`, { nav: teacherNav() });
  $('#ed').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target; const teacherScores = {}; CRITERIA.forEach(c => { teacherScores[c.key] = Number(f[c.key].value); });
    await store.updateSubmission(id, { teacherScores, teacherComment: f.comment.value.trim(), approved: true, approvedAt: Date.now() });
    toast('Đã lưu và duyệt điểm.', 'ok'); pageTeacherSub(id);
  };
  actions.print = () => window.print();
  actions.delSub = async () => { if (confirm('Xoá hẳn bài nộp này? Không khôi phục được.')) { await store.deleteSubmission(id); toast('Đã xoá.', 'ok'); go('#/t/scores'); } };
}

// ================================================================== GIÁO VIÊN: LỚP & HỌC SINH
async function pageClasses() {
  const classes = await store.listClasses();
  const students = await store.listStudents();
  layout(`
  <h2 class="sec">🏫 Quản lí lớp và học sinh</h2>
  <section class="card">
    <h3>➕ Tạo lớp mới</h3>
    <form id="nc" class="filters"><label>Khối<select name="grade">${[6, 7, 8, 9].map(g => `<option>${g}</option>`).join('')}</select></label>
      <label>Tên lớp<input name="name" required placeholder="Ví dụ: 9A1"></label><button class="btn primary">Tạo lớp</button></form>
  </section>
  ${classes.map(c => { const st = students.filter(s => s.classId === c.id); return `
  <section class="card">
    <div class="row between"><h3>Lớp ${h(c.name)} <span class="pill">Khối ${c.grade}</span> <span class="muted">${st.length} học sinh</span></h3>
    <div class="row"><button class="btn" data-act="printCodes" data-arg="${c.id}">🖨️ In mã HS</button><button class="btn danger" data-act="delClass" data-arg="${c.id}">Xoá lớp</button></div></div>
    <details ${st.length ? '' : 'open'}><summary>Thêm học sinh (dán danh sách)</summary>
      <p class="muted">Mỗi dòng một học sinh. Có thể dán thẳng từ Excel 2 cột: STT và Họ tên (hoặc chỉ Họ tên).</p>
      <textarea id="paste-${c.id}" rows="5" placeholder="1	Nguyễn Văn An&#10;2	Trần Thị Bình"></textarea>
      <button class="btn primary" data-act="addStudents" data-arg="${c.id}">Thêm vào lớp ${h(c.name)}</button></details>
    ${st.length ? `<div class="tbl-wrap"><table><thead><tr><th>STT</th><th>Họ tên</th><th>Mã học sinh</th><th></th></tr></thead><tbody>
      ${st.map(s => `<tr><td>${s.no}</td><td>${h(s.name)}</td><td><code>${h(s.code)}</code></td><td><button class="link" data-act="delStudent" data-arg="${h(s.code)}">Xoá</button></td></tr>`).join('')}</tbody></table></div>` : ''}
  </section>`; }).join('')}
  ${classes.length ? '' : '<p class="muted">Chưa có lớp nào. Cô tạo lớp ở trên, hoặc vào Cài đặt → "Tạo dữ liệu mẫu" để xem thử.</p>'}`, { nav: teacherNav() });
  $('#nc').onsubmit = async (e) => { e.preventDefault(); const f = e.target; await store.saveClass({ grade: Number(f.grade.value), name: f.name.value.trim().toUpperCase() }); toast('Đã tạo lớp.', 'ok'); pageClasses(); };
  actions.addStudents = async (cid) => {
    const c = classes.find(x => x.id === cid);
    const lines = $('#paste-' + cid).value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const existing = students.filter(s => s.classId === cid);
    let no = existing.reduce((m, s) => Math.max(m, s.no || 0), 0);
    const used = new Set(students.map(s => s.code));
    const list = lines.map(l => {
      const parts = l.split(/\t|;|,/).map(x => x.trim()).filter(Boolean);
      const name = parts.length > 1 && /^\d+$/.test(parts[0]) ? parts.slice(1).join(' ') : parts.join(' ');
      no++; return { no, name, classId: cid, className: c.name, grade: c.grade, code: makeCode(c.name, no, used) };
    }).filter(s => s.name);
    if (!list.length) return toast('Chưa có tên học sinh.', 'err');
    await store.saveStudents(list); toast(`Đã thêm ${list.length} học sinh.`, 'ok'); pageClasses();
  };
  actions.delStudent = async (code) => { if (confirm('Xoá học sinh này?')) { await store.deleteStudent(code); pageClasses(); } };
  actions.delClass = async (cid) => { if (confirm('Xoá lớp này cùng toàn bộ học sinh, bài giao và bài nộp của lớp? Không khôi phục được.')) { await store.deleteClass(cid); toast('Đã xoá lớp.', 'ok'); pageClasses(); } };
  actions.printCodes = (cid) => {
    const c = classes.find(x => x.id === cid); const st = students.filter(s => s.classId === cid);
    const w = window.open('', '_blank');
    w.document.write(`<html><head><meta charset="utf-8"><title>Mã HS ${h(c.name)}</title><style>body{font-family:Arial;padding:20px}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.c{border:1px dashed #999;padding:10px;border-radius:6px}b{font-size:18px}</style></head><body><h2>${h(APP_INFO.appName)} – Mã học sinh lớp ${h(c.name)}</h2><p>Truy cập app → "Em là Học sinh" → nhập mã.</p><div class="g">${st.map(s => `<div class="c">${s.no}. ${h(s.name)}<br><b>${h(s.code)}</b></div>`).join('')}</div><script>print()<\/script></body></html>`);
    w.document.close();
  };
}
function makeCode(className, no, used) {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do { code = `${className}-${String(no).padStart(2, '0')}-${L[Math.floor(Math.random() * L.length)]}${L[Math.floor(Math.random() * L.length)]}`; } while (used.has(code));
  used.add(code); return code;
}

// ================================================================== GIÁO VIÊN: GIAO BÀI
async function pageAssign() {
  const [classes, assigns, subs] = await Promise.all([store.listClasses(), store.listAssignments(), store.listSubmissions({})]);
  layout(`
  <h2 class="sec">📌 Giao bài nói</h2>
  <section class="card">
    <p class="muted">Giao <b>🎤 Speaking Test</b> (thi 3 phần) hoặc một <b>Unit</b> (bài thi nói theo lượt / nộp video). Mỗi lần nộp tính 1 lượt.</p>
    ${classes.length ? `<form id="na" class="filters">
      <label>Lớp<select name="classId" id="acl">${classes.map(c => `<option value="${c.id}" data-g="${c.grade}">${h(c.name)} (khối ${c.grade})</option>`).join('')}</select></label>
      <label class="grow">Bài giao<select name="topicId" id="atp"></select></label>
      <label>Hạn nộp<input type="date" name="due"></label>
      <label>Số lần được nộp<input type="number" name="max" min="1" max="10" value="2"></label>
      <button class="btn primary">Giao bài</button></form>` : '<p>Cô cần <a href="#/t/classes">tạo lớp</a> trước.</p>'}
  </section>
  <section class="card"><h3>Các bài đã giao</h3>
    <div class="tbl-wrap"><table><thead><tr><th>Lớp</th><th>Bài giao</th><th>Hạn nộp</th><th>Lượt nộp</th><th>Đã nộp</th><th></th></tr></thead><tbody>
    ${assigns.map(a => { const c = classes.find(x => x.id === a.classId); const t = topicOr(a.topicId); const n = new Set(subs.filter(s => s.assignmentId === a.id).map(s => s.studentId)).size;
      return `<tr><td>${h(c?.name)}</td><td>${t.icon} ${h(t.unit)}. ${h(t.title)}</td><td>${a.due ? new Date(a.due).toLocaleDateString('vi-VN') : '—'}</td><td>${a.maxAttempts}</td><td>${n} HS</td>
      <td><button class="link" data-act="viewAssign" data-arg="${a.id}">Xem điểm</button> · <button class="link" data-act="delAssign" data-arg="${a.id}">Xoá</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Chưa giao bài nào.</td></tr>'}
    </tbody></table></div></section>`, { nav: teacherNav() });
  const fill = () => { const g = $('#acl').selectedOptions[0].dataset.g; $('#atp').innerHTML = `<optgroup label="🎤 Speaking Test (3 phần)">${testsOf(g).map(t => `<option value="${t.id}">Speaking Test ${t.no} · ${h(t.term)} (${h(t.units)})</option>`).join('')}</optgroup><optgroup label="📚 Unit">${topicsOf(g).map(t => `<option value="${t.id}">${h(t.unit)}. ${h(t.title)}</option>`).join('')}</optgroup>`; };
  if ($('#acl')) { fill(); $('#acl').onchange = fill; }
  if ($('#na')) $('#na').onsubmit = async (e) => { e.preventDefault(); const f = e.target; await store.saveAssignment({ classId: f.classId.value, topicId: f.topicId.value, due: f.due.value, maxAttempts: Number(f.max.value) || 1 }); toast('Đã giao bài.', 'ok'); pageAssign(); };
  actions.delAssign = async (id) => { if (confirm('Xoá bài giao này? (Bài HS đã nộp vẫn giữ.)')) { await store.deleteAssignment(id); pageAssign(); } };
  actions.viewAssign = (id) => { const a = assigns.find(x => x.id === id); const c = classes.find(x => x.id === a.classId); tState.grade = String(c?.grade || ''); tState.classId = a.classId; tState.topic = 'a:' + id; tState.status = ''; go('#/t/scores'); };
}

// ================================================================== GIÁO VIÊN: THỐNG KÊ
const sState = { classId: '' };
async function pageStats() {
  const classes = await store.listClasses();
  if (!sState.classId && classes[0]) sState.classId = classes[0].id;
  const subs = sState.classId ? await store.listSubmissions({ classId: sState.classId }) : [];
  const n = subs.length;
  const avg = {}; CRITERIA.forEach(c => { avg[c.key] = n ? subs.reduce((a, x) => a + Number(official(x).scores[c.key] || 0), 0) / n : 0; });
  const totals = subs.map(x => official(x).total);
  const dist = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(v => ({ v, k: totals.filter(t => Math.abs(t - v) < 0.01).length }));
  const maxK = Math.max(1, ...dist.map(d => d.k));
  const meet = n ? subs.filter(x => x.result?.meets_target !== 'chưa đạt').length / n * 100 : 0;
  const errCount = {};
  subs.forEach(x => (x.result?.errors || []).forEach(e => { const k = `${e.type}|${(e.correct || '').trim()}`; if (!errCount[k]) errCount[k] = { ...e, n: 0 }; errCount[k].n++; }));
  const top = Object.values(errCount).sort((a, b) => b.n - a.n).slice(0, 5);
  layout(`
  <h2 class="sec">📈 Thống kê lớp</h2>
  <section class="card filters"><label>Lớp<select id="sc">${classes.map(c => `<option value="${c.id}" ${sState.classId === c.id ? 'selected' : ''}>${h(c.name)}</option>`).join('')}</select></label>
    <div class="kpi"><b>${n}</b><span>bài nộp</span></div><div class="kpi"><b>${fmt(n ? totals.reduce((a, b) => a + b, 0) / n : 0)}</b><span>điểm TB /2</span></div><div class="kpi"><b>${Math.round(meet)}%</b><span>đạt mục tiêu CEFR</span></div></section>
  <div class="two">
    <section class="card"><h3>Điểm trung bình từng tiêu chí</h3>${CRITERIA.map(c => `<div class="crit"><span>${c.vi}</span><div class="bar"><i style="width:${avg[c.key] / 0.5 * 100}%"></i></div><b>${fmt(avg[c.key])}</b></div>`).join('')}</section>
    <section class="card"><h3>Phổ điểm (tổng /2)</h3><div class="hist">${dist.map(d => `<div><i style="height:${d.k / maxK * 100}%" title="${d.k} bài"></i><b>${d.k || ''}</b><span>${fmt(d.v)}</span></div>`).join('')}</div></section>
  </div>
  <section class="card"><h3>🔝 5 lỗi phổ biến nhất của lớp (để chữa chung)</h3>
    ${top.length ? `<div class="tbl-wrap"><table><thead><tr><th>Số lần</th><th>Loại</th><th>Cách nói đúng</th><th>Ví dụ HS nói</th><th>Giải thích</th></tr></thead><tbody>${top.map(e => `<tr><td>${e.n}</td><td>${h(e.type)}</td><td class="good">${h(e.correct)}</td><td class="bad">${h(e.said)}</td><td>${h(e.explanation_vi)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Chưa có dữ liệu.</p>'}</section>`, { nav: teacherNav() });
  if ($('#sc')) $('#sc').onchange = (e) => { sState.classId = e.target.value; pageStats(); };
}

// ================================================================== GIÁO VIÊN: CÀI ĐẶT
async function pageSettings() {
  const s = await store.getSettings();
  const me = getSession() || {};
  const canEdit = !USE_FIREBASE || me.admin; // chỉ GV quản trị đổi được khoá Gemini / mô hình
  layout(`
  <h2 class="sec">⚙️ Cài đặt</h2>
  ${canEdit ? '' : `<section class="card">
    <h3>🤖 Khoá Gemini (AI chấm bài)</h3>
    <p>Trạng thái: ${s.geminiKey ? '✅ Đã có khoá – app chấm thật.' : '⚠️ Chưa có khoá – app trả kết quả mẫu.'} · Mô hình: <b>${h(s.model || '')}</b></p>
    <p class="muted">🔒 Chỉ giáo viên quản trị mới đổi được khoá Gemini và mô hình. Nếu app báo lỗi chấm bài, cô báo giáo viên quản trị nhé.</p>
  </section>`}
  <section class="card" ${canEdit ? '' : 'hidden'}>
    <h3>🤖 Khoá Gemini (để AI chấm bài thật)</h3>
    <p class="muted">Tạo khoá miễn phí tại <b>aistudio.google.com → Get API key</b>, rồi dán vào đây. Khi chưa có khoá, app chỉ trả <b>kết quả mẫu</b> để xem giao diện.
    ${USE_FIREBASE ? '<br>⚠️ Khoá được lưu trên Firebase để máy của học sinh gọi được AI. Cô nên giới hạn khoá chỉ dùng cho địa chỉ web của app (Google Cloud Console → Credentials → Website restrictions).' : ''}</p>
    ${canEdit ? `<form id="sf" class="filters">
      <label class="grow">Khoá Gemini API<input name="key" type="password" value="${h(s.geminiKey || '')}" autocomplete="off" placeholder="Dán khoá vào đây"></label>
      <label>Mô hình<input name="model" value="${h(s.model || 'gemini-flash-lite-latest')}"></label>
      ${USE_FIREBASE ? '' : `<label>Mã PIN giáo viên<input name="pin" value="${h(s.teacherPin || '1234')}" inputmode="numeric"></label>`}
      <button class="btn primary">Lưu cài đặt</button>
      <button class="btn" type="button" id="chkKey">🔍 Kiểm tra khoá</button>
    </form>` : ''}
    <div id="keyMsg"></div>
    <p class="muted">Trạng thái: ${s.geminiKey ? '✅ Đã có khoá – app chấm thật.' : '⚠️ Chưa có khoá – app trả kết quả mẫu.'} · Lưu dữ liệu: ${USE_FIREBASE ? 'Firebase (dùng chung)' : 'Chế độ thử (trên máy này)'}</p>
  </section>
  ${USE_FIREBASE ? `<section class="card">
    <h3>👩‍🏫 Giáo viên được vào app</h3>
    <p class="muted">Giáo viên trong danh sách này vào trang Giáo viên bằng <b>email của mình</b>. Lần đầu, họ bấm <b>“Lần đầu vào app? Tạo mật khẩu”</b> và tự đặt mật khẩu 6 chữ số. Mọi giáo viên dùng chung lớp, học sinh và sổ điểm.</p>
    <div id="tList"><div class="loading"><span class="spin"></span> Đang tải…</div></div>
    ${me.admin ? `<form id="tf" class="filters"><label class="grow">Thêm email giáo viên<input name="email" type="email" required placeholder="tengv@gmail.com"></label><button class="btn primary">➕ Thêm giáo viên</button></form>`
      : '<p class="muted">Chỉ giáo viên quản trị mới thêm / xoá được giáo viên.</p>'}
  </section>` : ''}
  <section class="card">
    <h3>🔊 Audio câu hỏi</h3>
    <p class="muted">Câu hỏi nào đã có file giọng đọc Gemini (tạo bằng lệnh <code>node tools/make-audio.mjs</code>, xem HUONG DAN.md) thì app phát file đó; câu chưa có file thì máy tự đọc bằng giọng tiếng Anh của trình duyệt. Muốn dùng giọng của cô, cô đặt file mp3 vào thư mục <code>public/audio/</code>, đặt tên theo mẫu <code>g6-01-q1.mp3</code> … <code>g6-01-q6.mp3</code> (lớp 6, Unit 1, câu 1–6) và <code>extra.mp3</code> cho câu “${h(EXTRA_INTRO)}”.</p>
    <button class="btn" data-act="speak" data-arg="Question 1. What is the name of your school?">🔊 Nghe thử giọng đọc</button>
    <button class="btn" data-act="testBeep">🔔 Nghe thử 3 tiếng tút</button>
  </section>
  ${USE_FIREBASE ? '' : `<section class="card"><h3>🧪 Dữ liệu thử</h3>
    <p>Tạo 1 lớp mẫu (9A1, 5 học sinh, 1 bài giao, vài bài đã chấm) để cô bấm thử các trang.</p>
    <div class="row"><button class="btn" data-act="seed">Tạo dữ liệu mẫu</button><button class="btn danger" data-act="reset">Xoá toàn bộ dữ liệu</button></div></section>`}`, { nav: teacherNav() });
  if ($('#sf')) $('#sf').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    const patch = { geminiKey: f.key.value.trim(), model: f.model.value.trim() || 'gemini-flash-lite-latest' };
    if (f.pin) patch.teacherPin = f.pin.value.trim() || '1234';
    await store.saveSettings(patch); toast('Đã lưu cài đặt.', 'ok'); pageSettings();
  };
  if ($('#chkKey')) $('#chkKey').onclick = async () => {
    const f = $('#sf'); const box = $('#keyMsg');
    box.innerHTML = '<div class="loading"><span class="spin"></span> Đang hỏi thử Gemini…</div>';
    try {
      const r = await checkGeminiKey(f.key.value.trim(), f.model.value.trim() || 'gemini-flash-lite-latest');
      if (!r.ok) { box.innerHTML = `<p class="info err">❌ ${h(r.msg)}</p>`; return; }
      if (r.changed) f.model.value = r.use;
      box.innerHTML = `<p class="info ok">✅ ${h(r.msg)}${r.changed ? ' Mô hình cũ không còn dùng được nên app đã điền mô hình mới – cô bấm <b>Lưu cài đặt</b>.' : ''}</p>`;
    } catch (err) { box.innerHTML = `<p class="info err">❌ Không kết nối được Gemini: ${h(err.message)}</p>`; }
  };
  if (USE_FIREBASE) {
    const renderTeachers = async () => {
      try {
        const list = await store.listTeachers();
        $('#tList').innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Email</th><th>Ghi chú</th>${me.admin ? '<th></th>' : ''}</tr></thead><tbody>
          ${list.map(t => `<tr><td>${h(t.email)}</td><td>${t.fixed ? 'Cố định (file config.js)' : 'Thêm ' + dt(t.addedAt)}</td>${me.admin ? `<td>${t.fixed ? '' : `<button class="btn danger sm" data-act="delTeacher" data-arg="${h(t.email)}">Xoá</button>`}</td>` : ''}</tr>`).join('')}
        </tbody></table></div>`;
      } catch (err) { $('#tList').innerHTML = `<p class="info err">Không tải được danh sách: ${h(err.message)}</p>`; }
    };
    renderTeachers();
    if ($('#tf')) $('#tf').onsubmit = async (e) => {
      e.preventDefault();
      try { await store.addTeacher(e.target.email.value); toast('Đã thêm ' + e.target.email.value.trim() + '.', 'ok'); e.target.reset(); renderTeachers(); }
      catch (err) { toast(err.message, 'err'); }
    };
    actions.delTeacher = async (email) => {
      if (!confirm('Xoá quyền giáo viên của ' + email + '?')) return;
      try { await store.removeTeacher(email); toast('Đã xoá ' + email + '.', 'ok'); renderTeachers(); } catch (err) { toast(err.message, 'err'); }
    };
  }
  actions.testBeep = () => beeps(3);
  actions.seed = async () => { await seed(); toast('Đã tạo dữ liệu mẫu: lớp 9A1.', 'ok'); go('#/t/scores'); };
  actions.reset = async () => { if (confirm('Xoá toàn bộ lớp, học sinh, bài giao và bài nộp trên máy này?')) { await store.resetAll(); toast('Đã xoá.', 'ok'); pageSettings(); } };
}

async function seed() {
  const c = await store.saveClass({ grade: 9, name: '9A1' });
  const names = ['Nguyễn Minh Anh', 'Trần Gia Bảo', 'Lê Thu Hà', 'Phạm Đức Huy', 'Vũ Khánh Linh'];
  const used = new Set();
  const st = names.map((name, i) => ({ no: i + 1, name, classId: c.id, className: c.name, grade: 9, code: makeCode('9A1', i + 1, used) }));
  st[0].code = '9A1-01-DEMO';
  await store.saveStudents(st);
  const a = await store.saveAssignment({ classId: c.id, topicId: 'g9-05', due: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), maxAttempts: 2 });
  const samples = [
    [0.5, 0.5, 0.5, 0.25, 'B1', 'đạt'], [0.25, 0.25, 0.5, 0.25, 'A2', 'chưa đạt'], [0.5, 0.5, 0.5, 0.5, 'B1', 'đạt'], [0.25, 0.5, 0.25, 0.25, 'A2', 'chưa đạt']
  ];
  for (let i = 0; i < samples.length; i++) {
    const [p, g, ct, f, cefr, meet] = samples[i];
    const result = {
      demo: true, is_valid_answer: true, scores: { pronunciation: p, grammar: g, content: ct, fluency: f }, total_2: p + g + ct + f, cefr_level: cefr, meets_target: meet,
      transcript: 'I still remember the most memorable experience I have had. Last summer I go to Da Lat with my family…',
      general_comment: 'Sample data: your talk is on topic and easy to follow. Check your past simple verbs.', general_comment_vi: 'Dữ liệu mẫu: bài nói đúng chủ đề, dễ hiểu. Em kiểm tra lại động từ quá khứ.',
      detailed_comments: { pronunciation: 'Clear on the whole. (Nhìn chung rõ.)', grammar: 'Mixes present and past tense. (Lẫn hiện tại và quá khứ.)', content: 'Answers most questions. (Trả lời gần đủ ý.)', fluency: 'Some pauses. (Còn ngập ngừng.)' },
      per_question: [1, 2, 3, 4, 5, 6].map(no => ({ no, answered: !(i === 3 && no === 6), comment_vi: i === 3 && no === 6 ? 'Dữ liệu mẫu: chưa trả lời câu này.' : 'Dữ liệu mẫu: trả lời đúng ý.' })),
      errors: [{ said: 'Last summer I go to Da Lat', correct: 'Last summer I went to Da Lat', explanation_vi: 'Có "last summer" → dùng quá khứ đơn.', type: 'ngữ pháp' },
        { said: 'experience /ɪkˈsperɪəns/ (sai trọng âm)', correct: 'experience', explanation_vi: 'Trọng âm rơi vào âm tiết thứ hai: ex-PE-ri-ence.', type: 'phát âm', ipa: '/ɪkˈspɪəriəns/' }],
      tips: ['Dùng quá khứ đơn khi kể chuyện đã xảy ra.', 'Thêm từ nối: first, then, after that.'], sample_answer: 'I still remember the most memorable experience I have had …', needs_teacher_review: i === 1, review_reason: i === 1 ? 'Dữ liệu mẫu' : ''
    };
    const marks = [[0, 8], [9, 17], [18, 27], [28, 120], [121, 135], [136, 150]].map(([s0, e0]) => ({ start: s0, end: e0, length: e0 - s0 }));
    await store.addSubmission({ studentId: st[i].code, studentName: st[i].name, classId: c.id, className: c.name, grade: 9, topicId: 'g9-05', assignmentId: a.id, kind: i % 2 ? 'upload' : 'exam', marks: i % 2 ? null : marks, result, approved: i === 2, teacherScores: i === 2 ? result.scores : null, teacherComment: i === 2 ? 'Bài nói rất tốt, em tiếp tục phát huy nhé!' : '' }, null);
  }
}

// ================================================================== BỘ ĐỊNH TUYẾN
async function router() {
  if (cleanup) { try { cleanup(); } catch { /* bỏ qua */ } cleanup = null; }
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  const params = new URLSearchParams(query || '');
  const parts = path.split('/').filter(Boolean);
  const s = getSession();
  try {
    if (!parts.length) return pageWelcome();
    if (parts[0] === 's') {
      if (parts[1] === 'login') return pageStudentLogin();
      if (!s || s.role !== 'student') return go('#/s/login');
      if (parts[1] === 'home') return await pageStudentHome();
      if (parts[1] === 'topic') return await pageTopic(parts[2], params);
      if (parts[1] === 'tests') return await pageTests();
      if (parts[1] === 'test') return await pageSpeakingTest(parts[2], params);
      if (parts[1] === 'scores') return await pageStudentScores();
      if (parts[1] === 'sub') return await pageStudentSub(parts[2]);
      return go('#/s/home');
    }
    if (parts[0] === 't') {
      if (parts[1] === 'login') return pageTeacherLogin();
      if (!s || s.role !== 'teacher') return go('#/t/login');
      if (parts[1] === 'scores') return await pageTeacherScores();
      if (parts[1] === 'sub') return await pageTeacherSub(parts[2]);
      if (parts[1] === 'classes') return await pageClasses();
      if (parts[1] === 'assign') return await pageAssign();
      if (parts[1] === 'stats') return await pageStats();
      if (parts[1] === 'settings') return await pageSettings();
      return go('#/t/scores');
    }
    pageWelcome();
  } catch (err) {
    console.error(err);
    layout(`<section class="card"><h2>Có lỗi xảy ra</h2><p>${h(err.message)}</p><a class="btn" href="#/">Về trang đầu</a></section>`);
  }
}

window.addEventListener('hashchange', router);
(async () => {
  try { await store.init(); } catch (e) { console.error(e); toast('Không kết nối được Firebase: ' + e.message, 'err'); }
  router();
})();
