// Chấm bài nói bằng Gemini (nghe trực tiếp file âm thanh).
//  • Bài thi nói / bài nộp: 4 tiêu chí × 0,5 = tổng 2 điểm, đối chiếu khung CEFR theo khối lớp.
//  • AI Speaking: thang 10 điểm theo chuẩn người bản ngữ, kèm bài nói mẫu để HS nghe và luyện lại.
import { GRADES, EXTRA_INTRO } from './topics.js';
import { blobToBase64 } from './audio.js';

export const CRITERIA = [
  { key: 'pronunciation', vi: 'Phát âm', en: 'Pronunciation' },
  { key: 'grammar', vi: 'Ngữ pháp', en: 'Grammar' },
  { key: 'content', vi: 'Nội dung', en: 'Content' },
  { key: 'fluency', vi: 'Trôi chảy', en: 'Fluency' }
];

export const CRITERIA10 = [
  { key: 'pronunciation', vi: 'Phát âm & ngữ điệu', en: 'Pronunciation & Intonation' },
  { key: 'fluency', vi: 'Trôi chảy & mạch lạc', en: 'Fluency & Coherence' },
  { key: 'vocabulary', vi: 'Vốn từ', en: 'Lexical Resource' },
  { key: 'grammar', vi: 'Ngữ pháp', en: 'Grammatical Range & Accuracy' }
];

export function band(total) {
  if (total >= 1.75) return { label: 'Tốt', cls: 'good' };
  if (total >= 1.25) return { label: 'Khá', cls: 'fair' };
  if (total >= 1) return { label: 'Đạt', cls: 'pass' };
  return { label: 'Chưa đạt', cls: 'fail' };
}
export function band10(total) {
  if (total >= 9) return { label: 'Gần như người bản ngữ', cls: 'good' };
  if (total >= 7.5) return { label: 'Rất tốt', cls: 'good' };
  if (total >= 6) return { label: 'Khá', cls: 'fair' };
  if (total >= 4.5) return { label: 'Trung bình', cls: 'pass' };
  return { label: 'Cần cố gắng', cls: 'fail' };
}

const RUBRIC = `
SCORING SCALE (the speaking part is worth 2 points in total).
Score EACH of the 4 criteria with exactly one of: 0, 0.25, 0.5.
1. Pronunciation – 0.5: clear, mostly correct sounds and word stress, natural enough intonation, easy to understand, only a few minor errors. 0.25: quite a lot of sound/stress errors, the listener must make an effort. 0: serious errors, mostly not understandable / no speech.
2. Grammar – 0.5: uses the target structures of the unit, most sentences correct, minor errors do not affect meaning. 0.25: simple sentences, frequent errors but meaning is still clear. 0: many errors, mainly isolated words/phrases, no real sentences.
3. Content – 0.5: answers every question relevantly, the topic talk covers the guiding points with examples/reasons, suitable vocabulary. 0.25: on topic but some questions not answered, missing ideas, too short or limited vocabulary. 0: off topic / almost no content.
4. Fluency – 0.5: speaks fairly smoothly, uses linking words, answers are long enough. 0.25: many hesitations, broken speech or clearly too short. 0: very broken, far too short / no speech.
total_2 = the sum of the 4 scores (maximum 2).`;

