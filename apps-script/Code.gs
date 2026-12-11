/**
 * 수사 완료 기록장 (Google Apps Script)
 * - 게임이 보낸 완료 코드를 시간과 함께 시트에 적고, 선생님 페이지에 목록을 돌려줍니다.
 * - 학번·이름은 받지 않습니다.
 *
 * 설치: 새 구글 스프레드시트 → 확장 프로그램 → Apps Script → 이 내용을 붙여넣기
 *      → 아래 TEACHER_PASSWORD 줄 한 곳만 바꾸기 → 배포 → 새 배포 → 유형 '웹 앱'
 *      → 실행 계정 '나', 액세스 권한 '모든 사용자' → 나온 /exec 주소를 data/config.json 의 recordUrl 에 넣기
 * ※ 바꾼 비밀번호는 GitHub에 올리지 마세요. (이 파일의 사본에는 바꾸기 전 값을 두세요)
 */
const TEACHER_PASSWORD = '여기를-바꾸세요';
const SHEET_NAME = '수사기록';

function doPost(e) {
  let body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json({ error: '잘못된 요청' }); }

  if (body.action === 'add') {
    const code = String(body.code || '').toUpperCase();
    if (!/^\d{3}-[A-Z2-9]{4}$/.test(code)) return json({ error: '코드 형식 오류' });
    sheet().appendRow([new Date(), "'" + code, Number(code.slice(0, 3))]); // ' = 글자 그대로 저장
    return json({ ok: true });
  }

  if (body.action === 'list') {
    if (TEACHER_PASSWORD.indexOf('여기를') === 0) return json({ error: 'Apps Script에서 비밀번호를 먼저 바꿔 주세요.' });
    if (body.password !== TEACHER_PASSWORD) return json({ error: '비밀번호가 달라요.' });
    const rows = sheet().getDataRange().getValues().slice(1)
      .map((r) => ({ time: new Date(r[0]).toISOString(), code: String(r[1]), score: Number(r[2]) }));
    return json({ rows: rows.reverse().slice(0, 1000) });
  }

  return json({ error: '알 수 없는 요청' });
}

function sheet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let s = book.getSheetByName(SHEET_NAME);
  if (!s) {
    s = book.insertSheet(SHEET_NAME);
    s.appendRow(['완료 시간', '완료 코드', '점수']);
  }
  return s;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
