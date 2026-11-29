// Lớp lưu dữ liệu: tự chọn Firebase (dùng chung) hoặc Chế độ thử (lưu trong trình duyệt).
import { FIREBASE_CONFIG, TEACHER_EMAILS, ADMIN_EMAILS, SAVE_AUDIO_TO_CLOUD } from './config.js';

export const USE_FIREBASE = !!(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ------------------------------------------------------------------
//  Lưu file âm thanh trên máy (IndexedDB) – dùng cho chế độ thử
// ------------------------------------------------------------------
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('speakup_audio', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('a');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(key, blob) {
  try { const db = await idb(); await new Promise((res, rej) => { const t = db.transaction('a', 'readwrite'); t.objectStore('a').put(blob, key); t.oncomplete = res; t.onerror = () => rej(t.error); }); return true; }
  catch { return false; }
}
async function idbGet(key) {
  try { const db = await idb(); return await new Promise((res) => { const t = db.transaction('a'); const q = t.objectStore('a').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); }
  catch { return null; }
}
async function idbDel(key) {
  try { const db = await idb(); const t = db.transaction('a', 'readwrite'); t.objectStore('a').delete(key); } catch { /* bỏ qua */ }
}

// ------------------------------------------------------------------
//  CHẾ ĐỘ THỬ (localStorage)
// ------------------------------------------------------------------
const LS = 'speakup_db_v1';
function load() {
  try { return JSON.parse(localStorage.getItem(LS)) || null; } catch { return null; }
}
function blank() {
  return { settings: { teacherPin: '1234', geminiKey: '', model: 'gemini-flash-lite-latest' }, classes: [], students: [], assignments: [], submissions: [] };
}
let mem = load() || blank();
function save() {
  try { localStorage.setItem(LS, JSON.stringify(mem)); } catch (e) { console.warn('Không lưu được', e); }
}

const local = {
  mode: 'local',
  async init() {},
  async getSettings() { return { ...mem.settings }; },
  async saveSettings(s) { mem.settings = { ...mem.settings, ...s }; save(); },

  async teacherLogin(pin) {
    if (String(pin) !== String(mem.settings.teacherPin || '1234')) throw new Error('Mã PIN không đúng.');
    return { role: 'teacher', name: 'Giáo viên' };
  },
  async studentLogin(code) {
    const s = mem.students.find(x => x.code.toUpperCase() === String(code).trim().toUpperCase());
    if (!s) throw new Error('Không tìm thấy mã học sinh này. Em hỏi lại cô giáo nhé.');
    return { role: 'student', ...s };
  },
  async logout() {},

  async listClasses() { return [...mem.classes].sort((a, b) => a.name.localeCompare(b.name)); },
  async saveClass(c) { if (!c.id) c.id = uid(); const i = mem.classes.findIndex(x => x.id === c.id); i >= 0 ? mem.classes[i] = c : mem.classes.push(c); save(); return c; },
  async deleteClass(id) {
    mem.classes = mem.classes.filter(x => x.id !== id);
    mem.students = mem.students.filter(x => x.classId !== id);
    mem.assignments = mem.assignments.filter(x => x.classId !== id);
    const gone = mem.submissions.filter(x => x.classId === id);
    gone.forEach(x => idbDel(x.id));
    mem.submissions = mem.submissions.filter(x => x.classId !== id);
    save();
  },

  async listStudents(classId) { return mem.students.filter(s => !classId || s.classId === classId).sort((a, b) => (a.no || 0) - (b.no || 0)); },
  async saveStudents(list) { list.forEach(s => { const i = mem.students.findIndex(x => x.code === s.code); i >= 0 ? mem.students[i] = s : mem.students.push(s); }); save(); },
  async deleteStudent(code) { mem.students = mem.students.filter(x => x.code !== code); save(); },

  async listAssignments(classId) { return mem.assignments.filter(a => !classId || a.classId === classId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); },
  async saveAssignment(a) { if (!a.id) { a.id = uid(); a.createdAt = Date.now(); } const i = mem.assignments.findIndex(x => x.id === a.id); i >= 0 ? mem.assignments[i] = a : mem.assignments.push(a); save(); return a; },
  async deleteAssignment(id) { mem.assignments = mem.assignments.filter(x => x.id !== id); save(); },

  async addSubmission(sub, audioBlob) {
    sub.id = uid(); sub.createdAt = Date.now();
    if (audioBlob) sub.hasLocalAudio = await idbPut(sub.id, audioBlob);
    mem.submissions.push(sub); save(); return sub;
  },
  async updateSubmission(id, patch) { const s = mem.submissions.find(x => x.id === id); if (s) Object.assign(s, patch); save(); },
  async listSubmissions(f = {}) {
    return mem.submissions.filter(s => (!f.studentId || s.studentId === f.studentId) && (!f.classId || s.classId === f.classId))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
  async deleteSubmission(id) { mem.submissions = mem.submissions.filter(x => x.id !== id); idbDel(id); save(); },
  async getAudioUrl(sub) { if (sub.audioUrl) return sub.audioUrl; const b = await idbGet(sub.id); return b ? URL.createObjectURL(b) : null; },

  async resetAll() { mem = blank(); save(); },
  raw() { return mem; }
};

// ------------------------------------------------------------------
//  FIREBASE (dùng chung cho cả trường)
// ------------------------------------------------------------------
const V = '10.12.2';
let fb = null; // các hàm Firebase đã nạp
async function fbLoad() {
  if (fb) return fb;
  const app = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const auth = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`);
  const fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  let st = null;
  if (SAVE_AUDIO_TO_CLOUD) st = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-storage.js`);
  const a = app.initializeApp(FIREBASE_CONFIG);
  fb = { ...auth, ...fs, st, app: a, auth: auth.getAuth(a), db: fs.getFirestore(a), storage: st ? st.getStorage(a) : null };
  return fb;
}
async function ensureAnon() {
  const f = await fbLoad();
  if (!f.auth.currentUser) await f.signInAnonymously(f.auth);
  return f.auth.currentUser;
}
const col = (name) => fb.collection(fb.db, name);
function authError(e) {
  const c = e && e.code || '';
  const m = {
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng. Nếu cô từng vào bằng Google, bấm "Hoặc đăng nhập bằng Google". Nếu chưa từng đặt mật khẩu, bấm "Lần đầu vào app? Tạo mật khẩu".',
    'auth/wrong-password': 'Mật khẩu không đúng.',
    'auth/user-not-found': 'Email này chưa tạo mật khẩu. Cô bấm "Lần đầu vào app? Tạo mật khẩu".',
    'auth/email-already-in-use': 'Email này đã có tài khoản (có thể cô từng vào bằng Google). Cô bấm "Hoặc đăng nhập bằng Google", hoặc bấm "Quên mật khẩu?" để đặt mật khẩu mới qua email.',
    'auth/invalid-email': 'Email không hợp lệ.',
    'auth/weak-password': 'Mật khẩu phải có 6 chữ số.',
    'auth/too-many-requests': 'Nhập sai quá nhiều lần. Cô đợi vài phút rồi thử lại.',
    'auth/operation-not-allowed': 'Firebase chưa bật đăng nhập Email/Password (Authentication → Sign-in method → Email/Password → Enable).',
    'auth/network-request-failed': 'Không có mạng. Cô kiểm tra kết nối Internet.'
  };
  return new Error(m[c] || (e && e.message) || 'Có lỗi khi đăng nhập.');
}
const docs = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }));