const ERR_ITEMS = {
  type: 'OBJECT',
  properties: { said: { type: 'STRING' }, correct: { type: 'STRING' }, explanation_vi: { type: 'STRING' }, type: { type: 'STRING', description: 'phát âm / ngữ pháp / từ vựng / nội dung' }, ipa: { type: 'STRING' } },
  required: ['said', 'correct', 'explanation_vi', 'type']
};

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_valid_answer: { type: 'BOOLEAN', description: 'false if silent, not English, not a student speaking, or totally unrelated to the task' },
    invalid_reason_vi: { type: 'STRING' },
    transcript: { type: 'STRING' },
    duration_seconds: { type: 'NUMBER' },
    scores: {
      type: 'OBJECT',
      properties: { pronunciation: { type: 'NUMBER' }, grammar: { type: 'NUMBER' }, content: { type: 'NUMBER' }, fluency: { type: 'NUMBER' } },
      required: ['pronunciation', 'grammar', 'content', 'fluency']
    },
    cefr_level: { type: 'STRING', description: 'Pre-A1, A1, A2, B1 or B2' },
    meets_target: { type: 'STRING', description: 'đạt / chưa đạt / vượt' },
    general_comment: { type: 'STRING' },
    general_comment_vi: { type: 'STRING' },
    detailed_comments: {
      type: 'OBJECT',
      properties: { pronunciation: { type: 'STRING' }, grammar: { type: 'STRING' }, content: { type: 'STRING' }, fluency: { type: 'STRING' } },
      required: ['pronunciation', 'grammar', 'content', 'fluency']
    },
    per_question: {
      type: 'ARRAY', description: 'one item per question of the test, in order',
      items: { type: 'OBJECT', properties: { no: { type: 'NUMBER' }, answered: { type: 'BOOLEAN' }, transcript: { type: 'STRING' }, comment_vi: { type: 'STRING' } }, required: ['no', 'answered', 'comment_vi'] }
    },
    errors: { type: 'ARRAY', items: ERR_ITEMS },
    tips: { type: 'ARRAY', items: { type: 'STRING' } },
    sample_answer: { type: 'STRING' },
    needs_teacher_review: { type: 'BOOLEAN' },
    review_reason: { type: 'STRING' }
  },
  required: ['is_valid_answer', 'transcript', 'scores', 'cefr_level', 'meets_target', 'general_comment', 'general_comment_vi', 'detailed_comments', 'errors', 'tips', 'sample_answer', 'needs_teacher_review']
};

const fmtS = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

function testBlock(topic, ctx) {
  if (ctx?.kind === 'exam' && ctx.steps) {
    return `TEST FORMAT (turn-based speaking test). The recording contains the student's answers ONLY, one after another, separated by about 1 second of silence. The questions were played to the student by the app (they are NOT in the recording):
${ctx.steps.map((s, i) => {
    const m = ctx.marks?.[i];
    return `- Question ${s.no} (${s.part === 'warmup' ? 'warm-up' : s.part === 'topic' ? 'TOPIC TALK' : 'extra question about the topic talk'}, max ${fmtS(s.max)}): "${s.text}"${s.points ? ` Guiding points: ${s.points.join(' | ')}` : ''}${m ? ` → answer at ${fmtS(m.start)}–${fmtS(m.end)} (${m.length}s)` : ''}`;
  }).join('\n')}
Before questions 5 and 6 the app said: "${EXTRA_INTRO}"
Question 4 (topic talk) is the most important part. Answers to questions 1–3 and 5–6 can be short (1–4 sentences) but must be relevant.
Fill per_question with one item for each question (no 1–6): answered=false if the student said nothing relevant; transcript of that answer; a short Vietnamese comment.`;
  }
  return `TEST FORMAT: the student uploaded a pre-recorded video/audio. It may contain answers to the questions below and/or a talk about the topic. Assess whatever is relevant.
WARM-UP QUESTIONS: ${topic.warmup.join(' | ')}
TOPIC TALK: ${topic.prompt} Guiding points: ${topic.points.join(' | ')}
EXTRA QUESTIONS: ${topic.extra.join(' | ')}
Leave per_question empty.`;
}

