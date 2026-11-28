/* بيانات عامة: الاختبار التشخيصي، المتجر، الأوسمة، الإنجازات القابلة للتأكيد من الأسرة */
K.content.diag = [
  { area: 'deen', label: 'ديني', sections: ['deen'], qs: ['deen-01-1', 'deen-05-1', 'deen-12-3'] },
  { area: 'general', label: 'ثقافتي', sections: ['thaqafa', 'alam'], qs: ['th-01-2', 'al-02-2', 'th-07-1'] },
  { area: 'ulum', label: 'العلوم', sections: ['ulum'], qs: ['ul-01-1', 'ul-06-2', 'ul-04-2'] },
  { area: 'thaka', label: 'الذكاء', sections: ['thaka'], qs: ['tk-01-2', 'tk-04-1', 'tk-05-3'] }
];

K.content.store = [
  { id: 'av:🦄', kind: 'avatar', v: '🦄', name: 'وحيد القرن الملوّن', cost: 60 },
  { id: 'av:🐉', kind: 'avatar', v: '🐉', name: 'التنين الأخضر', cost: 80 },
  { id: 'av:🦖', kind: 'avatar', v: '🦖', name: 'الديناصور', cost: 80 },
  { id: 'av:🐬', kind: 'avatar', v: '🐬', name: 'الدلفين', cost: 60 },
  { id: 'av:🦚', kind: 'avatar', v: '🦚', name: 'الطاووس', cost: 100 },
  { id: 'av:🐯', kind: 'avatar', v: '🐯', name: 'النمر', cost: 100 },
  { id: 'av:🚀', kind: 'avatar', v: '🚀', name: 'الصاروخ', cost: 120 },
  { id: 'frame:gold', kind: 'frame', v: 'gold', name: 'إطار ذهبي', cost: 50 },
  { id: 'frame:rainbow', kind: 'frame', v: 'rainbow', name: 'إطار قوس قزح', cost: 120 },
  { id: 'frame:stars', kind: 'frame', v: 'stars', name: 'إطار النجوم', cost: 90 },
  { id: 'theme:ocean', kind: 'theme', v: 'ocean', name: 'لون المحيط', cost: 40 },
  { id: 'theme:forest', kind: 'theme', v: 'forest', name: 'لون الغابة', cost: 40 },
  { id: 'theme:night', kind: 'theme', v: 'night', name: 'لون السماء الليلية', cost: 70 }
];

K.content.confirmables = [
  { key: 'surah-fatiha', label: 'حفظ سورة الفاتحة', e: '📘' },
  { key: 'surah-ikhlas', label: 'حفظ سورة الإخلاص', e: '📗' },
  { key: 'surah-falaq', label: 'حفظ سورة الفلق', e: '📙' },
  { key: 'surah-nas', label: 'حفظ سورة الناس', e: '📕' },
  { key: 'surah-kawthar', label: 'حفظ سورة الكوثر', e: '📓' },
  { key: 'dua-food', label: 'حفظ دعاء الطعام (بسم الله / الحمد لله)', e: '🍽️' },
  { key: 'wudu', label: 'إتقان الوضوء عمليًا', e: '💧' },
  { key: 'salah', label: 'أداء الصلاة بالطريقة الصحيحة', e: '🕌' }
];

/* الأوسمة: test(p, helpers) */
K.content.badges = [
  { id: 'first', e: '🌟', t: 'الخطوة الأولى', d: 'أكملت أول درس', test: (p) => Object.keys(p.lessons).length >= 1 },
  { id: 'ten', e: '🔟', t: 'مستكشف نشيط', d: 'أكملت 10 دروس', test: (p) => Object.keys(p.lessons).length >= 10 },
  { id: 'deen', e: '🕌', t: 'نجم ديني الجميل', d: 'أكملت كل دروس ديني الجميل', test: (p, h) => h.sectionDone('deen') },
  { id: 'geo', e: '🌍', t: 'خبير الجغرافيا', d: 'أكملت كل دروس حول العالم', test: (p, h) => h.sectionDone('alam') },
  { id: 'animals', e: '🐾', t: 'صديق الحيوانات', d: 'أكملت درس عالم الحيوانات', test: (p) => !!p.lessons['ul-02'] },
  { id: 'science', e: '🔬', t: 'بطل العلوم', d: 'أكملت كل دروس العلوم', test: (p, h) => h.sectionDone('ulum') },
  { id: 'akhlaq', e: '💖', t: 'نجم الأخلاق', d: 'أكملت كل دروس الأخلاق', test: (p, h) => h.sectionDone('akhlaq') },
  { id: 'brain', e: '🧠', t: 'العقل الذهبي', d: 'أكملت كل دروس الذكاء', test: (p, h) => h.sectionDone('thaka') },
  { id: 'stories', e: '📚', t: 'قارئ القصص', d: 'أكملت كل القصص', test: (p, h) => h.sectionDone('qasas') },
  { id: 'master10', e: '💎', t: 'حافظ الكنوز', d: 'أتقنت 10 معلومات', test: (p, h) => h.mastered >= 10 },
  { id: 'review20', e: '🔁', t: 'بطل المراجعة', d: 'راجعت 20 معلومة في موعدها', test: (p) => Object.keys(p.awarded).filter((k) => k.indexOf('rv:') === 0).length >= 20 },
  { id: 'memorize', e: '📖', t: 'الحافظ الصغير', d: 'أكدت الأسرة حفظك لسورة', test: (p) => Object.keys(p.confirmed).some((k) => k.indexOf('surah') === 0) },
  { id: 'family', e: '👨‍👩‍👧', t: 'بطل العائلة', d: 'شاركت في مسابقة عائلية', test: (p) => p.family.games >= 1 },
  { id: 'team', e: '🤜', t: 'روح الفريق', d: 'فزت في تحدٍّ تعاوني', test: (p) => p.family.coopWins >= 1 },
  { id: 'days7', e: '📅', t: 'صديق الكنوز', d: 'تعلّمت في 7 أيام مختلفة', test: (p) => Object.keys(p.log).filter((d) => p.log[d].answers > 0).length >= 7 }
];