const cloud = {
  mode: 'firebase',
  async init() { await fbLoad(); await new Promise(r => { const u = fb.onAuthStateChanged(fb.auth, () => { u(); r(); }); }); },
  async getSettings() {
    await ensureAnon();
    const d = await fb.getDoc(fb.doc(fb.db, 'settings', 'app'));
    return { model: 'gemini-flash-lite-latest', geminiKey: '', ...(d.exists() ? d.data() : {}) };
  },
  async saveSettings(s) { await fb.setDoc(fb.doc(fb.db, 'settings', 'app'), s, { merge: true }); },

  // Email có trong danh sách cố định hoặc đã được GV quản trị thêm (collection "teachers")
  async isAllowedTeacher(email) {
    email = String(email || '').trim().toLowerCase();
    if (TEACHER_EMAILS.map(e => e.toLowerCase()).includes(email)) return true;
    try { await ensureAnon(); const d = await fb.getDoc(fb.doc(fb.db, 'teachers', email)); return d.exists(); }
    catch { return false; }
  },
  async _asTeacher(user) {
    const email = (user.email || '').toLowerCase();
    if (!(await this.isAllowedTeacher(email))) {
      await fb.signOut(fb.auth);
      throw new Error('Email ' + email + ' chưa được cấp quyền giáo viên. Cô liên hệ giáo viên quản trị để được thêm.');
    }
    return { role: 'teacher', name: user.displayName || email, email, admin: ADMIN_EMAILS.map(e => e.toLowerCase()).includes(email) };
  },
  async teacherLogin(email, pass) {
    email = String(email || '').trim().toLowerCase();
    try {
      const r = await fb.signInWithEmailAndPassword(fb.auth, email, String(pass));
      return await this._asTeacher(r.user);
    } catch (e) { throw authError(e); }
  },
  // Lần đầu vào app: giáo viên có trong danh sách tự đặt mật khẩu 6 số
  async teacherRegister(email, pass) {
    email = String(email || '').trim().toLowerCase();
    if (!(await this.isAllowedTeacher(email))) throw new Error('Email ' + email + ' chưa được cấp quyền giáo viên. Cô liên hệ giáo viên quản trị để được thêm.');
    try {
      const r = await fb.createUserWithEmailAndPassword(fb.auth, email, String(pass));
      return await this._asTeacher(r.user);
    } catch (e) { throw authError(e); }
  },
  async teacherResetPassword(email) {
    try { await fb.sendPasswordResetEmail(fb.auth, String(email || '').trim().toLowerCase()); }
    catch (e) { throw authError(e); }
  },
  async teacherGoogleLogin() {
    const r = await fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider());
    return await this._asTeacher(r.user);
  },
  async listTeachers() {
    const extra = docs(await fb.getDocs(col('teachers'))).map(t => ({ email: t.id, addedAt: t.addedAt, fixed: false }));
    const fixed = TEACHER_EMAILS.map(e => ({ email: e.toLowerCase(), fixed: true }));
    return [...fixed, ...extra.filter(t => !fixed.some(f => f.email === t.email))];
  },
  async addTeacher(email) {
    email = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Email không hợp lệ.');
    await fb.setDoc(fb.doc(fb.db, 'teachers', email), { addedAt: Date.now() });
  },
  async removeTeacher(email) { await fb.deleteDoc(fb.doc(fb.db, 'teachers', email)); },
  async studentLogin(code) {
    const u = await ensureAnon();
    const c = String(code).trim().toUpperCase();
    const d = await fb.getDoc(fb.doc(fb.db, 'students', c));
    if (!d.exists()) throw new Error('Không tìm thấy mã học sinh này. Em hỏi lại cô giáo nhé.');
    await fb.setDoc(fb.doc(fb.db, 'sessions', u.uid), { studentId: c, at: Date.now() });
    return { role: 'student', ...d.data(), code: c };
  },
  async logout() { try { await fb.signOut(fb.auth); } catch { /* bỏ qua */ } },

  async listClasses() { return docs(await fb.getDocs(col('classes'))).sort((a, b) => a.name.localeCompare(b.name)); },
  async saveClass(c) { if (!c.id) c.id = uid(); await fb.setDoc(fb.doc(fb.db, 'classes', c.id), c); return c; },
  async deleteClass(id) {
    for (const s of await this.listStudents(id)) await fb.deleteDoc(fb.doc(fb.db, 'students', s.code));
    for (const a of await this.listAssignments(id)) await fb.deleteDoc(fb.doc(fb.db, 'assignments', a.id));
    for (const s of await this.listSubmissions({ classId: id })) await fb.deleteDoc(fb.doc(fb.db, 'submissions', s.id));
    await fb.deleteDoc(fb.doc(fb.db, 'classes', id));
  },

  async listStudents(classId) {
    const q = classId ? fb.query(col('students'), fb.where('classId', '==', classId)) : col('students');
    return docs(await fb.getDocs(q)).map(s => ({ ...s, code: s.id })).sort((a, b) => (a.no || 0) - (b.no || 0));
  },
  async saveStudents(list) { for (const s of list) await fb.setDoc(fb.doc(fb.db, 'students', s.code), s); },
  async deleteStudent(code) { await fb.deleteDoc(fb.doc(fb.db, 'students', code)); },

  async listAssignments(classId) {
    await ensureAnon();
    const q = classId ? fb.query(col('assignments'), fb.where('classId', '==', classId)) : col('assignments');
    return docs(await fb.getDocs(q)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  },
  async saveAssignment(a) { if (!a.id) { a.id = uid(); a.createdAt = Date.now(); } await fb.setDoc(fb.doc(fb.db, 'assignments', a.id), a); return a; },
  async deleteAssignment(id) { await fb.deleteDoc(fb.doc(fb.db, 'assignments', id)); },

  async addSubmission(sub, audioBlob) {
    sub.id = uid(); sub.createdAt = Date.now();
    if (audioBlob && fb.storage) {
      try {
        const r = fb.st.ref(fb.storage, `audio/${sub.classId}/${sub.id}.wav`);
        await fb.st.uploadBytes(r, audioBlob, { contentType: 'audio/wav' });
        sub.audioUrl = await fb.st.getDownloadURL(r);
      } catch (e) { console.warn('Không lưu được file âm thanh', e); }
    }
    await fb.setDoc(fb.doc(fb.db, 'submissions', sub.id), sub);
    return sub;
  },
  async updateSubmission(id, patch) { await fb.updateDoc(fb.doc(fb.db, 'submissions', id), patch); },
  async listSubmissions(f = {}) {
    let q = col('submissions');
    if (f.studentId) q = fb.query(q, fb.where('studentId', '==', f.studentId));
    else if (f.classId) q = fb.query(q, fb.where('classId', '==', f.classId));
    return docs(await fb.getDocs(q)).sort((a, b) => b.createdAt - a.createdAt);
  },
  async deleteSubmission(id) { await fb.deleteDoc(fb.doc(fb.db, 'submissions', id)); },
  async getAudioUrl(sub) { return sub.audioUrl || null; },
  async resetAll() { throw new Error('Với Firebase, cô xoá từng lớp trong mục Quản lí lớp.'); }
};

export const store = USE_FIREBASE ? cloud : local;
export { uid };
