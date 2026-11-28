/* ألعاب تفاعلية مولّدة: بطاقات الذاكرة، المتاهة، الحساب السريع، الأنماط، العواصم والأعلام */
(function () {
  const U = K.ui, G = (K.games = {});

  /* ---------- مولّدات أسئلة (للمسابقات) ---------- */
  G.capitalQs = function (n, world) {
    const pool = K.content.data.arab.concat(world ? K.content.data.world : []);
    return U.shuffle(pool).slice(0, n).map((c) => {
      const wrong = U.shuffle(pool.filter((x) => x[1] !== c[1])).slice(0, 2).map((x) => x[1]);
      return { id: 'cap-' + c[0], t: 'mcq', q: 'ما عاصمة ' + c[0] + ' ' + c[2] + '؟', o: [c[1]].concat(wrong), a: 0, e: 'عاصمة ' + c[0] + ' هي ' + c[1] + '.', lv: 2, s: 'alam', gen: true };
    });
  };
  G.flagQs = function (n) {
    const pool = K.content.data.arab.concat(K.content.data.world);
    return U.shuffle(pool).slice(0, n).map((c) => {
      const wrong = U.shuffle(pool.filter((x) => x[0] !== c[0])).slice(0, 2);
      const o = [c[2]].concat(wrong.map((x) => x[2])), lab = [c[0]].concat(wrong.map((x) => x[0]));
      return { id: 'flag-' + c[0], t: 'pic', q: 'أين علم ' + c[0] + '؟', o: o, lab: lab, a: 0, e: 'هذا علم ' + c[0] + '.', lv: 2, s: 'alam', gen: true };
    });
  };
  G.mathQs = function (n, band) {
    const out = [];
    for (let i = 0; i < n; i++) {
      let a, b, op, ans;
      const r = Math.random();
      if (band === 1) { a = 1 + rnd(9); b = 1 + rnd(9); if (r < 0.6) { op = '+'; ans = a + b; } else { if (b > a) [a, b] = [b, a]; op = '−'; ans = a - b; } }
      else if (band === 2) { if (r < 0.4) { a = 10 + rnd(40); b = 1 + rnd(30); op = '+'; ans = a + b; } else if (r < 0.7) { a = 20 + rnd(50); b = 1 + rnd(19); op = '−'; ans = a - b; } else { a = 2 + rnd(8); b = 2 + rnd(8); op = '×'; ans = a * b; } }
      else { if (r < 0.5) { a = 3 + rnd(10); b = 3 + rnd(10); op = '×'; ans = a * b; } else { b = 2 + rnd(9); ans = 2 + rnd(10); a = b * ans; op = '÷'; } }
      const set = new Set([ans]); while (set.size < 3) set.add(Math.max(0, ans + (rnd(7) - 3) || ans + 5));
      const o = Array.from(set);
      out.push({ id: 'gen-math', t: 'mcq', q: a + ' ' + op + ' ' + b + ' = ؟', o: o, a: 0, e: a + ' ' + op + ' ' + b + ' = ' + ans, gen: true, s: 'thaka' });
    }
    return out;
  };
  G.patternQs = function (n) {
    const sets = [['🔴', '🔵', '🟢'], ['🍎', '🍌', '🍇'], ['⭐', '🌙', '☀️'], ['🐱', '🐶', '🐰'], ['🔺', '⬛', '⚪']];
    const NAMES = { '🔴': 'أحمر', '🔵': 'أزرق', '🟢': 'أخضر', '🍎': 'تفاحة', '🍌': 'موزة', '🍇': 'عنب', '⭐': 'نجمة', '🌙': 'قمر', '☀️': 'شمس', '🐱': 'قطة', '🐶': 'كلب', '🐰': 'أرنب', '🔺': 'مثلث', '⬛': 'مربع', '⚪': 'دائرة' };
    G.PATTERN_NAMES = NAMES;
    const out = [];
    for (let i = 0; i < n; i++) {
      const s = U.pick(sets); const kind = rnd(3);
      const unit = kind === 0 ? [s[0], s[1]] : kind === 1 ? [s[0], s[1], s[2]] : [s[0], s[0], s[1]];
      const len = unit.length * 2 + rnd(unit.length);
      const seq = []; for (let k = 0; k < len; k++) seq.push(unit[k % unit.length]);
      const ans = unit[len % unit.length];
      const o = [ans].concat(s.filter((x) => x !== ans).slice(0, 2));
      out.push({ id: 'gen-pat', t: 'pic', q: seq.join('') + ' ماذا بعد؟', o: o, lab: o.map((x) => NAMES[x]), a: 0, e: 'النمط يتكرر: ' + unit.map((x) => NAMES[x]).join('، '), gen: true, s: 'thaka' });
    }
    return out;
  };
  function rnd(n) { return Math.floor(Math.random() * n); }
  G.speakIntro = function (root) { const s = K.app && K.app.settings(); const b = U.$('.bubble', root); if (b && s && s.autoRead && s.tts !== false) setTimeout(() => { if (b.isConnected) K.audio.play([{ text: U.$('[data-say]', b).dataset.say, voice: 'siraj', el: b }]); }, 400); };

  /* ---------- بطاقات الذاكرة ---------- */
  G.memory = function (root, opts) {
    const sets = { animals: ['🐘', '🦒', '🐢', '🦋', '🐬', '🦉', '🐝', '🦁'], space: ['☀️', '🌙', '🪐', '⭐', '☄️', '🌍', '🚀', '🔭'], fruits: ['🍎', '🍌', '🍇', '🍉', '🍓', '🍍', '🥭', '🍑'] };
    const pairs = opts.band === 1 ? 6 : 8;
    const theme = U.pick(Object.keys(sets));
    const cards = U.shuffle(sets[theme].slice(0, pairs).flatMap((x) => [x, x]));
    let open = [], found = 0, moves = 0, lock = false;
    root.innerHTML = '<div class="game"><div class="game-top"><button class="btn icon" data-act="quit">✖</button><b>🃏 بطاقات الذاكرة</b><span class="moves">المحاولات: 0</span></div>' +
      U.say('اقلب بطاقتين، وحاول أن تجد الصورتين المتشابهتين!') +
      '<div class="mem-grid c' + (pairs === 6 ? 3 : 4) + '">' + cards.map((c, i) => '<button class="mem" data-i="' + i + '" aria-label="بطاقة"><span class="f">❓</span><span class="b">' + c + '</span></button>').join('') + '</div></div>';
    U.$('[data-act=quit]', root).onclick = () => opts.onFinish(null);
    G.speakIntro(root);
    U.$$('.mem', root).forEach((b) => b.onclick = () => {
      if (lock || b.classList.contains('open') || b.classList.contains('done')) return;
      b.classList.add('open'); open.push(b); U.sfx('tap');
      if (open.length === 2) {
        moves++; U.$('.moves', root).textContent = 'المحاولات: ' + moves;
        const [x, y] = open;
        if (cards[x.dataset.i] === cards[y.dataset.i]) {
          x.classList.add('done'); y.classList.add('done'); open = []; found++; U.sfx('match');
          if (found === pairs) setTimeout(() => opts.onFinish({ moves: moves, pairs: pairs }), 600);
        } else { lock = true; setTimeout(() => { x.classList.remove('open'); y.classList.remove('open'); open = []; lock = false; }, 850); }
      }
    });
  };

  /* ---------- المتاهة (مولّدة بخوارزمية البحث بالعمق) ---------- */
  G.maze = function (root, opts) {
    const N = opts.band === 1 ? 5 : opts.band === 2 ? 7 : 9;
    const cells = []; for (let i = 0; i < N * N; i++) cells.push({ w: [1, 1, 1, 1], v: false }); // أعلى، يمين، أسفل، يسار
    const st = [0]; cells[0].v = true;
    const dirs = [[-1, 0, 0, 2], [0, 1, 1, 3], [1, 0, 2, 0], [0, -1, 3, 1]];
    while (st.length) {
      const c = st[st.length - 1], r = Math.floor(c / N), col = c % N;
      const nb = dirs.map((d) => [r + d[0], col + d[1], d[2], d[3]]).filter((d) => d[0] >= 0 && d[0] < N && d[1] >= 0 && d[1] < N && !cells[d[0] * N + d[1]].v);
      if (!nb.length) { st.pop(); continue; }
      const d = U.pick(nb), n = d[0] * N + d[1];
      cells[c].w[d[2]] = 0; cells[n].w[d[3]] = 0; cells[n].v = true; st.push(n);
    }
    let pos = 0, steps = 0; const goal = N * N - 1;
    root.innerHTML = '<div class="game"><div class="game-top"><button class="btn icon" data-act="quit">✖</button><b>🌀 متاهة الكنز</b><span class="moves">الخطوات: 0</span></div>' +
      U.say('ساعد صديقك للوصول إلى الكنز 💎 باستخدام الأسهم!') +
      '<div class="maze" style="--n:' + N + '">' + cells.map((c, i) => '<div class="cell" data-i="' + i + '" style="border-top-width:' + (c.w[0] ? 3 : 0) + 'px;border-left-width:' + (c.w[1] ? 3 : 0) + 'px;border-bottom-width:' + (c.w[2] ? 3 : 0) + 'px;border-right-width:' + (c.w[3] ? 3 : 0) + 'px"></div>').join('') + '</div>' +
      '<div class="pad"><button data-d="0">⬆️</button><div><button data-d="1">⬅️</button><button data-d="3">➡️</button></div><button data-d="2">⬇️</button></div></div>';
    // ملاحظة: الواجهة RTL، لذا عُكس اتجاه الجدران أفقيًا (اليمين البصري = العمود الأصغر)
    const draw = () => { U.$$('.cell', root).forEach((el, i) => el.textContent = i === pos ? opts.avatar : i === goal ? '💎' : ''); };
    draw(); G.speakIntro(root);
    U.$('[data-act=quit]', root).onclick = () => { document.removeEventListener('keydown', key); opts.onFinish(null); };
    const move = (d) => {
      if (cells[pos].w[d]) { U.sfx('select'); return; }
      const r = Math.floor(pos / N), c = pos % N, dd = dirs[d];
      pos = (r + dd[0]) * N + (c + dd[1]); steps++; U.sfx('tap'); U.$('.moves', root).textContent = 'الخطوات: ' + steps; draw();
      if (pos === goal) { document.removeEventListener('keydown', key); setTimeout(() => opts.onFinish({ steps: steps }), 400); }
    };
    // في RTL: العمود 0 يظهر يمينًا؛ زر ➡️ يحرّك نحو العمود الأصغر (dirs[3]) و⬅️ نحو الأكبر (dirs[1])
    U.$$('.pad button', root).forEach((b) => b.onclick = () => move(+b.dataset.d));
    function key(e) { const m = { ArrowUp: 0, ArrowLeft: 1, ArrowDown: 2, ArrowRight: 3 }[e.key]; if (m != null) { e.preventDefault(); move(m); } }
    document.addEventListener('keydown', key);
  };
})();
