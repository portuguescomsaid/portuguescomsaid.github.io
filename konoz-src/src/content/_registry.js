/* سجل المحتوى. كل ملف قسم يستدعي K.addLessons([...]).
   مخطط الدرس:
   { id, s(القسم), unit, lv(1..3), ages, emoji, title, intro, cards:[{e,t,quran?}], example, summary,
     src(المرجع), review('pending'|'approved'), pre:[معرفات دروس], skills:[], story?:{pages:[{e,t}], value},
     media?:{video?:'رابط ملف مرخص محلي'}, q:[سؤال] }
   مخطط السؤال: { id(تلقائي: lessonId-رقم), t: mcq|tf|pic|order|match|fill, q, o, a, e(تفسير), d(1..3), fb?(تعليق لكل خيار), lab?(أسماء الصور) }
   ملاحظة: لا تُعِد ترتيب الأسئلة داخل الدرس بعد النشر لأن المعرّف مبني على الترتيب؛ أضف الجديد في النهاية أو اكتب id صريحًا. */
(function (root) {
  const K = (root.K = root.K || {});
  K.content = K.content || {
    sections: [
      { id: 'deen', title: 'ديني الجميل', world: 'مدينة المعرفة الإسلامية', icon: '🕌', color: '#16a34a', soft: '#dcfce7' },
      { id: 'thaqafa', title: 'ثقافتي العامة', world: 'جزيرة الثقافة', icon: '💡', color: '#f59e0b', soft: '#fef3c7' },
      { id: 'alam', title: 'حول العالم', world: 'رحلة حول الأرض', icon: '🌍', color: '#0ea5e9', soft: '#e0f2fe' },
      { id: 'ulum', title: 'العلوم والطبيعة', world: 'مختبر العلوم', icon: '🔬', color: '#8b5cf6', soft: '#ede9fe' },
      { id: 'thaka', title: 'الذكاء والتفكير', world: 'مدينة الألغاز', icon: '🧩', color: '#ef4444', soft: '#fee2e2' },
      { id: 'akhlaq', title: 'مهارات الحياة والأخلاق', world: 'قرية الأخلاق', icon: '🤝', color: '#ec4899', soft: '#fce7f3' },
      { id: 'qasas', title: 'عالم القصص', world: 'غابة القصص', icon: '📚', color: '#14b8a6', soft: '#ccfbf1' }
    ],
    lessons: [], byId: {}, qById: {}, branchStories: [], diag: [], data: {}
  };
  K.addLessons = function (arr) {
    arr.forEach(function (L) {
      L.review = L.review || 'pending';
      L.pre = L.pre || [];
      L.cards = L.cards || [];
      L.q.forEach(function (q, i) {
        q.id = q.id || L.id + '-' + (i + 1);
        q.lesson = L.id; q.s = L.s; q.lv = q.lv || L.lv; q.d = q.d || L.lv;
        if (K.content.qById[q.id]) throw new Error('duplicate question id ' + q.id);
        K.content.qById[q.id] = q;
      });
      if (K.content.byId[L.id]) throw new Error('duplicate lesson id ' + L.id);
      K.content.byId[L.id] = L;
      K.content.lessons.push(L);
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
