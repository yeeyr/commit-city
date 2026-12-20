// 건물 이름(문패) 규칙. 사이트와 scripts/names.js가 같이 씀.

export const REPO = 'yeeyr/commit-city';
export const SITE = 'https://yeeyr.github.io/commit-city/';
export const NAMEABLE = new Set(['house', 'apt', 'office', 'ware']);
export const MAX_LEN = 14;
export const PER_DAY = 3;

// 건물 번호: "블록이 생긴 날-자리(1~9)"
export const lotId = (blockDay, i) => `${blockDay}-${i + 1}`;
export function parseId(s) {
  const m = String(s || '').trim().replace(/[–—]/g, '-').match(/^(\d{1,5})\s*-\s*([1-9])$/);
  return m ? { day: +m[1], i: +m[2] - 1, id: `${+m[1]}-${m[2]}` } : null;
}

export function issueUrl(id) {
  const q = new URLSearchParams({ template: 'name-building.yml', title: `[이름] ${id}`, building: id });
  return `https://github.com/${REPO}/issues/new?${q}`;
}

// 쓸 수 없는 말. 띄어쓰기, 기호, 숫자를 빼고 소문자로 바꾼 뒤 찾음.
const BAD = [
  '씨발', '시발', '씨빨', '씨바', '쓰발', '씹', '좆', '존나', '졸라', '병신', '븅신', '빙신', '지랄', '염병',
  '개새', '개색', '개세', '새끼', '쌔끼', '니미', '니애미', '느금', '엿먹', '미친놈', '미친년', '닥쳐',
  '창녀', '걸레', '보지', '자지', '섹스', '야동', '변태', '강간', '자살', '살인', '마약', '도박', '카지노', '토토',
  '한남', '김치녀', '틀딱', '급식충', '맘충', '짱깨', '쪽바리', '흑형', '깜둥', '장애인새', '일베', '메갈',
  'fuck', 'fuk', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'porn', 'sex', 'nigg', 'nigga', 'fag', 'retard',
  'rape', 'nazi', 'hitler', 'slut', 'whore', 'asshole', 'bastard', 'casino', 'bet365', 'viagra',
];

export function normalize(s) {
  return String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

// 이름을 검사해서 { ok, reason }을 돌려줌. reason은 이슈 답글에 그대로 씀.
export function checkName(raw) {
  const name = normalize(raw);
  if (!name) return { ok: false, reason: '이름 칸이 비어 있음' };
  const len = [...name].length;
  if (len > MAX_LEN) return { ok: false, reason: `이름이 너무 김(${len}자). ${MAX_LEN}자까지만 됨` };
  if (/https?:|www\.|\.(com|net|kr|io|org|xyz|me|gg)\b|@/i.test(name)) return { ok: false, reason: '링크나 @멘션은 못 넣음' };
  if (/[\u3131-\u318e]/.test(name)) return { ok: false, reason: 'ㅋ, ㅅ 같은 낱자는 못 씀. 온전한 글자로만' };
  if (!/^[가-힣A-Za-z0-9 ·\-'’.!?&]+$/.test(name)) return { ok: false, reason: "한글, 영문, 숫자, 띄어쓰기와 · - ' . ! ? & 만 쓸 수 있음" };
  if (!/[가-힣A-Za-z]/.test(name)) return { ok: false, reason: '글자가 하나는 들어가야 함' };
  if (/(.)\1{3,}/.test(name)) return { ok: false, reason: '같은 글자를 너무 많이 이어 씀' };
  const flat = name.toLowerCase().replace(/[^가-힣a-z]/g, '');
  const leet = flat.replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's');
  if (BAD.some((w) => flat.includes(w) || leet.includes(w))) return { ok: false, reason: '쓸 수 없는 말이 들어 있음' };
  return { ok: true, name };
}

export const sameName = (a, b) => normalize(a).replace(/\s/g, '').toLowerCase() === normalize(b).replace(/\s/g, '').toLowerCase();