function buildPrompt(topic, duration, ctx) {
  const g = GRADES[topic.grade];
  return `You are an experienced, kind EFL speaking examiner for Vietnamese lower-secondary students (age 11–15).
Listen to the attached audio recording of a Grade ${topic.grade} student and assess it.

STUDENT LEVEL: Grade ${topic.grade}, textbook "Tiếng Anh ${topic.grade} – Global Success". Target CEFR level: ${g.target}.
Judge the student against what is expected of a Grade ${topic.grade} student, NOT against adult or native standards.
UNIT ${topic.no}: ${topic.title}
TARGET GRAMMAR: ${topic.grammar}
SUGGESTED VOCABULARY: ${topic.vocab.join(', ')}
Expected length of the topic talk: about ${g.minSec}–${g.maxSec} seconds or more. Total length of the recording: ${Math.round(duration)} seconds.
${testBlock(topic, ctx)}
${RUBRIC}

INSTRUCTIONS
- First write an accurate transcript of exactly what the student said (keep their mistakes; mark unclear words as [unclear]).
- If the recording is silent, not English, clearly not a student answering, or totally unrelated to the task, set is_valid_answer=false, all scores 0, and explain why in invalid_reason_vi (Vietnamese).
- Estimate cefr_level from the CEFR spoken-production descriptors and set meets_target to "đạt", "chưa đạt" or "vượt" compared with the target ${g.target}.
- general_comment: 3–4 encouraging sentences in simple English, strengths first, then what to improve. general_comment_vi: the same idea in Vietnamese.
- detailed_comments: for each criterion, 2–3 specific sentences in English with evidence from the transcript, followed by a short Vietnamese explanation in brackets.
- errors: the most important mistakes that must be corrected (max 10): what the student said, the correct version, a short explanation in Vietnamese, the type ("phát âm", "ngữ pháp", "từ vựng" or "nội dung"); for pronunciation errors add the correct IPA.
- tips: 2–4 concrete tips (in Vietnamese) for next time.
- sample_answer: a short model topic talk at Grade ${topic.grade} level (${g.target}), about ${Math.round(g.maxSec * 1.6)} words.
- needs_teacher_review = true if you are unsure (poor audio, possible reading from a script, very short answer).
- Never be rude; never compare the student with others.
Return ONLY JSON that follows the schema.`;
}

const ALLOWED = [0, 0.25, 0.5];
const snap = (x) => { const n = Number(x) || 0; return ALLOWED.reduce((a, b) => Math.abs(b - n) < Math.abs(a - n) ? b : a, 0); };

export function normalise(r) {
  const s = r.scores || {};
  const scores = {};
  CRITERIA.forEach(c => { scores[c.key] = r.is_valid_answer === false ? 0 : snap(s[c.key]); });
  const total = CRITERIA.reduce((a, c) => a + scores[c.key], 0);
  return { ...r, scores, total_2: Math.round(total * 100) / 100, errors: r.errors || [], tips: r.tips || [], per_question: r.per_question || [] };
}

// ------------------------------------------------------------------ gọi Gemini
async function callGemini(settings, prompt, wav, schema) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: 'audio/wav', data: await blobToBase64(wav) } }] }],
    generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: schema }
  };
  const model = settings.model || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.geminiKey }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error?.message || ('Lỗi ' + res.status));
      const text = j.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      return { parsed: JSON.parse(text), model };
    } catch (e) { lastErr = e; }
  }
  const err = new Error('Hệ thống chấm đang bận, em thử lại sau ít phút nhé. (' + (lastErr?.message || '') + ')');
  err.retryable = true;
  throw err;
}

function tooQuiet(duration, rms, minSec) {
  if (duration < minSec) return `Bài nói quá ngắn (dưới ${minSec} giây). Em ghi âm lại nhé.`;
  if (rms < 0.003) return 'File gần như im lặng, không nghe thấy tiếng nói. Em kiểm tra micro và ghi âm lại nhé.';
  return '';
}

// ------------------------------------------------------------------ chấm bài thi / bài nộp (thang 2)
export async function scoreSpeech({ wav, duration, rms, topic, settings, ctx }) {
  const bad = tooQuiet(duration, rms, 10);
  if (bad) {
    return normalise({
      is_valid_answer: false, invalid_reason_vi: bad,
      transcript: '', scores: {}, cefr_level: '-', meets_target: 'chưa đạt', general_comment: '', general_comment_vi: '',
      detailed_comments: {}, errors: [], tips: [], sample_answer: '', needs_teacher_review: false, local_check: true
    });
  }
  if (!settings.geminiKey) return demoResult(topic, duration, ctx);
  const { parsed, model } = await callGemini(settings, buildPrompt(topic, duration, ctx), wav, SCHEMA);
  return { ...normalise(parsed), model, duration_seconds: Math.round(duration) };
}

