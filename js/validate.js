/*
 * 데이터 검사기
 * - cases.json 을 고치다가 실수한 곳을 알려 줍니다.
 * - 게임 주소 뒤에 ?check 를 붙이면 결과를 화면에서 볼 수 있어요.
 */
(function (root) {
  'use strict';

  function validateData(config, data) {
    const out = { errors: [], warnings: [] };
    const err = (id, msg) => out.errors.push({ id, msg });
    const warn = (id, msg) => out.warnings.push({ id, msg });

    if (!config || !config.points) { err('config', 'config.json의 points가 필요합니다.'); return out; }
    if (!data || !Array.isArray(data.cases) || !data.cases.length) { err('cases', 'cases.json에 cases 배열이 없습니다.'); return out; }
    if (!config.googleFormUrl) warn('config', 'googleFormUrl이 비어 있습니다. 구글 폼 버튼이 비활성화됩니다.');
    else {
      if (!/=CODE(&|$)/.test(config.googleFormUrl)) warn('config', 'googleFormUrl에 =CODE 가 없어 완료 코드가 자동으로 채워지지 않습니다.');
      if (!/=SCORE(&|$)/.test(config.googleFormUrl)) warn('config', 'googleFormUrl에 =SCORE 가 없어 점수가 자동으로 채워지지 않습니다.');
    }
    if (!config.recordUrl) warn('config', 'recordUrl이 비어 있습니다. 선생님 페이지에 기록이 남지 않습니다.');
    if (!config.codeSalt || config.codeSalt === 'change-this-salt-2026') warn('config', 'codeSalt를 우리 팀만 아는 값으로 바꿔 주세요.');

    const ids = new Set();
    data.cases.forEach((c) => {
      const id = c.id || '-';
      if (!c.id || ids.has(c.id)) err(id, '사건 id가 없거나 중복됩니다.');
      ids.add(c.id);
      if (!c.title) warn(id, 'title이 없습니다.');
      if (!c.book || !c.book.title || !c.book.author) err(id, 'book.title과 book.author가 필요합니다.');

      const text = ((c.passage && c.passage.text) || '').trim();
      const matches = [].concat((c.clue && c.clue.match) || []).filter(Boolean);
      if (!c.clue || !c.clue.question) err(id, 'clue.question이 필요합니다.');
      if (!text) warn(id, 'passage.text(책 원문)가 비어 있습니다. 배포 전에 꼭 넣으세요.');
      else {
        if (text.length < 200) warn(id, `원문이 ${text.length}자입니다. 200자 이상을 목표로 했어요.`);
        if (!matches.length) warn(id, 'clue.match가 비어 있어 어떤 문장을 골라도 정답이 됩니다.');
        matches.filter((m) => !text.includes(m)).forEach((m) => err(id, `clue.match "${m}"가 원문에 없습니다. 원문에서 그대로 복사해 주세요.`));
      }

      if (c.story && (!c.story.room || !c.story.ask || !Array.isArray(c.story.messages) || !c.story.messages.length)) err(id, 'story에는 room, messages, ask가 필요합니다.');
      if (c.scene && c.scene.speakers && c.scene.speakers.length !== (c.scene.choices || []).length) err(id, 'scene.speakers 개수가 choices와 달라요.');

      ['trap', 'scene'].forEach((key) => {
        const q = c[key];
        if (!q || !q.question || !Array.isArray(q.choices) || q.choices.length < 2) { err(id, `${key}: question과 choices(2개 이상)가 필요합니다.`); return; }
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) err(id, `${key}: answer는 0부터 ${q.choices.length - 1} 사이여야 합니다.`);
        if (!q.explain) warn(id, `${key}: explain(해설)이 없습니다.`);
      });
    });
    return out;
  }

  root.validateData = validateData;
})(window);
