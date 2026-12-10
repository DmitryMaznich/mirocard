// Интерактив полной страницы: живое задание на первом экране и демо «два экрана».
(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. живое задание: экран темы «Сложение в столбик» ----------
     Порт ColumnArithmeticTask (src/topics/renderers/column_addition/index.jsx):
     этап 1 — собрать столбик (цифры, знак, черта), этап 2 — решить
     (единицы → перенос → десятки). Классы и размеры — как в приложении. */
  var reward = document.getElementById('reward');
  var screen = document.getElementById('colScreen');
  var notebook = document.getElementById('colNotebook');
  var kb = document.getElementById('colKb');
  var hintEl = document.getElementById('colHint');
  var dimmer = document.getElementById('colDimmer');
  var hintToggle = document.getElementById('colHintToggle');
  function fmt(s, o) { return String(s).replace(/\{(\w+)\}/g, function (_, k) { return o[k]; }); }

  // три примера, как серия в сессии: каждый решённый — звезда, три звезды — награда
  function makeTask(top, bottom) {
    var u = { top: top % 10, bottom: bottom % 10, carryIn: 0 };
    var t = { top: Math.floor(top / 10), bottom: Math.floor(bottom / 10), carryIn: u.top + u.bottom >= 10 ? 1 : 0 };
    var steps = [{ cellType: 'result', position: 'units', digit: (u.top + u.bottom) % 10 }];
    if (t.carryIn) steps.push({ cellType: 'carry', position: 'tens', digit: 1 });
    steps.push({ cellType: 'result', position: 'tens', digit: t.top + t.bottom + t.carryIn });
    return {
      top: top, bottom: bottom, result: top + bottom, digits: 2, columns: { units: u, tens: t }, steps: steps,
      // порядок сборки, как formSteps: верхнее слева направо, знак, нижнее, черта
      form: [
        { key: 'top:tens', value: t.top, place: 'pTopTens' }, { key: 'top:units', value: u.top, place: 'pTopUnits' },
        { key: 'sign', value: '+' },
        { key: 'bottom:tens', value: t.bottom, place: 'pBotTens' }, { key: 'bottom:units', value: u.bottom, place: 'pBotUnits' },
        { key: 'line', value: null }
      ]
    };
  }
  var TASKS = [makeTask(38, 45), makeTask(52, 34), makeTask(27, 16)];
  var taskIdx = 0, starsWon = 0, TASK = TASKS[0], FORM = TASK.form;
  var starEls = document.querySelectorAll('#appStars .app-star');
  var counter = document.getElementById('appCounter');
  var bigStar = document.getElementById('bigStar');
  var GRID_COL = { units: 4, tens: 3 };
  var st, cs = 44, bs = 44;

  function startTask(i, hints) {
    taskIdx = i; TASK = TASKS[i]; FORM = TASK.form;
    st = { phase: 'form', formIdx: 0, stepIdx: 0, form: {}, filled: {}, solved: false, shake: null, hints: hints };
    counter.textContent = (i + 1) + ' / ' + TASKS.length;
    notebook.setAttribute('aria-label', TASK.top + ' + ' + TASK.bottom);
    render();
  }
  function paintStars() {
    starEls.forEach(function (el, i) { el.classList.toggle('is-lit', i < starsWon); });
    document.getElementById('appStars').setAttribute('aria-label', '★ ' + starsWon + ' / ' + TASKS.length);
  }
  /* награда, как RewardVideoModal в приложении: случайное видео из списка
     родителя, чёрный экран без управления, оранжевая полоса и обратный отсчёт.
     В демо две минуты «проходят» за несколько секунд. */
  var vrRun = 0, VR_SECONDS = 120, VR_DEMO_MS = 8000;
  // список «Видео-награды», как в форме ученика: длинный, прокручивается и
  // останавливается на случайной ссылке. Для каждой — своя «сцена» в плеере.
  // три настоящих ролика (landing/video): i — строка в списке vrTitles
  var VR_CLIPS = [{ i: 0, src: 'video/reward-1' }, { i: 7, src: 'video/reward-2' }, { i: 3, src: 'video/reward-3' }];
  var VR_ROW = 50, VR_LAPS = 3;
  var vrStrip = document.getElementById('vrStrip');
  var vrBar = document.getElementById('vrBar'), vrTime = document.getElementById('vrTime');
  var vrVideo = document.getElementById('vrVideo'), vrToast = document.getElementById('vrToast');
  var vrClip = document.getElementById('vrClip'), vrWatchBtn = document.getElementById('vrWatchBtn');
  var vrCanWebm = !!vrClip.canPlayType && vrClip.canPlayType('video/webm; codecs="vp9"') !== '';
  function vrTitles() { return String(heroT('vrTitles')).split('|'); }
  function vrBuild() {
    var t = vrTitles(), html = '';
    for (var lap = 0; lap < VR_LAPS; lap++) t.forEach(function (title, i) {
      html += '<li class="vr-row" data-i="' + i + '"><span class="vr-row__title">▶ ' + title + '</span><span class="vr-row__x" aria-hidden="true">✕</span></li>';
    });
    vrStrip.innerHTML = html;
    document.getElementById('vrCount').textContent = fmt(heroT('vrCount'), { n: t.length });
  }
  vrBuild();
  onHeroLang(vrBuild);
  function vrPhase(p) { reward.setAttribute('data-phase', p); }
  function vrFmt(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2); }
  function playReward() {
    var run = ++vrRun;
    var alive = function () { return run === vrRun; };
    var wait = function (ms, fn) { setTimeout(function () { if (alive()) fn(); }, reduce ? 0 : ms); };
    var n = vrTitles().length, clip = VR_CLIPS[Math.floor(Math.random() * VR_CLIPS.length)], pick = clip.i;
    vrClip.pause(); vrClip.preload = 'auto';
    vrClip.poster = clip.src + '-poster.webp';
    vrClip.src = clip.src + (vrCanWebm ? '.webm' : '.mp4');
    reward.classList.remove('is-pressed');
    Array.prototype.forEach.call(vrStrip.children, function (r) { r.classList.remove('is-chosen'); });
    vrStrip.getAnimations().forEach(function (a) { a.cancel(); });
    vrStrip.style.transform = 'translateY(0)';
    vrBar.style.width = '100%'; vrTime.textContent = vrFmt(VR_SECONDS);
    vrPhase('intro'); reward.classList.add('is-on');
    wait(1500, function () {
      vrPhase('pick');
      // строка-победитель — в последнем «круге», по центру рамки
      var target = (VR_LAPS - 1) * n + pick;
      var reel = vrStrip.parentNode, mid = reel.clientHeight / 2 - 22; // 22 = половина высоты строки
      var y = -(target * VR_ROW - mid);
      var land = function () {
        vrStrip.style.transform = 'translateY(' + y + 'px)';
        vrStrip.children[target].classList.add('is-chosen');
        wait(1100, showWatch);
      };
      if (reduce) return land();
      var anim = vrStrip.animate([
        { transform: 'translateY(' + mid + 'px)' },
        { transform: 'translateY(' + y + 'px)' }
      ], { duration: 2600, easing: 'cubic-bezier(.12,.6,.2,1)', fill: 'forwards' });
      anim.onfinish = function () { if (alive()) land(); };
    });
    // как в приложении: окно с красной кнопкой; в демо её «нажимает ребёнок»
    // (палец и нажатие в последние полсекунды), настоящий клик тоже работает
    function showWatch() {
      document.getElementById('vrWatchTitle').textContent = vrTitles()[pick];
      vrPhase('watch');
      vrWatchBtn.onclick = function () { if (alive()) { vrWatchBtn.onclick = null; startVideo(); } };
      wait(1300, function () { reward.classList.add('is-pressed'); });
      wait(1800, function () { if (vrWatchBtn.onclick) { vrWatchBtn.onclick = null; startVideo(); } });
    }
    function startVideo() {
      vrPhase('play');
      try { vrClip.currentTime = 0; } catch (e) {}
      var p = vrClip.play(); if (p && p.catch) p.catch(function () {});
      if (reduce) return finish();
      var t0 = performance.now();
      var tick = function (now) {
        if (!alive()) return;
        var k = Math.min(1, (now - t0) / VR_DEMO_MS);
        vrBar.style.width = (100 - k * 100) + '%';
        vrTime.textContent = vrFmt(VR_SECONDS * (1 - k));
        if (k < 1) requestAnimationFrame(tick); else wait(300, finish);
      };
      requestAnimationFrame(tick);
    }
    function finish() {
      vrClip.pause();
      vrPhase('end');
      document.getElementById('again').focus({ preventScroll: true });
    }
  }
  // как в приложении: касания видео ничего не делают — только объясняем почему
  var vrToastTimer = 0;
  vrVideo.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    vrToast.classList.add('is-on');
    clearTimeout(vrToastTimer);
    vrToastTimer = setTimeout(function () { vrToast.classList.remove('is-on'); }, 1600);
  });

  function reset() {
    vrRun++;
    vrClip.pause();
    reward.classList.remove('is-on'); vrPhase('intro');
    bigStar.hidden = true; bigStar.className = 'big-star';
    starsWon = 0; paintStars();
    startTask(0, true);
  }

  // большая звезда: вспыхивает в центре, потом улетает в свою ячейку наверху
  function celebrate() {
    var slot = starEls[starsWon];
    starsWon++;
    var done = function () {
      bigStar.hidden = true; bigStar.className = 'big-star';
      paintStars();
      slot.classList.remove('is-gain'); void slot.offsetWidth; slot.classList.add('is-gain');
      if (starsWon < TASKS.length) setTimeout(function () { startTask(taskIdx + 1, st.hints); }, reduce ? 0 : 450);
      else setTimeout(playReward, reduce ? 0 : 600);
    };
    if (reduce) return done();
    bigStar.hidden = false; bigStar.className = 'big-star is-on';
    setTimeout(function () {
      var body = bigStar.querySelector('.big-star__body');
      var b = body.getBoundingClientRect(), r = slot.getBoundingClientRect();
      var dx = r.left + r.width / 2 - (b.left + b.width / 2), dy = r.top + r.height / 2 - (b.top + b.height / 2);
      bigStar.classList.add('is-flying');
      var anim = body.animate([
        { transform: 'translate(0,0) scale(1) rotate(0deg)' },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + (r.width / b.width) + ') rotate(144deg)' }
      ], { duration: 620, easing: 'cubic-bezier(.5,0,.75,.2)', fill: 'forwards' });
      anim.onfinish = function () { anim.cancel(); done(); };
    }, 1250);
  }
  function formStep() { return st.phase === 'form' ? FORM[st.formIdx] : null; }
  function solveStep() { return st.phase === 'solve' ? TASK.steps[st.stepIdx] : null; }

  // размеры: как compute() в index.jsx, но вписываем ещё и по высоте рамки
  function size() {
    var w = screen.clientWidth, h = screen.clientHeight;
    var exprCols = 2 * TASK.digits + 2 + String(TASK.result).length;
    var byW = (w - 32) / (exprCols + 1);
    // блокнот = 7 клеток, клавиатура ≈ 3.3 клетки + отступы 64px
    var byH = (h * 0.94 - 64) / 10.3;
    cs = Math.max(16, Math.floor(Math.min(byW, byH, 68)));
    bs = Math.round(cs * 1.1);
  }

  function slant(ch) { return '<span class="col-slant">' + ch + '</span>'; }
  function cell(cls, style, inner, key) {
    return '<div class="' + cls + '"' + (key ? ' data-cell-key="' + key + '"' : '') + ' style="' + style + '">' + (inner === undefined ? '' : inner) + '</div>';
  }

  function renderNotebook() {
    var c = cs + 'px';
    var exprStyle = 'width:' + c + ';height:' + c + ';padding-top:' + Math.round(cs * 0.5) + 'px;font-size:' + Math.round(cs * 1.14) + 'px';
    var e = '';
    String(TASK.top).split('').forEach(function (ch) { e += '<span class="col-expr-cell" style="' + exprStyle + '">' + slant(ch) + '</span>'; });
    e += '<span class="col-expr-cell col-expr-sign" style="' + exprStyle + '">' + slant('+') + '</span>';
    String(TASK.bottom).split('').forEach(function (ch) { e += '<span class="col-expr-cell" style="' + exprStyle + '">' + slant(ch) + '</span>'; });
    e += '<span class="col-expr-cell col-expr-eq" style="' + exprStyle + '">' + slant('=') + '</span>';
    if (st.solved) String(TASK.result).split('').forEach(function (ch) { e += '<span class="col-expr-cell col-expr-result" style="' + exprStyle + '">' + slant(ch) + '</span>'; });
    else e += '<span class="col-expr-cell col-expr-unknown" style="' + exprStyle + '">' + slant('?') + '</span>';

    var dStyle = 'width:' + c + ';height:' + c + ';padding-top:' + Math.round(cs * 0.45) + 'px;font-size:' + Math.round(cs * 1.02) + 'px;';
    var signStyle = 'width:' + c + ';height:' + c + ';font-size:' + Math.round(cs * 1.14) + 'px;grid-column:1/3;grid-row:3;';
    var g = '';
    var fs = formStep(), ss = solveStep();
    var shake = function (k) { return st.shake === k ? ' col-form-cell--shake' : ''; };

    if (st.phase === 'solve') {
      var ck = 'carry:tens', cf = st.filled[ck] !== undefined, ca = !!ss && ss.cellType === 'carry';
      if (cf || ca) g += cell('col-carry-cell' + (ca ? ' col-carry-cell--active' : '') + (cf ? ' col-carry-cell--filled' : '') + (st.shake === ck ? ' col-result-cell--shake' : ''),
        'width:' + c + ';height:' + c + ';font-size:' + Math.round(cs * 0.42) + 'px;grid-column:3;grid-row:1', cf ? slant(st.filled[ck]) : '', ck);
    }
    ['tens', 'units'].forEach(function (pos) {
      ['top', 'bottom'].forEach(function (row) {
        var place = 'grid-column:' + GRID_COL[pos] + ';grid-row:' + (row === 'top' ? 2 : 3);
        if (st.phase === 'form') {
          var k = row + ':' + pos, f = st.form[k] !== undefined;
          g += cell('col-form-cell' + (fs && fs.key === k && !f ? ' col-form-cell--active' : '') + (f ? ' col-form-cell--filled' : '') + shake(k), dStyle + place, f ? slant(st.form[k]) : '', k);
        } else g += cell('col-digit', dStyle + place, TASK.columns[pos][row]);
      });
    });
    if (st.phase === 'form') {
      var sf = st.form.sign;
      g += cell('col-sign-cell col-sign--plus' + (fs && fs.key === 'sign' && !sf ? ' col-sign-cell--active' : '') + (sf ? ' col-sign-cell--filled' : '') + shake('sign'), signStyle, sf ? slant(sf) : '', 'sign');
      var lf = st.form.line;
      g += cell('col-line-placeholder' + (fs && fs.key === 'line' && !lf ? ' col-line-placeholder--active' : '') + (lf ? ' col-line-placeholder--filled' : '') + shake('line'), 'grid-column:1/5;grid-row:4', '', 'line');
    } else {
      g += cell('col-digit col-digit--sign col-sign--plus', signStyle + 'padding-top:0', '+');
      g += cell('col-line', 'grid-column:1/5;grid-row:4', '');
      ['tens', 'units'].forEach(function (pos) {
        var k = 'result:' + pos, f = st.filled[k] !== undefined, a = !!ss && ss.cellType === 'result' && ss.position === pos;
        g += cell('col-result-cell' + (a && !f ? ' col-result-cell--active' : '') + (f ? ' col-result-cell--filled' : '') + (st.shake === k ? ' col-result-cell--shake' : ''),
          dStyle + 'grid-column:' + GRID_COL[pos] + ';grid-row:5', f ? slant(st.filled[k]) : '', k);
      });
    }
    notebook.style.gap = (2 * cs) + 'px';
    notebook.innerHTML =
      '<div class="col-expression" style="grid-auto-columns:' + c + ';height:' + c + '">' + e + '</div>' +
      '<div class="col-problem" style="grid-template-columns:repeat(4,' + c + ');grid-template-rows:' + c + ' ' + c + ' ' + c + ' 3px ' + c + '">' + g + '</div>';
  }

  function renderKeyboard() {
    var b = bs + 'px';
    var dStyle = 'width:' + b + ';height:' + b + ';font-size:' + Math.round(bs * 0.8) + 'px';
    var sl = 'transform:translateX(-' + Math.round(bs * 0.136) + 'px) translateY(' + Math.round(bs * 6 / 44) + 'px)';
    var row = function (ds) {
      return '<div class="col-tap-row">' + ds.map(function (d) {
        return '<button type="button" class="col-tap-btn" data-digit="' + d + '" style="' + dStyle + '"><span class="col-slant" style="' + sl + '">' + d + '</span></button>';
      }).join('') + '</div>';
    };
    var sStyle = 'width:' + b + ';height:' + b + ';font-size:' + Math.round(bs * 0.85) + 'px';
    kb.innerHTML = row([1, 2, 3, 4, 5]) + row([6, 7, 8, 9, 0]) +
      '<div class="col-tap-row col-tap-row--form" id="colFormRow">' +
      '<button type="button" class="col-tap-btn col-tap-btn--sign" data-sign="+" style="' + sStyle + '">' + slant('+') + '</button>' +
      '<button type="button" class="col-tap-btn col-tap-btn--sign-dim" data-sign="−" style="' + sStyle + '">' + slant('−') + '</button>' +
      '<button type="button" class="col-tap-btn col-tap-btn--line" data-line="1" aria-label="-" style="height:' + b + ';flex:1"><div class="col-line-tile-bar"></div></button></div>';
  }

  // фон-клетка совпадает с клетками блокнота (как useLayoutEffect в index.jsx)
  function alignGrid() {
    screen.style.backgroundSize = cs + 'px ' + cs + 'px';
    var sr = screen.getBoundingClientRect(), nr = notebook.getBoundingClientRect();
    screen.style.backgroundPosition = (((nr.left - sr.left) % cs + cs) % cs) + 'px ' + (((nr.top - sr.top) % cs + cs) % cs) + 'px';
  }

  function hintContent() {
    if (st.solved) return [heroT('hDoneE'), heroT('hDoneT'), heroT('hDone')];
    var fs = formStep();
    if (fs) {
      if (fs.key === 'sign') return [heroT('hStep1'), heroT('hSignT'), fmt(heroT('hSign'), { v: '+' })];
      if (fs.key === 'line') return [heroT('hStep1'), heroT('hLineT'), heroT('hLine')];
      return [heroT('hStep1'), heroT('hBuildT'), fmt(heroT('hBuild'), { v: fs.value, place: heroT(fs.place) })];
    }
    var ss = solveStep();
    if (!ss) return null;
    if (ss.cellType === 'carry') return [heroT('hStep2'), heroT('hCarryT'), heroT('hCarry')];
    var col = TASK.columns[ss.position];
    var sum = col.top + ' + ' + col.bottom + (col.carryIn ? ' + ' + col.carryIn : '') + ' = ' + (col.top + col.bottom + col.carryIn);
    return [heroT('hStep2'), fmt(heroT('hCountT'), { label: heroT(ss.position === 'units' ? 'lUnits' : 'lTens') }), fmt(heroT('hCount'), { sum: sum, d: ss.digit })];
  }
  function hintTarget() {
    var fs = formStep(), ss = solveStep();
    if (fs) return '[data-cell-key="' + fs.key + '"]';
    if (ss) return '[data-cell-key="' + ss.cellType + ':' + ss.position + '"]';
    return null;
  }

  // позиционирование карточки — тот же перебор мест, что в ColumnHints.jsx
  function overlap(a, b) {
    return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  }
  function placeHint() {
    var sel = hintTarget();
    var target = sel && screen.querySelector(sel);
    if (!target) return;
    target.classList.add('col-hint-target');
    var s = screen.getBoundingClientRect(), r = target.getBoundingClientRect();
    hintEl.style.maxWidth = Math.min(390, s.width - 20) + 'px';
    var w = hintEl.offsetWidth, h = hintEl.offsetHeight, gap = 16, pad = 10;
    var t = { left: r.left - s.left, right: r.right - s.left, top: r.top - s.top, bottom: r.bottom - s.top };
    var keep = Array.prototype.filter.call(screen.querySelectorAll('.col-notebook [data-cell-key], .col-notebook .col-digit, .col-expression, .col-controls-area'), function (x) { return x !== target; })
      .map(function (x) { var b = x.getBoundingClientRect(); return { left: b.left - s.left, right: b.right - s.left, top: b.top - s.top, bottom: b.bottom - s.top }; });
    var pr = screen.querySelector('.col-problem').getBoundingClientRect();
    var prob = { left: pr.left - s.left, right: pr.right - s.left, top: pr.top - s.top, bottom: pr.bottom - s.top };
    var cr = kb.getBoundingClientRect();
    var ctrl = { left: cr.left - s.left, right: cr.right - s.left, top: cr.top - s.top, bottom: cr.bottom - s.top };
    var raw = [[t.top - h - gap, (t.left + t.right - w) / 2], [t.bottom + gap, (t.left + t.right - w) / 2], [(t.top + t.bottom - h) / 2, t.right + gap], [(t.top + t.bottom - h) / 2, t.left - w - gap], [t.top - h - gap, t.right + gap], [t.bottom + gap, t.left - w - gap], [pad, (s.width - w) / 2]];
    var best = raw.map(function (p) {
      var top = Math.max(pad, Math.min(p[0], s.height - h - pad)), left = Math.max(pad, Math.min(p[1], s.width - w - pad));
      var box = { left: left, right: left + w, top: top, bottom: top + h };
      var hit = keep.reduce(function (sum, k) { return sum + overlap(box, k); }, 0);
      // отличие от приложения: экран рамки узкий, и прижатая к краю карточка
      // могла лечь на саму подсвеченную клетку, столбик или клавиатуру — штрафуем;
      // строку с примером сверху закрыть можно
      hit += overlap(box, t) * 50 + overlap(box, prob) * 6 + overlap(box, ctrl) * 6;
      return { top: top, left: left, score: hit * 8 + Math.abs(left - t.left) + Math.abs(top - t.top) };
    }).sort(function (a, b) { return a.score - b.score; })[0];
    hintEl.style.top = best.top + 'px'; hintEl.style.left = best.left + 'px';
  }

  function renderHint() {
    var c = st.hints && !st.solved ? hintContent() : null;
    hintToggle.hidden = st.hints;
    dimmer.hidden = !c; hintEl.hidden = !c;
    if (!c) return;
    document.getElementById('colHintEyebrow').textContent = c[0];
    document.getElementById('colHintTitle').textContent = c[1];
    document.getElementById('colHintText').textContent = c[2];
    if (!st.solved) placeHint();
  }

  function render() {
    size();
    renderNotebook();
    document.getElementById('colFormRow').style.visibility = st.phase === 'form' ? '' : 'hidden';
    alignGrid();
    renderHint();
  }

  function doShake(key) {
    st.shake = key; render();
    setTimeout(function () { if (st.shake === key) { st.shake = null; render(); } }, 450);
  }

  function tap(type, value) {
    if (st.solved) return;
    var fs = formStep();
    if (fs) {
      var ok = fs.key === 'line' ? type === 'line' : fs.key === 'sign' ? type === 'sign' && value === '+' : type === 'digit' && value === fs.value;
      if (!ok) return doShake(fs.key);
      st.form[fs.key] = fs.key === 'line' ? true : value;
      st.formIdx++;
      if (st.formIdx === FORM.length) setTimeout(function () { st.phase = 'solve'; render(); }, 500);
      return render();
    }
    var ss = solveStep();
    if (!ss || type !== 'digit') return;
    var key = ss.cellType + ':' + ss.position;
    if (value !== ss.digit) return doShake(key);
    st.filled[key] = value;
    st.stepIdx++;
    if (st.stepIdx === TASK.steps.length) {
      st.solved = true;
      setTimeout(celebrate, reduce ? 0 : 550);
    }
    render();
  }

  size(); renderKeyboard();
  // наклейка «Это не картинка» отклеивается после первого нажатия
  var sticker = document.getElementById('trySticker');
  kb.addEventListener('click', function () { if (sticker) sticker.classList.add('is-off'); }, { once: true });
  kb.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.digit != null) tap('digit', +b.dataset.digit);
    else if (b.dataset.sign) tap('sign', b.dataset.sign);
    else if (b.dataset.line) tap('line');
  });
  hintToggle.addEventListener('click', function () { st.hints = true; render(); });
  document.getElementById('colHintClose').addEventListener('click', function () { st.hints = false; render(); });
  document.getElementById('again').addEventListener('click', reset);
  onHeroLang(function () { if (st) renderHint(); });
  var lastW = 0;
  function onResize() { if (screen.clientWidth === lastW) return; lastW = screen.clientWidth; size(); renderKeyboard(); render(); }
  window.addEventListener('resize', onResize);
  if (document.fonts) document.fonts.ready.then(function () { if (st) render(); });
  reset();

  /* ---------- 4. карточка «Звёзды зарабатывают»: полоска звёзд как в приложении ----------
     4 верных ответа подряд → ошибка сжигает звезду → серия добирается → видео. По кругу. */
  (function () {
    var root = document.getElementById('miniStars');
    if (!root) return;
    var bar = root.querySelector('.mini-stars__bar');
    var stars = Array.prototype.slice.call(bar.children);
    var countEl = document.getElementById('msCount'), tag = document.getElementById('msTag');
    var lit = 0, timer = 0, visible = false, i = 0;
    var SCRIPT = ['+', '+', '+', '+', '-', '+', '+', '+', 'prize', 'reset'];
    function showTag(kind, text) {
      tag.className = 'mini-stars__tag mini-stars__tag--' + kind;
      tag.textContent = text;
      void tag.offsetWidth; tag.classList.add('is-on');
    }
    function paint() {
      stars.forEach(function (s, k) { s.classList.toggle('is-lit', k < lit); });
      countEl.textContent = lit;
    }
    function step() {
      var a = SCRIPT[i % SCRIPT.length]; i++;
      bar.classList.remove('is-full');
      stars.forEach(function (s) { s.classList.remove('is-gain', 'is-burn'); });
      if (a === '+') { lit = Math.min(5, lit + 1); paint(); void stars[lit - 1].offsetWidth; stars[lit - 1].classList.add('is-gain'); showTag('gain', '+1 ★'); }
      else if (a === '-') { var s = stars[lit - 1]; lit = Math.max(0, lit - 1); paint(); s.classList.add('is-lit'); void s.offsetWidth; s.classList.add('is-burn'); showTag('loss', '✕ −1 ★'); }
      else if (a === 'prize') { void bar.offsetWidth; bar.classList.add('is-full'); showTag('prize', '🎬 ' + heroT('msPrize')); }
      else { lit = 0; paint(); tag.classList.remove('is-on'); }
      if (visible) timer = setTimeout(step, a === 'prize' ? 2200 : a === '-' ? 1500 : 900);
    }
    if (reduce) { lit = 4; paint(); return; }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        var v = es[0].isIntersecting;
        if (v && !visible) { visible = true; clearTimeout(timer); timer = setTimeout(step, 400); }
        if (!v && visible) { visible = false; clearTimeout(timer); }
      }, { threshold: 0.4 }).observe(root);
    } else { visible = true; step(); }
  })();

  /* ---------- 5. «Почему Mironium?» и этапы сложности оживают, когда секция видна ---------- */
  (function () {
    ['why', 'how'].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (!('IntersectionObserver' in window)) { el.classList.add('is-in'); return; }
      var obs = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { el.classList.add('is-in'); obs.disconnect(); }
      }, { threshold: 0.2 });
      obs.observe(el);
    });
  })();
})();

// мини-плеер в карточке «Как работает награда»: при «уменьшить движение» стоит на постере
if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) {
  var mpClip = document.querySelector('.mini-player__clip');
  if (mpClip) { mpClip.removeAttribute('autoplay'); mpClip.pause(); }
}
