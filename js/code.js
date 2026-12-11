/*
 * 완료 코드 만들기 / 확인하기
 * 형식:  점수(3자리)-무작위(2자)검증(2자)     예)  092-K7QX
 *
 * ※ 개인정보(학번·이름)는 코드에 들어가지 않습니다.
 * ※ 브라우저에서만 만드는 방식이라 완벽한 위조 방지는 아닙니다. '행사 참여 확인용'으로 쓰세요.
 */
(function (root) {
  'use strict';

  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function hash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return h;
  }

  function check(salt, score, nonce) {
    const n = hash(`${salt}|${score}|${nonce}`) % 1024;
    return ALPHABET[n >> 5] + ALPHABET[n & 31];
  }

  function make(score, salt) {
    const s = String(Math.max(0, Math.min(100, Math.round(score)))).padStart(3, '0');
    let nonce = '';
    for (let i = 0; i < 2; i++) nonce += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    return `${s}-${nonce}${check(salt, s, nonce)}`;
  }

  function verify(code, salt) {
    const m = /^(\d{3})-([A-Z0-9]{2})([A-Z0-9]{2})$/.exec(String(code || '').trim().toUpperCase());
    if (!m) return { valid: false, reason: '코드 형식이 올바르지 않습니다.' };
    const [, s, nonce, sum] = m;
    if (Number(s) > 100 || check(salt, s, nonce) !== sum) return { valid: false, reason: '검증 값이 맞지 않습니다.' };
    return { valid: true, score: Number(s) };
  }

  root.FactCode = { make, verify };
})(window);