// Khi chưa có khoá Gemini: trả kết quả MẪU để cô xem thử giao diện (không phải điểm thật).
function demoResult(topic, duration, ctx) {
  const g = GRADES[topic.grade];
  const enough = duration >= g.minSec;
  const per = ctx?.kind === 'exam' ? (ctx.steps || []).map((s, i) => ({ no: s.no, answered: (ctx.marks?.[i]?.length || 0) >= 2, transcript: '', comment_vi: (ctx.marks?.[i]?.length || 0) >= 2 ? 'Kết quả mẫu: em đã trả lời câu này.' : 'Kết quả mẫu: em chưa trả lời câu này.' })) : [];
  return {
    ...normalise({
      is_valid_answer: true,
      transcript: '(Chế độ thử: chưa có khoá Gemini nên app chưa nghe được bài nói. Đây là kết quả MẪU để xem giao diện.)',
      scores: { pronunciation: 0.5, grammar: 0.25, content: enough ? 0.5 : 0.25, fluency: enough ? 0.5 : 0.25 },
      cefr_level: g.targetLevel, meets_target: 'đạt',
      general_comment: 'This is a sample result. Your answers are on topic and quite clear. Try to use more linking words and check your verb forms.',
      general_comment_vi: 'Đây là kết quả mẫu. Các câu trả lời đúng chủ đề, khá rõ ràng. Em nên dùng thêm từ nối và kiểm tra dạng của động từ.',
      detailed_comments: {
        pronunciation: 'Most words are clear. Pay attention to final sounds. (Phần lớn từ rõ; chú ý âm cuối.)',
        grammar: 'Some verb forms are not correct. (Một số động từ chia chưa đúng.)',
        content: 'You answer the main questions. (Em trả lời được các câu hỏi chính.)',
        fluency: 'You speak quite smoothly with a few pauses. (Em nói khá trôi chảy, còn vài chỗ ngập ngừng.)'
      },
      per_question: per,
      errors: [
        { said: 'She go to school by bike.', correct: 'She goes to school by bike.', explanation_vi: 'Chủ ngữ ngôi thứ ba số ít, động từ thêm -es.', type: 'ngữ pháp' },
        { said: 'interesting /ɪnˈtrestɪŋ/', correct: 'interesting', explanation_vi: 'Trọng âm rơi vào âm tiết đầu.', type: 'phát âm', ipa: '/ˈɪntrəstɪŋ/' }
      ],
      tips: ['Dùng từ nối: first, then, finally.', 'Trả lời đủ các ý gợi ý của câu 4.', 'Luyện đọc to từ vựng gợi ý trước khi nói.'],
      sample_answer: topic.starter + ' …',
      needs_teacher_review: true, review_reason: 'Kết quả mẫu – chưa có khoá Gemini.'
    }),
    demo: true, duration_seconds: Math.round(duration)
  };
}

