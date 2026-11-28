/* محرك الأنشطة القابل لإعادة الاستخدام: يعرض أي سؤال حسب نوعه، ويقرأه صوتيًا بالترتيب الظاهر على الشاشة، ويدير جلسات الأسئلة */
(function () {
  const U = K.ui, E = (K.engine = {}), AU = K.audio;

  function answerText(q) {
    if (q.t === 'tf') return q.a ? 'صح' : 'خطأ';
    if (q.t === 'order') return q.o.join(' ← ');
    if (q.t === 'match') return q.o.map((p) => p[0] + ' = ' + p[1]).join('، ');
    if (q.t === 'pic') return q.o[q.a] + ' ' + ((q.lab && q.lab[q.a]) || '');
    return q.o[q.a];
  }
  E.answerText = answerText;
  E.spokenAnswer = (q) => q.t === 'pic' && q.lab ? q.lab[q.a] : q.t === 'order' ? q.o.join('، ثم ') : q.t === 'match' ? q.o.map((p) => p[0] + ': ' + p[1]).join('، ') : answerText(q);

  /* بناء طابور القراءة من عناصر الشاشة الفعلية بترتيبها الحالي (بعد الخلط العشوائي) */
  E.readItems = function (el, q) {
    const qt = U.$('.q-text', el);
    const isMath = q.id === 'gen-math';
    const items = [isMath ? { text: q.q, units: AU.mathUnits(q.q), el: qt, pause: 750 } : { text: q.q.replace('___', '...'), el: qt, pause: 750 }];
    const optText = (b) => b.dataset.say || b.textContent;
    if (q.t === 'order') {
      items.push({ text: 'رتّب هذه العناصر.', pause: 500 });
      U.$$('.chip', el).forEach((b, i) => items.push({ text: 'العنصر ' + AU.ordinal(i) + ': ' + optText(b), el: b, pause: 500 }));
    } else if (q.t === 'match') {
      U.$$('[data-l]', el).forEach((b, i) => items.push({ text: (i ? '' : 'في الجهة الأولى: ') + optText(b), el: b, pause: 450 }));
      U.$$('[data-r]', el).forEach((b, i) => items.push({ text: (i ? '' : 'وفي الجهة الثانية: ') + optText(b), el: b, pause: 450 }));
    } else {
      U.$$('.opt', el).forEach((b, i) => items.push({ text: 'الخيار ' + AU.ordinal(i) + ': ' + optText(b), el: b, pause: 550 }));
    }
    return items;
  };
  E.spokenText = function (q) { return q.q; };

  /* يعرض السؤال داخل el، ويستدعي done(correct, chosenIndex) بعد أن يجيب الطفل */
  E.renderQuestion = function (el, q, done) {
    let answered = false;
    const finish = (ok, idx) => { if (answered) return; answered = true; AU.stop(); done(ok, idx); };
    const wrap = (inner, i) => '<div class="opt-wrap">' + inner + '<button class="opt-say" data-oi="' + i + '" aria-label="استمع إلى هذا الخيار">🔊</button></div>';
    const head = '<div class="q-head"><p class="q-text">' + U.esc(q.t === 'fill' ? q.q.replace('___', '<<B>>') : q.q).replace('&lt;&lt;B&gt;&gt;', '<span class="blank">؟</span>') + '</p></div>' +
      '<div class="q-audio"><button class="aq" data-aq="read" aria-label="اقرأ السؤال والخيارات">🔊 <span>استمع</span></button><button class="aq" data-aq="pause" aria-label="إيقاف مؤقت" disabled>⏸️</button></div>';
    let body = '';
    if (q.t === 'mcq' || q.t === 'fill') {
      const order = U.shuffle(q.o.map((_, i) => i));
      body = '<div class="opts">' + order.map((i) => wrap('<button class="opt" data-i="' + i + '">' + U.esc(q.o[i]) + '</button>', i)).join('') + '</div>';
    } else if (q.t === 'tf') {
      body = '<div class="opts two">' + wrap('<button class="opt tf" data-v="1" data-say="صح">✅ صح</button>', 0) + wrap('<button class="opt tf" data-v="0" data-say="خطأ">❌ خطأ</button>', 1) + '</div>';
    } else if (q.t === 'pic') {
      const order = U.shuffle(q.o.map((_, i) => i));
      body = '<div class="opts pics">' + order.map((i) => { const lab = (q.lab && q.lab[i]) || q.o[i];
        return wrap('<button class="opt pic" data-i="' + i + '" data-say="' + U.esc(lab) + '" aria-label="' + U.esc(lab) + '"><span class="pic-e">' + U.esc(q.o[i]) + '</span>' + (q.lab ? '<small>' + U.esc(q.lab[i]) + '</small>' : '') + '</button>', i); }).join('') + '</div>';
    } else if (q.t === 'order') {
      let sh = U.shuffle(q.o.map((_, i) => i));
      if (sh.every((v, i) => v === i) && sh.length > 1) sh = sh.slice(1).concat(sh[0]);
      body = '<p class="muted">اضغط على العناصر بالترتيب الصحيح</p><ol class="seq"></ol><div class="opts chips">' +
        sh.map((i) => '<button class="opt chip" data-i="' + i + '">' + U.esc(q.o[i]) + '</button>').join('') +
        '</div><div class="row"><button class="btn ghost" data-act="reset">↺ من جديد</button></div>';
    } else if (q.t === 'match') {
      const right = U.shuffle(q.o.map((_, i) => i));
      body = '<p class="muted">اضغط على عنصر من اليمين ثم ما يناسبه من اليسار</p><div class="match"><div class="col L">' +
        q.o.map((p, i) => '<button class="opt m" data-l="' + i + '">' + U.esc(p[0]) + '</button>').join('') + '</div><div class="col R">' +
        right.map((i) => '<button class="opt m" data-r="' + i + '">' + U.esc(q.o[i][1]) + '</button>').join('') + '</div></div>';
    }
    el.innerHTML = head + body;

    /* ---- التحكم الصوتي ---- */
    const readBtn = U.$('[data-aq=read]', el), pauseBtn = U.$('[data-aq=pause]', el);
    const readAll = () => AU.play(E.readItems(el, q), { force: true });
    readBtn.onclick = () => { AU.unlock(); readAll(); };
    pauseBtn.onclick = () => AU.toggle();
    const off = AU.onState((st) => {
      if (!pauseBtn.isConnected) { off(); return; }
      pauseBtn.disabled = !st.speaking; pauseBtn.textContent = st.paused ? '▶️' : '⏸️';
      pauseBtn.setAttribute('aria-label', st.paused ? 'استكمال' : 'إيقاف مؤقت');
    });
    U.$$('.opt-say', el).forEach((s) => s.onclick = (e) => {
      e.stopPropagation(); AU.unlock();
      const b = s.previousElementSibling;
      AU.play([{ text: b.dataset.say || b.textContent, el: b, pause: 100 }], { force: true });
    });
    E._readAll = readAll; // للاختبارات

    if (q.t === 'mcq' || q.t === 'fill' || q.t === 'pic') {
      U.$$('.opt', el).forEach((b) => b.onclick = () => {
        if (answered) return;
        const i = +b.dataset.i, ok = i === q.a;
        b.classList.add(ok ? 'right' : 'wrong');
        if (!ok) { const r = el.querySelector('.opt[data-i="' + q.a + '"]'); if (r) r.classList.add('right'); }
        if (q.t === 'fill') { const bl = U.$('.blank', el); if (bl) { bl.textContent = q.o[q.a]; bl.classList.add('filled'); } }
        U.$$('.opt, .opt-say', el).forEach((x) => x.disabled = true);
        finish(ok, i);
      });
    } else if (q.t === 'tf') {
      U.$$('.opt', el).forEach((b) => b.onclick = () => {
        const v = b.dataset.v === '1', ok = v === q.a;
        b.classList.add(ok ? 'right' : 'wrong');
        U.$$('.opt, .opt-say', el).forEach((x) => x.disabled = true);
        finish(ok, v ? 0 : 1);
      });
    } else if (q.t === 'order') {
      const seq = []; const ol = U.$('.seq', el);
      const draw = () => { ol.innerHTML = seq.map((i) => '<li>' + U.esc(q.o[i]) + '</li>').join(''); };
      U.$$('.chip', el).forEach((b) => b.onclick = () => {
        if (answered || b.disabled) return;
        AU.stop(); U.sfx('select'); seq.push(+b.dataset.i); b.disabled = true; b.classList.add('used'); draw();
        if (seq.length === q.o.length) {
          const ok = seq.every((v, i) => v === i);
          ol.classList.add(ok ? 'right' : 'wrong');
          if (!ok) ol.insertAdjacentHTML('afterend', '<p class="correct-seq">الترتيب الصحيح: ' + U.esc(q.o.join(' ← ')) + '</p>');
          U.$('[data-act=reset]', el).disabled = true;
          finish(ok);
        }
      });
      U.$('[data-act=reset]', el).onclick = () => { seq.length = 0; draw(); U.$$('.chip', el).forEach((b) => { b.disabled = false; b.classList.remove('used'); }); };
    } else if (q.t === 'match') {
      let selL = null, mistakes = 0, matched = 0;
      U.$$('[data-l]', el).forEach((b) => b.onclick = () => {
        if (b.classList.contains('right')) return;
        AU.stop(); U.$$('[data-l]', el).forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); selL = +b.dataset.l; U.sfx('select');
      });
      U.$$('[data-r]', el).forEach((b) => b.onclick = () => {
        if (selL == null || b.classList.contains('right')) return;
        const L = el.querySelector('[data-l="' + selL + '"]');
        if (+b.dataset.r === selL) {
          L.classList.remove('sel'); L.classList.add('right'); b.classList.add('right'); L.disabled = b.disabled = true;
          matched++; selL = null; U.sfx('match');
          if (matched === q.o.length) finish(mistakes === 0);
        } else {
          mistakes++; b.classList.add('shake'); U.sfx('wrong'); setTimeout(() => b.classList.remove('shake'), 500);
        }
      });
    }
    const s = K.app && K.app.settings();
    if (s && s.autoRead && s.tts !== false) setTimeout(() => { if (el.isConnected && !answered) readAll(); }, 350);
  };

  /* جلسة أسئلة عامة. opts: {questions, requeue, onAnswer(q, ok) => points, onFinish(results), onQuit, header(q), timer} */
  E.session = function (root, opts) {
    const queue = opts.questions.slice(); const results = []; const retried = {};
    let idx = 0, streak = 0; const total = queue.length;
    root.innerHTML = '<div class="session"><div class="sess-top"><button class="btn icon" data-act="quit" aria-label="خروج">✖</button>' +
      '<div class="progress"><i></i></div><span class="sess-count"></span></div><div class="sess-who"></div><div class="q-card"></div><div class="feedback"></div></div>';
    const card = U.$('.q-card', root), fb = U.$('.feedback', root), bar = U.$('.progress i', root);
    U.$('[data-act=quit]', root).onclick = () => { AU.stop(); (opts.onQuit || opts.onFinish)(results, true); };
    let timer = null;
    function next() {
      clearInterval(timer); AU.stop();
      if (idx >= queue.length) { opts.onFinish(results, false); return; }
      const q = queue[idx];
      bar.style.width = Math.round((idx / queue.length) * 100) + '%';
      U.$('.sess-count', root).textContent = Math.min(idx + 1, queue.length) + ' / ' + queue.length;
      U.$('.sess-who', root).innerHTML = opts.header ? opts.header(q, idx) : '';
      fb.innerHTML = ''; fb.className = 'feedback';
      E.renderQuestion(card, q, (ok, chosen) => {
        clearInterval(timer);
        const pts = opts.onAnswer ? opts.onAnswer(q, ok) || 0 : 0;
        results.push({ q: q, ok: ok, retry: !!retried[q.id] });
        streak = ok ? streak + 1 : 0;
        U.sfx(ok ? 'correct' : 'wrong');
        if (pts) setTimeout(() => U.sfx('points'), 420);
        let extra = '', extraSay = '';
        if (!ok && q.fb && chosen != null && q.fb[chosen]) { extra = '<p>' + U.esc(q.fb[chosen]) + '</p>'; extraSay = q.fb[chosen]; }
        else if (ok && q.fb && q.fb[q.a]) { extra = '<p>' + U.esc(q.fb[q.a]) + '</p>'; extraSay = q.fb[q.a]; }
        let again = '';
        if (!ok && opts.requeue && !retried[q.id]) { retried[q.id] = true; queue.push(q); again = '<p class="muted">🔁 سنعود إلى هذا السؤال بعد قليل</p>'; }
        const phrase = AU.phrase(ok ? (streak >= 3 && streak % 3 === 0 ? 'streak' : 'correct') : 'wrong');
        fb.className = 'feedback show ' + (ok ? 'good' : 'bad');
        fb.innerHTML = '<div class="fb-row">' + U.mascot(ok ? 'happy' : 'sad', 54) + '<div><b class="fb-phrase">' + U.esc(phrase) + '</b>' +
          (pts ? ' <span class="pts">+' + pts + ' ⭐</span>' : '') +
          (!ok ? '<p class="fb-ans">الإجابة الصحيحة: <b>' + U.esc(answerText(q)) + '</b></p>' : '') + extra +
          (q.e ? '<p class="explain">💡 ' + U.esc(q.e) + '</p>' : '') + again +
          '</div></div><div class="row fb-actions"><button class="btn ghost" data-act="hear">🔊 استمع للشرح</button><button class="btn primary" data-act="next">التالي ←</button></div>';
        // ما يقوله سراج = ما يظهر على الشاشة
        const sayItems = [{ text: phrase, voice: 'siraj', el: U.$('.fb-phrase', fb), pause: 450 }];
        if (!ok) sayItems.push({ text: 'الإجابة الصحيحة: ' + E.spokenAnswer(q), el: U.$('.fb-ans', fb), pause: 400 });
        if (extraSay) sayItems.push({ text: extraSay, pause: 350 });
        if (q.e) sayItems.push(q.id === 'gen-math' ? { text: q.e, units: AU.mathUnits(q.e), el: U.$('.explain', fb), pause: 200 } : { text: q.e, el: U.$('.explain', fb), pause: 200 });
        U.$('[data-act=hear]', fb).onclick = () => AU.play(sayItems, { force: true });
        U.$('[data-act=next]', fb).onclick = () => { idx++; next(); };
        U.$('[data-act=next]', fb).focus({ preventScroll: true });
        fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        const s = K.app && K.app.settings();
        if (s && s.tts !== false) setTimeout(() => { if (fb.isConnected && fb.classList.contains('show') && !AU.speaking) AU.play(s.autoRead ? sayItems : sayItems.slice(0, 1)); }, 650);
      });
      if (opts.timer) {
        const sec = opts.timer; let left = sec;
        card.insertAdjacentHTML('afterbegin', '<div class="timer"><i style="width:100%"></i></div>');
        const tb = U.$('.timer i', card);
        timer = setInterval(() => {
          if (AU.speaking) return; // لا يجري المؤقت أثناء قراءة السؤال
          left -= 0.25; tb.style.width = Math.max(0, (left / sec) * 100) + '%';
          if (left <= 0) {
            clearInterval(timer); U.$$('.opt, .opt-say', card).forEach((b) => b.disabled = true);
            fb.className = 'feedback show bad';
            results.push({ q: q, ok: false, timeout: true }); if (opts.onAnswer) opts.onAnswer(q, false);
            fb.innerHTML = '<p><b>⏰ انتهى الوقت، لا بأس!</b></p><p>الإجابة: <b>' + U.esc(answerText(q)) + '</b></p><button class="btn primary wide" data-act="next">التالي ←</button>';
            U.$('[data-act=next]', fb).onclick = () => { idx++; next(); };
          }
        }, 250);
      }
    }
    next();
    return { total: total };
  };
})();
