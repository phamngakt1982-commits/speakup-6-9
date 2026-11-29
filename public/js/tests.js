// =====================================================================
//  SPEAKING TEST – bài thi nói 3 phần, khối 6–9 (bám phần Speaking của SGK Global Success)
// =====================================================================
//  Mỗi khối có 4 đề, theo 4 khối Unit của sách (trước mỗi bài Review):
//    Đề 1: Units 1–3 (giữa học kì I)   · Đề 2: Units 4–6 (cuối học kì I)
//    Đề 3: Units 7–9 (giữa học kì II)  · Đề 4: Units 10–12 (cuối học kì II)
//  Mỗi đề:
//    Part 1 – Introduction : 2 câu hỏi về bản thân            (tối đa 1 phút / câu)
//    Part 2 – Topic        : HS chọn 1 trong 2 topic, 1 phút chuẩn bị, nói tối đa 5 phút
//    Part 3 – Discussion   : 3 câu hỏi mở rộng về topic đã chọn (tối đa 1 phút / câu)
//  Cô sửa câu hỏi trực tiếp trong file này.
//
//  Muốn dùng giọng thật thay giọng máy: đặt file mp3 vào thư mục public/audio/ theo tên
//    st9-2-p1-q1.mp3, st9-2-p1-q2.mp3        (Part 1 của đề st9-2)
//    st9-2-A-q1.mp3 … st9-2-A-q3.mp3         (Part 3 của topic A; topic B: st9-2-B-q1.mp3 …)
//    test-part1.mp3, test-part2.mp3, test-talk.mp3, test-part3.mp3, test-end.mp3  (câu lệnh chung)
// =====================================================================

export const TEST_TIME = { intro: 60, prep: 60, topic: 300, extra: 60 };

export const TEST_SAY = {
  part1: 'Part 1. Introduction. Please answer the questions about yourself.',
  part2: 'Part 2. Topic. Please choose one of the two topics.',
  talk: 'Now, talk about your topic.',
  part3: 'Part 3. Now answer some questions about your topic.',
  end: 'Time is up. You have finished the speaking test. Well done!'
};

const TERMS = ['', 'Giữa học kì I', 'Cuối học kì I', 'Giữa học kì II', 'Cuối học kì II'];
const UNITS = ['', 'Units 1–3', 'Units 4–6', 'Units 7–9', 'Units 10–12'];

const T = (grade, no, part1, A, B) => ({
  id: `st${grade}-${no}`, grade, no, kind: 'test',
  unit: `Speaking Test ${no}`, icon: '🎤', title: `${TERMS[no]} · ${UNITS[no]}`, vi: `${A.title} / ${B.title}`,
  term: TERMS[no], units: UNITS[no], part1,
  topics: [{ key: 'A', ...A }, { key: 'B', ...B }],
  // các trường để những trang dùng chung (bảng điểm, giao bài…) hiển thị được
  warmup: [], points: [], extra: [], prompt: '', vocab: [], grammar: '', starter: ''
});