// ------------------------------------------------------------------ AI SPEAKING (thang 10, chuẩn bản ngữ)
const SCHEMA10 = {
  type: 'OBJECT',
  properties: {
    is_valid_answer: { type: 'BOOLEAN' },
    invalid_reason_vi: { type: 'STRING' },
    transcript: { type: 'STRING' },
    scores: {
      type: 'OBJECT', description: 'each criterion from 0 to 2.5, steps of 0.25',
      properties: { pronunciation: { type: 'NUMBER' }, fluency: { type: 'NUMBER' }, vocabulary: { type: 'NUMBER' }, grammar: { type: 'NUMBER' } },
      required: ['pronunciation', 'fluency', 'vocabulary', 'grammar']
    },
    cefr_level: { type: 'STRING' },
    native_likeness_vi: { type: 'STRING', description: 'one Vietnamese sentence: how close the speech is to a native speaker' },
    general_comment_vi: { type: 'STRING' },
    criteria_comments: {
      type: 'OBJECT',
      properties: { pronunciation: { type: 'STRING' }, fluency: { type: 'STRING' }, vocabulary: { type: 'STRING' }, grammar: { type: 'STRING' } },
      required: ['pronunciation', 'fluency', 'vocabulary', 'grammar']
    },
    errors: { type: 'ARRAY', items: ERR_ITEMS },
    improvements: { type: 'ARRAY', items: { type: 'STRING' }, description: 'step-by-step improvement plan in Vietnamese' },
    better_phrases: {
      type: 'ARRAY', description: 'more natural native expressions the student could use',
      items: { type: 'OBJECT', properties: { instead_of: { type: 'STRING' }, native: { type: 'STRING' }, meaning_vi: { type: 'STRING' } }, required: ['instead_of', 'native', 'meaning_vi'] }
    },
    model_speech: { type: 'STRING', description: 'model talk in natural native English for the student to listen to and repeat' },
    model_speech_vi: { type: 'STRING', description: 'Vietnamese translation of the model talk' }
  },
  required: ['is_valid_answer', 'transcript', 'scores', 'cefr_level', 'native_likeness_vi', 'general_comment_vi', 'criteria_comments', 'errors', 'improvements', 'better_phrases', 'model_speech', 'model_speech_vi']
};

