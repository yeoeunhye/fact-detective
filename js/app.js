/*
 * 가짜 뉴스 수사대 - 게임 본체
 * ------------------------------------------------------------
 * 흐름: 표지 → 게임 방법(✕로 건너뛰기 가능) → 사건 4개 → 최종 결과(완료 코드 · 책 소개)
 * 사건 하나: 제보 쪽지 → 증거 찾기 → 추리 보고서 → 용의자 지목 → 판결(채점)
 *   - data/config.json : 제목, 점수, 구글 폼 주소, 기록 주소, 등급 문구
 *   - data/cases.json  : 사건·제보·원문·문제 (내용 수정은 여기서만!)
 * 탐정·용의자 그림은 js/art.js 에 있습니다.
 * 학번·이름 등 개인정보는 이 사이트가 받거나 저장하지 않습니다.
 */
(function () {
  'use strict';

  const app = document.getElementById('app');
  const { detective, portrait } = window.FactArt;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------ */
  /* 작은 도우미들                                                       */
  /* ------------------------------------------------------------------ */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) {
      if (c == null || c === false) continue;
      e.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return e;
  }

  function icon(id, cls) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', cls || '');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', '#' + id);
    svg.append(use);
    return svg;
  }

  function shuffle(a) {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  }

  let toastTimer;
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  let timers = []; // 단톡방 말풍선 예약 (화면을 바꾸면 취소)
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function setScreen(node, cls) {
    timers.forEach(clearTimeout);
    timers = [];
    app.replaceChildren(node);
    app.className = cls || '';
    window.scrollTo(0, 0);
  }

  // 원문을 문장 단위로 나눕니다.
  function sentences(text) {
    return (String(text).match(/[\s\S]*?(?:[.?!…]+["'”’)\]]*(?=\s|$)|$)/g) || []).map((x) => x.trim()).filter(Boolean);
  }

  // 눌러서 고르는 문장 (button 은 문장마다 줄이 바뀌어서 span 을 씁니다)
  function sentenceEl(text, onPick) {
    const el = h('span', {
      class: 'sent', role: 'button', tabindex: '0', 'aria-pressed': 'false',
      onClick: () => onPick(el, text),
      onKeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onPick(el, text); } },
    }, text);
    return el;
  }

  function selectOnly(group, el) {
    group.forEach((x) => { x.classList.remove('picked'); x.setAttribute('aria-pressed', 'false'); });
    el.classList.add('picked');
    el.setAttribute('aria-pressed', 'true');
  }

  // 핀으로 꽂은 메모 한 장
  const memo = (...body) => h('div', { class: 'memo' }, h('span', { class: 'pin' }), body);
  // 탐정과 그의 메모 (넓은 화면에서는 왼쪽에 서 있습니다)
  const brief = (...body) => h('aside', { class: 'brief' }, detective('full'), detective('bust', 'bust'), memo(body));

  /* ------------------------------------------------------------------ */
  /* 상태                                                                */
  /* ------------------------------------------------------------------ */
  const S = { config: null, cases: [], idx: 0, results: [] };

  const matchesOf = (c) => [].concat((c.clue && c.clue.match) || []).filter(Boolean);
  const hasText = (c) => !!(c.passage && c.passage.text && c.passage.text.trim());
  const citeOf = (c) => [`『${c.book.title}』`, c.passage && c.passage.page ? `${c.passage.page}쪽` : ''].filter(Boolean).join(' ');
  const scoreSoFar = () => S.results.reduce((a, r) => a + r.score, 0);

  /* ------------------------------------------------------------------ */
  /* 불러오기                                                            */
  /* ------------------------------------------------------------------ */
  async function load() {
    let data;
    try {
      [S.config, data] = await Promise.all(['data/config.json', 'data/cases.json'].map((url) =>
        fetch(url, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(url); return r.json(); })));
    } catch (err) {
      showLoadError(err);
      return;
    }
    S.cases = data.cases || [];

    const report = window.validateData(S.config, data);
    report.errors.forEach((e) => console.error(`[데이터 오류] ${e.id}: ${e.msg}`));
    report.warnings.forEach((e) => console.warn(`[데이터 주의] ${e.id}: ${e.msg}`));

    document.title = S.config.gameTitle;
    if (new URLSearchParams(location.search).has('check')) return showCheck(report);
    if (report.errors.length) return showCheck(report, true);
    showCover();
  }

  function showLoadError(err) {
    setScreen(h('main', { class: 'screen center' },
      h('div', { class: 'paper small-card' },
        h('h2', { text: '사건 파일을 열 수 없어요' }),
        h('p', { text: `${err.message} 파일을 불러오지 못했습니다.` }),
        h('p', { class: 'muted', text: '파일을 더블클릭해서 연 경우 브라우저가 막을 수 있어요. 아래 명령으로 서버를 켠 뒤 http://localhost:8123 으로 접속하세요.' }),
        h('pre', { class: 'code', text: 'python3 -m http.server 8123' }))));
  }

  // 주소 뒤에 ?check 를 붙이면 보이는 검사 화면 (제작자용)
  function showCheck(report, blocking) {
    const list = (items, cls) => items.length
      ? h('ul', { class: cls }, items.map((e) => h('li', {}, h('b', { text: `[${e.id}] ` }), e.msg)))
      : null;
    setScreen(h('main', { class: 'screen center' },
      h('div', { class: 'paper small-card wide' },
        h('h2', { text: blocking ? '사건 파일에 오류가 있어요' : '데이터 검사 결과' }),
        h('p', { class: report.errors.length ? 'bad' : 'good', text: report.errors.length ? `오류 ${report.errors.length}개` : '오류 없음 ✔' }),
        list(report.errors, 'check-list'),
        h('p', { class: 'muted', text: `주의 ${report.warnings.length}개` }),
        list(report.warnings, 'check-list warn'),
        h('a', { class: 'btn ghost', href: location.pathname, text: '게임으로 돌아가기' }))));
  }

  /* ------------------------------------------------------------------ */
  /* 표지                                                                */
  /* ------------------------------------------------------------------ */
  function showCover() {
    const c = S.config;
    // 제목의 마지막 낱말을 둘째 줄에 놓고, 그 첫 글자 위에 돋보기를 올립니다.
    const words = c.gameTitle.split(' ');
    const tail = words.length > 1 ? words.pop() : '';
    const lines = () => [words.join(' '), tail].filter(Boolean).map((t) => h('span', { class: 'line', text: t }));
    setScreen(h('main', { class: 'screen title-screen' },
      h('div', { class: 'thread', 'aria-hidden': 'true' }),
      h('div', { class: 'cover' },
        h('section', { class: 'sheet title-card' },
          h('span', { class: 'pin big' }),
          h('div', { class: 'title-inner' },
            h('p', { class: 'org', text: c.school }),
            h('p', { class: 'team', text: c.team }),
            h('div', { class: 'title-lens' },
              h('h1', {}, lines()),
              h('div', { class: 'zoom', 'aria-hidden': 'true' }, lines()),
              h('span', { class: 'glass', 'aria-hidden': 'true' })))),
        detective('cover-det'),
        h('p', { class: 'ribbon', text: c.subtitle })),
      h('button', { class: 'btn primary big', type: 'button', onClick: () => showGuide(0) }, icon('lens', 'btn-icon'), '수사 시작')), 'is-title');
  }

  /* ------------------------------------------------------------------ */
  /* 게임 방법 (✕ 를 누르면 바로 수사 시작)                              */
  /* ------------------------------------------------------------------ */
  function showGuide(step) {
    const P = S.config.points;
    let next;
    const row = (no, text) => h('li', {}, h('b', { text: no }), h('span', { text }));

    const steps = [
      {
        title: '수사 의뢰가 들어왔습니다',
        line: `사건은 ${S.cases.length}건, 약 5분. 학교에서 오간 수상한 말을 책 속 증거로 밝혀내세요.`,
        body: () => h('ol', { class: 'flow' },
          row('1', '제보 쪽지를 읽는다'), row('2', '책 속 결정적 문장에 핀을 꽂는다'), row('3', '어떤 착각인지 추리한다'), row('4', '같은 착각에 빠진 사람을 지목한다')),
      },
      {
        title: '증거에 핀 꽂기',
        line: '연습입니다. “범인은 안경을 썼다”는 문장을 눌러 보세요.',
        body: () => {
          const all = [];
          const msg = h('p', { class: 'guide-msg', text: '문장을 누르면 핀이 꽂힙니다.' });
          ['어젯밤 도서관에서 책 한 권이 사라졌다.', '목격자에 따르면 범인은 안경을 썼다.', '사서 선생님은 문을 잠갔다고 말했다.'].forEach((t) => {
            all.push(sentenceEl(t, (el, text) => {
              selectOnly(all, el);
              const ok = text.includes('안경');
              msg.textContent = ok ? '정확합니다. 이렇게 증거를 고르면 됩니다.' : '그 문장이 아닙니다. “안경”이 나오는 문장을 고르세요.';
              next.disabled = !ok;
            }));
          });
          return h('div', {}, h('div', { class: 'passage practice' }, h('p', {}, all.map((el) => [el, ' ']))), msg);
        },
        needsPractice: true,
      },
      {
        title: '판결과 보고',
        line: '사건이 끝날 때마다 맞고 틀린 부분을 알려 드립니다.',
        body: () => h('ul', { class: 'flow' },
          row('·', `사건마다 ${P.clue + P.trap + P.scene}점`),
          row('·', '마지막에 완료 코드를 구글 폼에 제출'),
          row('·', '이 사이트는 학번·이름을 받지 않음'),
          row('·', '제보 속 인물과 상황은 모두 가상')),
      },
    ];

    const cur = steps[step];
    const last = step === steps.length - 1;
    next = h('button', {
      class: 'btn primary', type: 'button', disabled: !!cur.needsPractice,
      onClick: () => (last ? start() : showGuide(step + 1)),
    }, last ? '수사 시작' : '다음');

    setScreen(h('main', { class: 'screen tutorial-screen' },
      h('section', { class: 'sheet tut-card' },
        h('span', { class: 'tape' }),
        h('button', { class: 'close', type: 'button', 'aria-label': '설명 건너뛰고 수사 시작', title: '건너뛰기', onClick: () => start() }, '✕'),
        h('p', { class: 'tut-step', text: `수사 안내 ${step + 1} / ${steps.length}` }),
        h('h2', { text: cur.title }),
        h('p', { class: 'tut-line', text: cur.line }),
        h('div', { class: 'tut-visual' }, cur.body()),
        h('div', { class: 'tut-nav' },
          h('button', { class: 'btn ghost', type: 'button', onClick: () => (step ? showGuide(step - 1) : showCover()) }, '이전'),
          next))), 'is-tutorial');
  }

  /* ------------------------------------------------------------------ */
  /* 사건: 한 화면에 한 가지씩                                           */
  /* ------------------------------------------------------------------ */
  let K = null; // 지금 풀고 있는 사건의 상태

  function start() {
    S.idx = 0;
    S.results = [];
    openCase();
  }

  function openCase() {
    const c = S.cases[S.idx];
    if (!c) return showFinal();
    K = {
      c,
      ans: { clue: null, trap: null, scene: null },
      // 보기 순서는 사건을 열 때 한 번만 섞습니다. (이전으로 돌아가도 그대로)
      order: { trap: shuffle(c.trap.choices.map((_, i) => i)), scene: shuffle(c.scene.choices.map((_, i) => i)) },
      steps: [c.story ? 'story' : null, hasText(c) ? 'clue' : null, 'trap', 'scene'].filter(Boolean),
      at: 0,
    };
    renderStep();
  }

  const STEP_NAMES = { story: '제보', clue: '증거', trap: '추리', scene: '지목' };

  // 필름 띠에 적힌 사건 제목
  function topbar() {
    return h('header', { class: 'film' },
      h('p', { class: 'case-no', text: `사건 ${S.idx + 1} / ${S.cases.length}` }),
      h('h1', { class: 'case-title', text: K.c.title }),
      h('p', { class: 'score' }, h('b', { id: 'score-now', text: String(scoreSoFar()) }), '점'));
  }

  const stepper = (done) => h('ol', { class: 'stepper' }, K.steps.map((s, i) =>
    h('li', { class: done || i < K.at ? 'done' : i === K.at ? 'now' : '', 'aria-current': !done && i === K.at ? 'step' : null }, STEP_NAMES[s])));

  function go(delta) {
    K.at += delta;
    renderStep();
  }

  function renderStep() {
    const key = K.steps[K.at];
    const last = K.at === K.steps.length - 1;
    const next = h('button', {
      class: 'btn primary', type: 'button',
      onClick: () => (last ? showVerdict() : go(1)),
    });
    const back = K.at > 0 ? h('button', { class: 'btn ghost', type: 'button', onClick: () => go(-1) }, '이전') : null;
    // 고르기 전에는 다음 버튼을 잠급니다.
    const ready = (ok, label, waiting) => { next.disabled = !ok; next.textContent = ok ? label : waiting; };

    // 각 단계는 [탐정 메모, ...내용] 을 돌려줍니다.
    const [side, ...main] = { story: storyStep, clue: clueStep, trap: trapStep, scene: sceneStep }[key](ready);
    setScreen(h('main', { class: 'screen case-screen' },
      topbar(),
      stepper(),
      h('div', { class: 'stage' }, side, h('div', { class: 'desk' }, main)),
      h('div', { class: 'bar' }, back, next)), 'is-case');
  }

  /* ---------- 1. 제보 쪽지 ---------- */
  function storyStep(ready) {
    const st = K.c.story;
    ready(false, '증거를 찾으러 간다', '제보를 읽는 중');

    const log = h('ol', { class: 'lines' });
    const note = h('p', { class: 'hand', text: '새 제보가 도착했다.' });
    let shown = 0;
    const push = () => log.append(line(st.messages[shown++]));
    const finish = () => {
      timers.forEach(clearTimeout);
      timers = [];
      while (shown < st.messages.length) push();
      note.textContent = st.ask;
      ready(true, '증거를 찾으러 간다');
    };

    const pad = h('section', { class: 'notepad', onClick: finish },
      h('header', {}, h('b', { text: '제보 노트' }), h('span', { text: st.room })),
      log);

    // 화면이 바뀔 때 예약이 모두 취소되므로, 화면을 띄운 다음에 예약합니다.
    queueMicrotask(() => {
      if (calm) return later(finish, 0);
      st.messages.forEach((_, i) => later(push, 250 + i * 750));
      later(finish, 250 + st.messages.length * 750);
    });
    return [brief(note), pad, h('p', { class: 'skip', text: '노트를 누르면 한 번에 펼쳐집니다.' })];
  }

  const line = (m) => h('li', {}, h('b', { text: m.who }), h('span', { text: m.text }));

  /* ---------- 2. 증거 찾기 ---------- */
  function clueStep(ready) {
    const c = K.c;
    const sents = [];
    const refresh = () => ready(K.ans.clue !== null, '이 문장을 증거로 제출', '문장 하나를 고르세요');
    const body = h('div', { class: 'passage' });
    c.passage.text.split('\n').filter((x) => x.trim()).forEach((para) => {
      const line = h('p');
      sentences(para).forEach((sen) => {
        const el = sentenceEl(sen, (target, value) => { selectOnly(sents, target); K.ans.clue = value; refresh(); });
        if (K.ans.clue === sen) { el.classList.add('picked'); el.setAttribute('aria-pressed', 'true'); }
        sents.push(el);
        line.append(el, ' ');
      });
      body.append(line);
    });
    refresh();
    return [
      brief(h('p', { class: 'ask-q', text: c.clue.question })),
      h('article', { class: 'sheet book-page' }, h('span', { class: 'pin' }), body, h('p', { class: 'cite', text: citeOf(c) })),
    ];
  }

  // 추리하면서 원문을 다시 볼 수 있게 접어 둡니다.
  const recall = () => (hasText(K.c)
    ? h('details', { class: 'recall' },
      h('summary', { text: '증거 원문 다시 보기' }),
      h('p', { text: K.c.passage.text }),
      h('p', { class: 'cite', text: citeOf(K.c) }))
    : null);

  /* ---------- 3. 추리 보고서 ---------- */
  function trapStep(ready) {
    const q = K.c.trap;
    const buttons = [];
    const blank = h('p', { class: 'blank hand' });
    const refresh = () => {
      const picked = K.ans.trap !== null;
      blank.textContent = picked ? q.choices[K.ans.trap] : '';
      ready(picked, '용의자를 지목하러 간다', '추리를 고르세요');
    };
    K.order.trap.forEach((i) => {
      const btn = h('button', {
        class: 'slip' + (K.ans.trap === i ? ' picked' : ''), type: 'button', 'data-i': i, 'aria-pressed': String(K.ans.trap === i),
        onClick: () => { selectOnly(buttons, btn); K.ans.trap = i; refresh(); },
      }, q.choices[i]);
      buttons.push(btn);
    });
    refresh();
    return [
      brief(h('p', { class: 'hand', text: '증거는 확보했다. 이제 정리해 보자.' })),
      h('section', { class: 'sheet report' },
        h('span', { class: 'tape' }),
        h('p', { class: 'label', text: '추리 보고서' }),
        h('h2', { class: 'q', text: q.question }),
        blank),
      h('div', { class: 'slips' }, buttons),
      recall(),
    ];
  }

  /* ---------- 4. 용의자 지목 ---------- */
  function sceneStep(ready) {
    const q = K.c.scene;
    const names = q.speakers || [];
    const buttons = [];
    const refresh = () => ready(K.ans.scene !== null, '판결을 확인한다', '한 명을 지목하세요');
    K.order.scene.forEach((i) => {
      const name = names[i] || `${i + 1}번`;
      const btn = h('button', {
        class: 'suspect' + (K.ans.scene === i ? ' picked' : ''), type: 'button', 'data-i': i, 'aria-pressed': String(K.ans.scene === i),
        onClick: () => { selectOnly(buttons, btn); K.ans.scene = i; refresh(); },
      }, h('span', { class: 'pin' }), portrait(name), h('span', { class: 'who', text: name }), h('span', { class: 'quote', text: q.choices[i] }));
      buttons.push(btn);
    });
    refresh();
    return [
      brief(q.setup ? h('p', { text: q.setup }) : null, h('p', { class: 'ask-q', text: q.question })),
      h('div', { class: 'suspects' }, buttons),
      recall(),
    ];
  }

  /* ------------------------------------------------------------------ */
  /* 채점                                                                */
  /* ------------------------------------------------------------------ */
  function gradeCase(c, a) {
    const P = S.config.points;
    const matches = matchesOf(c);
    const items = [];

    if (hasText(c)) {
      const keys = sentences(c.passage.text.replace(/\n/g, ' ')).filter((s) => matches.some((m) => s.includes(m)));
      const ok = !matches.length || matches.some((m) => a.clue.includes(m));
      items.push({ label: '증거', ok, points: P.clue, right: keys[0] || '', explain: c.clue.explain });
    }
    [['trap', '추리'], ['scene', '지목']].forEach(([key, label]) => {
      const q = c[key];
      const who = key === 'scene' && q.speakers ? `${q.speakers[q.answer]}, ` : '';
      items.push({ label, ok: a[key] === q.answer, points: P[key], right: who + q.choices[q.answer], explain: q.explain });
    });

    const score = items.reduce((sum, it) => sum + (it.ok ? it.points : 0), 0);
    const max = items.reduce((sum, it) => sum + it.points, 0);
    return { c, items, score, max };
  }

  /* ---------- 5. 판결 ---------- */
  function showVerdict() {
    const result = gradeCase(K.c, K.ans);
    S.results.push(result);
    const right = result.items.filter((i) => i.ok).length;
    const tone = right === result.items.length ? 'win' : right >= 2 ? 'near' : 'miss';
    const [stamp, note] = {
      win: ['사건 해결', '단서를 하나도 놓치지 않았다.'],
      near: ['보류', '거의 다 왔다. 어긋난 부분을 확인하자.'],
      miss: ['미해결', '이번엔 속았다. 어디서 속았는지 적어 두자.'],
    }[tone];
    const lastCase = S.idx >= S.cases.length - 1;
    const st = K.c.story;

    setScreen(h('main', { class: 'screen case-screen verdict' },
      topbar(),
      stepper(true),
      h('div', { class: 'stage' },
        brief(h('p', { class: 'hand', text: note })),
        h('div', { class: 'desk' },
          h('section', { class: 'sheet report' },
            h('span', { class: 'pin' }),
            h('p', { class: 'label', text: '판결문' }),
            h('p', { class: 'stamp ' + tone, text: stamp }),
            h('p', { class: 'got' }, '획득 점수 ', h('b', { text: String(result.score) }), ` / ${result.max}`),
            result.items.map((it) => h('div', { class: 'rv ' + (it.ok ? 'ok' : 'no') },
              h('p', { class: 'rv-label' }, h('i', { 'aria-hidden': 'true', text: it.ok ? '○' : '✕' }), `${it.label} ${it.ok ? '성공' : '실패'}`),
              it.ok || !it.right ? null : h('p', { class: 'rv-right', text: `정답: ${it.right}` }),
              it.explain ? h('p', { class: 'rv-explain', text: it.explain }) : null))),
          st && st.after
            ? h('section', { class: 'notepad' }, h('header', {}, h('b', { text: '후속 기록' }), h('span', { text: st.room })), h('ol', { class: 'lines' }, line(st.after)))
            : null)),
      h('div', { class: 'bar' }, h('button', {
        class: 'btn primary', type: 'button',
        onClick: () => { S.idx++; openCase(); },
      }, lastCase ? '최종 보고서 보기' : '다음 사건으로'))), 'is-case');
  }

  /* ------------------------------------------------------------------ */
  /* 최종 결과, 완료 코드, 책 소개                                       */
  /* ------------------------------------------------------------------ */
  // 선생님 페이지용 기록: 완료 코드만 보냅니다. (시간은 받는 쪽에서 기록)
  function sendRecord(code) {
    const url = S.config.recordUrl;
    if (!url) return;
    fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'add', code }) })
      .catch(() => toast('기록 전송에 실패했어요. 완료 코드를 선생님께 보여 주세요.'));
  }

  // book.cover 에 적힌 표지 이미지를 보여 주고, 파일이 없으면 그려 둔 책등으로 대신합니다.
  function bookCover(b) {
    const drawn = () => h('div', { class: 'cover-art', 'aria-hidden': 'true' }, h('span', { text: b.title }));
    if (!b.cover) return drawn();
    const img = h('img', { class: 'cover-img', src: b.cover, alt: `『${b.title}』 표지` });
    img.addEventListener('error', () => img.replaceWith(drawn()));
    return img;
  }

  function bookCard({ c }) {
    const b = c.book;
    const meta = [b.publisher, b.year ? `${b.year}년` : '', b.translator ? `${b.translator} 옮김` : ''].filter(Boolean).join(', ');
    return h('article', { class: 'sheet book-card' },
      bookCover(b),
      h('div', {},
        b.hook ? h('p', { class: 'hook hand', text: b.hook }) : null,
        h('h3', { text: `『${b.title}』` }),
        h('p', { class: 'meta', text: b.author }),
        h('p', { class: 'meta', text: meta }),
        b.intro ? h('p', { class: 'intro', text: b.intro }) : null,
        c.passage && c.passage.page ? h('p', { class: 'meta', text: `게임에 나온 부분: ${c.passage.page}쪽` }) : null));
  }

  function showFinal() {
    const graded = S.results;
    const sum = scoreSoFar();
    const max = graded.reduce((a, r) => a + r.max, 0);
    const total = max ? Math.round((100 * sum) / max) : 0;
    const items = graded.flatMap((r) => r.items);
    const rank = (S.config.ranks || []).slice().sort((a, b) => b.min - a.min).find((r) => total >= r.min) || { title: '수사관', comment: '' };
    const code = window.FactCode.make(total, S.config.codeSalt);
    sendRecord(code);

    const copy = h('button', { class: 'btn ghost small', type: 'button', text: '코드 복사' });
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(code); toast('완료 코드를 복사했어요'); }
      catch (e) { toast('복사가 안 되면 코드를 직접 적어 두세요'); }
    });

    // 구글 폼에 완료 코드와 점수를 미리 채워 줍니다.
    // (미리 채워진 링크의 값 CODE, SCORE 를 바꿔 넣습니다)
    const template = S.config.googleFormUrl || '';
    const formUrl = template
      .replace(/=CODE(?=&|$)/, '=' + encodeURIComponent(code))
      .replace(/=SCORE(?=&|$)/, '=' + total);
    const prefilled = formUrl !== template;
    const formBtn = formUrl
      ? h('a', { class: 'btn primary big', href: formUrl, target: '_blank', rel: 'noopener noreferrer' }, '구글 폼 제출하러 가기')
      : h('button', { class: 'btn primary big', type: 'button', disabled: true, text: '제출 링크 준비 중' });

    setScreen(h('main', { class: 'screen final-screen' },
      h('section', { class: 'sheet dossier' },
        h('span', { class: 'pin big' }),
        h('p', { class: 'label', text: '최종 수사 보고서' }),
        h('p', { class: 'rank', text: rank.title }),
        h('p', { class: 'final-score' }, h('b', { text: String(total) }), ' / 100점'),
        h('p', { class: 'comment hand', text: rank.comment }),
        h('p', { class: 'meta', text: `${items.length}문제 중 ${items.filter((i) => i.ok).length}문제 정답` }),
        h('ol', { class: 'solved' }, graded.map((r, i) =>
          h('li', { class: r.score === r.max ? 'all' : '' }, h('span', { text: `사건 ${i + 1}` }), h('b', { text: `${r.score}점` }))))),
      h('section', { class: 'sheet cert' },
        h('span', { class: 'tape' }),
        h('h2', { text: '수사 완료 코드' }),
        h('div', { class: 'code-box' }, h('code', { id: 'done-code', text: code }), copy),
        h('p', { text: prefilled ? '버튼을 누르면 구글 폼에 완료 코드와 점수가 자동으로 채워집니다. 학번·이름만 입력해 제출하세요.' : '구글 폼에 학번·이름과 이 코드를 제출하세요.' }),
        formBtn),
      h('section', { class: 'books' },
        h('h2', { text: '이번 수사에 쓰인 책' }),
        h('p', { class: 'sub', text: `다음 이야기가 궁금하다면 ${S.config.library || '도서관'}에서 확인하세요.` }),
        graded.map(bookCard)),
      h('div', { class: 'next-row' },
        h('button', { class: 'btn ghost', type: 'button', onClick: showCover }, '처음으로'))), 'is-final');
  }

  load();
})();