export const SPEAKING_TESTS = [
  // ============================ LỚP 6 ============================
  T(6, 1,
    ['What is your name? How do you spell it?', 'Which school do you go to, and what class are you in?'],
    { unit: 1, title: 'My dream school', prompt: 'Talk about the school you would like to go to.',
      points: ['What kind of school is it? Where is it?', 'What facilities does it have?', 'What subjects and activities can students do there?', 'Why would you like to go to that school?'],
      extra: ['What do you like most about your school now?', 'What do you usually do at break time?', 'Do you like wearing a school uniform? Why or why not?'],
      vocab: ['boarding school', 'international school', 'library', 'computer room', 'playground', 'classmate', 'subject', 'uniform'],
      grammar: 'Present simple; There is / There are; would like to' },
    { unit: 3, title: 'My best friend', prompt: 'Talk about your best friend.',
      points: ['What is his or her name? How did you meet?', 'What does he or she look like?', 'What is he or she like?', 'What do you often do together?'],
      extra: ['Why do you like him or her?', 'What do you and your friends usually do at weekends?', 'Would you like to go to a summer camp with your friends? Why?'],
      vocab: ['tall', 'short hair', 'round face', 'kind', 'funny', 'clever', 'creative', 'summer camp'],
      grammar: 'be / have for appearance; adjectives of personality; present continuous for future plans' }),
  T(6, 2,
    ['Where do you live?', 'Who do you live with?'],
    { unit: 4, title: 'My neighbourhood', prompt: 'Talk about your neighbourhood.',
      points: ['Where is it?', 'What places are there in your neighbourhood?', 'What do you like about it?', 'What do you not like about it?'],
      extra: ['Is your neighbourhood quiet or noisy? Why?', 'What do people in your neighbourhood often do at weekends?', 'Would you like to live in a city or in the countryside? Why?'],
      vocab: ['neighbourhood', 'temple', 'square', 'park', 'railway station', 'crowded', 'peaceful', 'convenient'],
      grammar: 'Comparative adjectives; There is / There are' },
    { unit: 6, title: 'Our Tet holiday', prompt: 'Talk about what you and your family do at Tet.',
      points: ['When is Tet?', 'What does your family do before Tet?', 'What should and shouldn\'t children do at Tet?', 'What do you like most about Tet?'],
      extra: ['What special food do you eat at Tet?', 'What should we do at Tet to have good luck?', 'Which do you like better, Tet or your birthday? Why?'],
      vocab: ['lucky money', 'peach flowers', 'banh chung', 'decorate', 'visit relatives', 'fireworks', 'wish', 'clean the house'],
      grammar: 'should / shouldn\'t; some / any' }),
  T(6, 3,
    ['What do you like to do in your free time?', 'How often do you watch TV?'],
    { unit: 7, title: 'My favourite TV programme', prompt: 'Talk about your favourite TV programme.',
      points: ['What is the programme? Which channel is it on?', 'When is it on?', 'What is it about?', 'Why do you like it?'],
      extra: ['How many hours a day do you watch TV?', 'Is watching TV good for children? Why or why not?', 'Which do you prefer, watching TV or reading books? Why?'],
      vocab: ['channel', 'cartoon', 'game show', 'news', 'educational', 'funny', 'character', 'viewer'],
      grammar: 'Wh-questions; conjunctions and, but, so' },
    { unit: 8, title: 'A famous sportsperson', prompt: 'Talk about a famous sportsperson you like.',
      points: ['Who is he or she?', 'What sport does he or she play?', 'What has he or she won?', 'Why do you like him or her?'],
      extra: ['What sport do you play? How often?', 'Why is it important to do sports?', 'Which sport would you like to try in the future? Why?'],
      vocab: ['football', 'badminton', 'swimming', 'champion', 'match', 'medal', 'score', 'fit'],
      grammar: 'Past simple; imperatives' }),
  T(6, 4,
    ['What is your favourite room in your house? Why?', 'What do you do to help your parents at home?'],
    { unit: 10, title: 'My future house', prompt: 'Talk about your dream house in the future.',
      points: ['What type of house will it be? Where will it be?', 'How many rooms will it have?', 'What appliances will it have?', 'Why do you like it?'],
      extra: ['Will you live in a house or a flat in the future? Why?', 'Would you like to have a robot in your future house? What will it do?', 'Would you like to live on the Moon or under the sea? Why?'],
      vocab: ['villa', 'skyscraper', 'smart TV', 'wireless', 'robot', 'solar energy', 'appliance', 'view'],
      grammar: 'will / won\'t for the future; might for possibility' },
    { unit: 11, title: 'Going green', prompt: 'Talk about what you can do to make our world greener.',
      points: ['What environmental problems are there?', 'What can you do at home?', 'What can you do at school?', 'Why is it important?'],
      extra: ['Do you reuse or recycle things at home? What?', 'What should we do with plastic bags?', 'What will happen if we don\'t protect the environment?'],
      vocab: ['reduce', 'reuse', 'recycle', 'rubbish', 'plastic bag', 'pollution', 'plant trees', 'save energy'],
      grammar: 'Conditional sentences type 1; articles' }),

  // ============================ LỚP 7 ============================
  T(7, 1,
    ['What is your name, and which class are you in?', 'What do you usually do after school?'],
    { unit: 1, title: 'My hobby', prompt: 'Talk about your hobby.',
      points: ['What is your hobby?', 'When did you start it?', 'How often do you do it, and who with?', 'What are the benefits of your hobby?'],
      extra: ['Is your hobby expensive or cheap? Why?', 'Do you think everyone should have a hobby? Why?', 'What new hobby would you like to try in the future?'],
      vocab: ['gardening', 'horse riding', 'making models', 'collecting', 'relaxing', 'patient', 'creative', 'benefit'],
      grammar: 'Present simple; verbs of liking + V-ing' },
    { unit: 3, title: 'Community service', prompt: 'Talk about a community activity you joined or would like to join.',
      points: ['What is the activity?', 'When and where was it?', 'What did you do?', 'Why is it useful?'],
      extra: ['Why do students join community activities?', 'What can students do to help old people in your neighbourhood?', 'Should community service be part of school life? Why?'],
      vocab: ['volunteer', 'donate', 'clean up', 'recycle', 'elderly people', 'homeless', 'community', 'tutor'],
      grammar: 'Past simple' }),
  T(7, 2,
    ['What subject do you like best at school? Why?', 'What kind of music do you like?'],
    { unit: 4, title: 'A musical performance', prompt: 'Talk about a musical performance at your school.',
      points: ['When and where was it?', 'Who performed?', 'What did they perform?', 'How did you feel?'],
      extra: ['Can you play a musical instrument? Which one?', 'Should music and arts be compulsory at school? Why?', 'Which do you prefer, watching a performance live or on TV? Why?'],
      vocab: ['perform', 'concert', 'musical instrument', 'audience', 'singer', 'puppet show', 'exciting', 'talented'],
      grammar: 'Comparison: like, different from, (not) as … as' },
    { unit: 5, title: 'A popular food or drink', prompt: 'Talk about a popular food or drink in your area.',
      points: ['What is it called?', 'What are its ingredients?', 'How do people make or eat it?', 'Why is it popular?'],
      extra: ['What do you usually have for breakfast?', 'Is fast food good for teenagers? Why or why not?', 'What dish would you like to learn to cook? Why?'],
      vocab: ['ingredient', 'noodles', 'pork', 'shrimp', 'sauce', 'delicious', 'tasty', 'healthy'],
      grammar: 'some, a lot of, lots of; How much / How many' }),
  T(7, 3,
    ['How do you go to school every day?', 'How far is it from your house to your school?'],
    { unit: 7, title: 'Obeying traffic rules', prompt: 'Talk about obeying traffic rules.',
      points: ['What traffic rules do you know?', 'Why should we obey traffic rules?', 'What do you do to stay safe on the road?', 'What traffic problems are there in your area?'],
      extra: ['Is the traffic in your area busy? When?', 'What should you do when the traffic light is yellow?', 'How can we reduce traffic jams in big cities?'],
      vocab: ['traffic light', 'helmet', 'pavement', 'zebra crossing', 'seat belt', 'traffic jam', 'obey', 'dangerous'],
      grammar: 'It as subject for distance; should / shouldn\'t' },
    { unit: 8, title: 'A film I have watched', prompt: 'Talk about a film you have watched.',
      points: ['What is the name of the film? What type of film is it?', 'When and where did you watch it?', 'What is it about?', 'What do you think of it?'],
      extra: ['Who do you usually watch films with?', 'Do you prefer watching films at the cinema or at home? Why?', 'Should children watch horror films? Why or why not?'],
      vocab: ['comedy', 'cartoon', 'science fiction', 'horror film', 'plot', 'actor', 'gripping', 'moving'],
      grammar: 'Connectors: although, however' }),
  T(7, 4,
    ['How do you usually travel when you go on holiday?', 'What do you use electricity for at home?'],
    { unit: 10, title: 'Energy sources', prompt: 'Talk about an energy source.',
      points: ['What energy source is it?', 'How do we use it?', 'What are its advantages?', 'What are its disadvantages?'],
      extra: ['What do you do to save energy at home?', 'Which energy source is the best for the future? Why?', 'Why should we use less coal and oil?'],
      vocab: ['solar energy', 'wind power', 'hydro power', 'coal', 'renewable', 'non-renewable', 'cheap', 'pollution'],
      grammar: 'Present continuous' },
    { unit: 12, title: 'An English-speaking country', prompt: 'Talk about an English-speaking country you know or would like to visit.',
      points: ['What is the country? Where is it?', 'What is its capital, and what famous places are there?', 'What are its people and culture like?', 'Why would you like to visit it?'],
      extra: ['Why is learning English important?', 'Have you ever talked with a foreigner? Where?', 'What would you like to do if you visited that country?'],
      vocab: ['capital', 'landmark', 'kangaroo', 'castle', 'native speaker', 'unique', 'friendly', 'scenery'],
      grammar: 'Articles; question words' }),

  // ============================ LỚP 8 ============================
  T(8, 1,
    ['Could you tell me a little about yourself?', 'What do you usually do in your free time?'],
    { unit: 1, title: 'Leisure time with my family', prompt: 'Talk about the leisure activities you do with your family.',
      points: ['What activities do you do together?', 'When and how often do you do them?', 'Which activity do you like most? Why?', 'How do these activities help your family?'],
      extra: ['Do you prefer spending your free time with your family or your friends? Why?', 'Do you think teenagers spend too much time on screens?', 'What new activity would you like to do with your family?'],
      vocab: ['leisure', 'hang out', 'DIY', 'board game', 'bond', 'relax', 'screen time', 'outdoor activities'],
      grammar: 'Verbs of liking + gerund / to-infinitive' },
    { unit: 2, title: 'Life in my village or town', prompt: 'Talk about the village or town where you live.',
      points: ['Where is it, and what does it look like?', 'What do people there do?', 'What do you like about living there?', 'How has it changed recently?'],
      extra: ['Would you prefer to live in the countryside or in a city? Why?', 'What do children in the countryside often do in their free time?', 'What can be done to make life in the countryside better?'],
      vocab: ['countryside', 'harvest', 'paddy field', 'peaceful', 'vast', 'friendly', 'pick fruit', 'cattle'],
      grammar: 'Comparative forms of adverbs' }),
  T(8, 2,
    ['Where is your hometown?', 'What festivals are there in your area?'],
    { unit: 4, title: 'An ethnic group of Viet Nam', prompt: 'Talk about an ethnic group of Viet Nam that you know.',
      points: ['What is the group called, and where do they live?', 'What are their houses like?', 'What are their costumes, customs or festivals like?', 'What do you find most interesting about them?'],
      extra: ['Why should we preserve the cultures of ethnic groups?', 'Have you ever visited a place where an ethnic group lives?', 'What type of home would you like to live in? Why?'],
      vocab: ['ethnic group', 'stilt house', 'communal house', 'costume', 'terraced field', 'custom', 'unique', 'minority'],
      grammar: 'Yes/No and Wh-questions; countable and uncountable nouns' },
    { unit: 5, title: 'A family custom or tradition', prompt: 'Talk about a custom or tradition of your family.',
      points: ['What is the custom or tradition?', 'When does your family do it?', 'What do people do?', 'Why is it important to your family?'],
      extra: ['Is it important to keep family traditions? Why?', 'Which traditions do young people in Viet Nam still follow?', 'Which Vietnamese custom would you like to tell foreign friends about? Why?'],
      vocab: ['custom', 'tradition', 'worship', 'ancestor', 'gathering', 'reunion', 'family meal', 'respect'],
      grammar: 'Articles a, an, the; zero article' }),
  T(8, 3,
    ['Do you like going shopping? Why or why not?', 'What do you do to protect the environment at home?'],
    { unit: 7, title: 'Protecting the environment', prompt: 'Talk about an environmental problem in your area and how to solve it.',
      points: ['What is the problem?', 'What are its causes?', 'What are its effects?', 'What can we do to solve it?'],
      extra: ['What can students do to protect the environment at school?', 'Should plastic bags be banned? Why?', 'Why are national parks important?'],
      vocab: ['pollution', 'carbon footprint', 'habitat', 'endangered species', 'litter', 'protect', 'eco-friendly', 'national park'],
      grammar: 'Complex sentences with adverb clauses of time' },
    { unit: 8, title: 'A shopping place', prompt: 'Talk about a shopping place you like.',
      points: ['Where is it?', 'What does it sell?', 'How often do you go there, and who with?', 'Why do you like it?'],
      extra: ['Do you prefer shopping online or in shops? Why?', 'Do you think teenagers spend too much money on shopping?', 'What are the good things about open-air markets?'],
      vocab: ['shopping centre', 'open-air market', 'bargain', 'discount', 'price tag', 'convenience store', 'browse', 'shopaholic'],
      grammar: 'Adverbs of frequency; present simple for future' }),
  T(8, 4,
    ['How do you usually keep in touch with your friends?', 'What piece of technology do you use every day?'],
    { unit: 10, title: 'Communication in the future', prompt: 'Talk about a way of communicating and its advantages and disadvantages.',
      points: ['What is the way of communicating?', 'How do people use it?', 'What are its advantages?', 'What are its disadvantages?'],
      extra: ['How do you think people will communicate in the future?', 'Is face-to-face communication still important? Why?', 'Should students be allowed to use mobile phones at school? Why?'],
      vocab: ['video conference', 'social media', 'emoji', 'telepathy', 'face-to-face', 'instant', 'convenient', 'misunderstanding'],
      grammar: 'Future continuous' },
    { unit: 11, title: 'Science and technology', prompt: 'Talk about a technology or an invention that is important to you.',
      points: ['What is it?', 'How does it work or how do you use it?', 'How does it help people?', 'What would life be like without it?'],
      extra: ['Which invention is the most important in history, in your opinion? Why?', 'Can technology have bad effects on teenagers? How?', 'What would you like to invent in the future?'],
      vocab: ['invention', 'inventor', 'robot', 'artificial intelligence', 'fingerprint scanner', 'online learning', 'useful', 'develop'],
      grammar: 'Reported speech (statements)' }),

  // ============================ LỚP 9 ============================
  T(9, 1,
    ['Could you introduce yourself briefly?', 'What do you like most about the place where you live?'],
    { unit: 1, title: 'A local speciality', prompt: 'Talk about a speciality or a traditional craft of your local area.',
      points: ['What is it?', 'How is it made?', 'Why is it special?', 'How can we promote it to visitors?'],
      extra: ['Who are the community helpers in your area?', 'How can young people help their local community?', 'Should traditional crafts be preserved? Why?'],
      vocab: ['speciality', 'handicraft', 'artisan', 'pottery', 'craft village', 'attraction', 'promote', 'pass down'],
      grammar: 'Question words before to-infinitives; phrasal verbs' },
    { unit: 2, title: 'City life', prompt: 'Talk about the problems of city life and their solutions.',
      points: ['What problems do people in cities have?', 'What causes these problems?', 'What can we do to solve them?', 'Would you like to live in a big city? Why?'],
      extra: ['What do you like most about city life?', 'What can teenagers do to make their city better?', 'Would you prefer to live in a big city or a small town in the future? Why?'],
      vocab: ['traffic jam', 'pollution', 'crowded', 'noisy', 'public transport', 'liveable', 'facility', 'downtown'],
      grammar: 'Double comparatives; phrasal verbs' }),
  T(9, 2,
    ['Could you tell me a little about yourself and your family?', 'What do you often do in your free time?'],
    { unit: 4, title: 'Life in the past', prompt: 'Talk about life in the past.',
      points: ['How did people live in the past (houses, food, clothes)?', 'How did they travel and work?', 'How did children play and study?', 'How is life today different from life in the past?'],
      extra: ['What did your grandparents tell you about their childhood?', 'Do you think life in the past was better than life today? Why?', 'Which tradition from the past should we keep? Why?'],
      vocab: ['used to', 'thatched house', 'oil lamp', 'barefoot', 'folk game', 'extended family', 'generation', 'modern'],
      grammar: 'used to; wish + past simple' },
    { unit: 5, title: 'My most memorable experience', prompt: 'Talk about your most memorable experience.',
      points: ['What was the experience, and when did it happen?', 'Where were you, and who were you with?', 'What happened?', 'How did you feel, and what did you learn from it?'],
      extra: ['Do you like trying new experiences? Why or why not?', 'What experience would you like to have in the future?', 'Is it better to have new experiences with friends or with family? Why?'],
      vocab: ['memorable', 'unforgettable', 'thrilling', 'embarrassing', 'experience', 'challenge', 'proud', 'learn a lesson'],
      grammar: 'Present perfect; past simple; adjectives with -ed / -ing' }),
  T(9, 3,
    ['Have you travelled anywhere interesting recently?', 'How long have you been learning English?'],
    { unit: 7, title: 'A natural wonder', prompt: 'Talk about a natural wonder that you know or have visited.',
      points: ['What is it called, and where is it?', 'What is it like?', 'What can visitors do there?', 'How can we protect it?'],
      extra: ['Why do many tourists visit natural wonders?', 'What should tourists do to protect natural wonders?', 'Which natural wonder in the world would you like to visit? Why?'],
      vocab: ['natural wonder', 'cave', 'bay', 'landscape', 'breathtaking', 'magnificent', 'explore', 'preserve'],
      grammar: 'Relative clauses (who, which, that); conditional type 2' },
    { unit: 8, title: 'My travel experience', prompt: 'Talk about a trip you have taken.',
      points: ['Where did you go, and when?', 'Who did you go with?', 'What did you do there?', 'How did you feel about the trip?'],
      extra: ['Do you prefer package tours or travelling on your own? Why?', 'What are the benefits of travelling?', 'How can tourism affect local people?'],
      vocab: ['package tour', 'destination', 'itinerary', 'sightseeing', 'souvenir', 'accommodation', 'local cuisine', 'relaxing'],
      grammar: 'Past simple; past continuous; present perfect' }),
  T(9, 4,
    ['What electronic device do you use most every day?', 'What do you do to protect the environment?'],
    { unit: 11, title: 'An important electronic device', prompt: 'Talk about an electronic device which is important to you.',
      points: ['What is the device?', 'What do you use it for?', 'Why is it important to you?', 'What are its disadvantages?'],
      extra: ['How much time do you spend on electronic devices every day?', 'Should teenagers have their own smartphones? Why or why not?', 'What electronic device do you think will be popular in the future?'],
      vocab: ['smartphone', 'laptop', 'tablet', 'smartwatch', 'app', 'convenient', 'addicted', 'screen time'],
      grammar: 'Reported speech (Yes/No questions); relative pronouns' },
    { unit: 12, title: 'My future job', prompt: 'Talk about the job you want to do in the future.',
      points: ['What job do you want to do?', 'What does the job involve?', 'What skills and qualities does it need?', 'Why do you want to do this job?'],
      extra: ['Who influences your career choice the most?', 'Is vocational training a good choice after secondary school? Why or why not?', 'What should students do now to prepare for their future jobs?'],
      vocab: ['career', 'vocational school', 'qualification', 'skill', 'well-paid', 'rewarding', 'demanding', 'passionate'],
      grammar: 'Relative clauses; conjunctions: so that, in order to' })
];

export const testsOf = (g) => SPEAKING_TESTS.filter(t => t.grade === Number(g));
export const testById = (id) => SPEAKING_TESTS.find(t => t.id === id);
export const isTestId = (id) => /^st\d-\d+$/.test(String(id || ''));

// Các bước của bài thi (theo topic HS đã chọn) – dùng để phát câu hỏi, ghi mốc thời gian và chấm điểm
export function testSteps(test, key) {
  const tp = test.topics.find(x => x.key === key) || test.topics[0];
  const steps = [];
  test.part1.forEach((q, i) => steps.push({ part: 1, no: i + 1, label: `Part 1 · Question ${i + 1}`, text: q, max: TEST_TIME.intro, audioKey: `${test.id}-p1-q${i + 1}` }));
  steps.push({ part: 2, no: 1, label: `Part 2 · Topic: ${tp.title}`, text: tp.prompt, points: tp.points, max: TEST_TIME.topic, audioKey: 'test-talk' });
  tp.extra.forEach((q, i) => steps.push({ part: 3, no: i + 1, label: `Part 3 · Question ${i + 1}`, text: q, max: TEST_TIME.extra, audioKey: `${test.id}-${tp.key}-q${i + 1}` }));
  return steps;
}