function buildPrompt10(topic, duration, shadowText) {
  const g = GRADES[topic.grade];
  return `You are an expert English speaking coach and examiner. Listen to the attached recording of a Vietnamese Grade ${topic.grade} student (textbook "Tiếng Anh ${topic.grade} – Global Success", school target ${g.target}).
TASK: ${topic.prompt} Guiding points: ${topic.points.join(' | ')}
UNIT ${topic.no}: ${topic.title}. Useful vocabulary: ${topic.vocab.join(', ')}. Grammar of the unit: ${topic.grammar}.
Recording length: ${Math.round(duration)} seconds.
${shadowText ? `The student is practising by repeating this MODEL TALK. Compare what they say with it, word by word, and focus feedback on pronunciation, stress, intonation, linking and rhythm:\n"""${shadowText}"""\n` : ''}
SCORING: score on a 10-point scale measured against NATIVE-SPEAKER STANDARDS (10 = sounds like an educated native speaker of the same age). Be honest and accurate, not generous, but always kind and encouraging.
Score each criterion from 0 to 2.5 in steps of 0.25 (the total is out of 10):
- pronunciation (Pronunciation & Intonation): individual sounds, final sounds, word stress, sentence stress, intonation, linking, rhythm.
- fluency (Fluency & Coherence): speed, pauses, fillers, self-correction, logical order, linking devices, length.
- vocabulary (Lexical Resource): range, precision, collocations, natural idiomatic expressions.
- grammar (Grammatical Range & Accuracy): variety of structures and accuracy.
If the recording is silent, not English or unrelated to the task, set is_valid_answer=false, all scores 0 and explain in invalid_reason_vi.

FEEDBACK (all explanations in Vietnamese, English examples in English):
- transcript: exactly what the student said, keeping mistakes.
- cefr_level and native_likeness_vi.
- general_comment_vi: 3–5 sentences, strengths first, then the main weaknesses.
- criteria_comments: for each criterion 2–3 specific sentences in Vietnamese with evidence from the transcript.
- errors: every important mistake (max 12) with said / correct / explanation_vi / type ("phát âm", "ngữ pháp", "từ vựng" or "trôi chảy"); add IPA for pronunciation errors.
- improvements: 4–6 concrete steps the student should practise next.
- better_phrases: 3–6 more natural native ways to say things the student said.
- model_speech: ${shadowText ? 'repeat the same model talk (you may correct it slightly if needed).' : `a model talk for this task in natural, fluent native English, using the student's own ideas where possible, appropriate for a ${topic.grade + 5}-year-old student but natural, about ${Math.round(g.maxSec * 1.8)} words, clear sentences that are easy to repeat.`}
- model_speech_vi: Vietnamese translation of model_speech.
Return ONLY JSON that follows the schema.`;
}

const snap10 = (x) => Math.max(0, Math.min(2.5, Math.round((Number(x) || 0) * 4) / 4));
export function normalise10(r) {
  const s = r.scores || {};
  const scores = {};
  CRITERIA10.forEach(c => { scores[c.key] = r.is_valid_answer === false ? 0 : snap10(s[c.key]); });
  const total = CRITERIA10.reduce((a, c) => a + scores[c.key], 0);
  return { ...r, scores, total_10: Math.round(total * 100) / 100, errors: r.errors || [], improvements: r.improvements || [], better_phrases: r.better_phrases || [] };
}

export async function scoreAISpeaking({ wav, duration, rms, topic, settings, shadowText }) {
  const bad = tooQuiet(duration, rms, 5);
  if (bad) return normalise10({ is_valid_answer: false, invalid_reason_vi: bad, transcript: '', scores: {}, local_check: true });
  if (!settings.geminiKey) return demo10(topic, shadowText);
  const { parsed, model } = await callGemini(settings, buildPrompt10(topic, duration, shadowText), wav, SCHEMA10);
  return { ...normalise10(parsed), model, duration_seconds: Math.round(duration) };
}

function demo10(topic, shadowText) {
  const model = shadowText || `Hello everyone. Today I would like to talk about ${topic.title.toLowerCase()}. This is only a sample model talk to show how the page works. When your teacher adds a Gemini key, the AI will write a real model talk for you, using your own ideas. Then you can listen to it, repeat it sentence by sentence, and record yourself again.`;
  return {
    ...normalise10({
      is_valid_answer: true,
      transcript: '(Chế độ thử: chưa có khoá Gemini nên app chưa nghe được bài nói. Đây là kết quả MẪU để xem giao diện.)',
      scores: { pronunciation: 1.5, fluency: 1.5, vocabulary: 1.75, grammar: 1.5 },
      cefr_level: GRADES[topic.grade].targetLevel,
      native_likeness_vi: 'Kết quả mẫu: người bản ngữ hiểu được em nhưng vẫn nhận ra giọng Việt rõ.',
      general_comment_vi: 'Đây là kết quả mẫu. Em nói đúng chủ đề và có ý rõ ràng. Cần chú ý âm cuối, trọng âm và nối âm để nghe tự nhiên hơn.',
      criteria_comments: {
        pronunciation: 'Kết quả mẫu: em hay bỏ âm cuối /s/, /t/; trọng âm một số từ chưa đúng.',
        fluency: 'Kết quả mẫu: còn ngập ngừng giữa các câu; nên dùng từ nối first, then, also.',
        vocabulary: 'Kết quả mẫu: dùng được từ vựng của Unit, có thể thêm cụm từ tự nhiên hơn.',
        grammar: 'Kết quả mẫu: câu đơn là chủ yếu, nên thử câu ghép với because, so, although.'
      },
      errors: [
        { said: 'I like play badminton.', correct: 'I like playing badminton.', explanation_vi: 'Sau like dùng V-ing (hoặc to V).', type: 'ngữ pháp' },
        { said: 'sport /spo/', correct: 'sport', explanation_vi: 'Không bỏ âm cuối /t/.', type: 'phát âm', ipa: '/spɔːt/' }
      ],
      improvements: ['Nghe bài mẫu 3 lần, lần 1 chỉ nghe, lần 2 đọc thầm theo, lần 3 nói theo (shadowing).', 'Ghi âm lại và so sánh âm cuối với bài mẫu.', 'Học thuộc 5 cụm từ ở bảng "Cách nói tự nhiên hơn".', 'Nói lại cả bài trong 1 phút không nhìn chữ.'],
      better_phrases: [{ instead_of: 'It is very good.', native: 'It’s absolutely brilliant.', meaning_vi: 'Nó thật tuyệt vời.' }, { instead_of: 'I very like it.', native: 'I’m really into it.', meaning_vi: 'Mình rất thích nó.' }],
      model_speech: model,
      model_speech_vi: '(Bản dịch mẫu – khi có khoá Gemini, AI sẽ dịch bài mẫu sang tiếng Việt.)'
    }),
    demo: true
  };
}
