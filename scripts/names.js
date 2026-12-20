// 건물 이름 신청(이슈)을 처리함. GitHub Actions에서 돌림.
//
//   node scripts/names.js check --out 결과.json
//     열린 "[이름]" 이슈를 모두 읽어서 data/names.json에 반영하고, 결과를 파일로 남김.
//   node scripts/names.js reply --in 결과.json
//     커밋이 올라간 뒤에 각 이슈에 답글을 달고 닫음.
//
// 필요한 환경변수: GH_TOKEN(또는 GITHUB_TOKEN), GITHUB_REPOSITORY
// 이슈 내용은 텍스트로만 읽고, 어떤 경우에도 실행하지 않음.
import { readFileSync, writeFileSync } from 'node:fs';
import { readNames, writeNames } from './names-file.js';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { replay, KIND_LABEL, josa } from '../lib/world.js';
import { NAMEABLE, PER_DAY, SITE, parseId, checkName, sameName, normalize } from '../lib/names.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cityFile = join(root, 'data', 'city.json');

const [cmd, ...args] = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const repo = process.env.GITHUB_REPOSITORY || 'yeeyr/commit-city';

async function gh(path, init = {}) {
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'commit-city-names',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
  });
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${path} → ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

function todayKST() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }

// 이슈 양식 본문: "### 건물 번호\n\n14-5\n\n### 이름\n\n...". 제목 "[이름] 14-5 문패" 도 받아 줌.
export function parseIssue(title, body) {
  const fields = {};
  const parts = String(body || '').replace(/\r/g, '').split(/^###\s+/m).slice(1);
  for (const p of parts) {
    const nl = p.indexOf('\n');
    const label = (nl < 0 ? p : p.slice(0, nl)).trim();
    const value = (nl < 0 ? '' : p.slice(nl + 1)).trim();
    fields[label] = value === '_No response_' ? '' : value;
  }
  let id = fields['건물 번호'], name = fields['이름'];
  const t = String(title || '').replace(/^\[이름\]\s*/, '');
  const m = t.match(/^(\d{1,5}\s*-\s*[1-9])\s*(.*)$/);
  if (!id && m) id = m[1];
  if (!name && m && m[2]) name = m[2];
  // 여러 줄로 쓴 이름은 첫 줄만
  name = normalize(String(name || '').split('\n')[0]);
  return { id: id || '', name };
}

// 신청 하나를 판단. names는 바뀔 수 있음(통과하면 추가).
export function judge(st, names, issue, today) {
  const login = issue.user?.login || '';
  const { id: rawId, name: rawName } = parseIssue(issue.title, issue.body);
  const pid = parseId(rawId);
  if (!pid) return { ok: false, reason: '건물 번호를 못 읽었음. 사이트에서 블록을 누르면 나오는 `14-5` 같은 번호를 적어 줘' };
  const b = st.blocks[pid.day - 1];
  if (!b) return { ok: false, reason: `${pid.id}번 건물은 아직 없음. ${st.blocks.length}일째까지만 지어졌음` };
  const lot = b.lots[pid.i];
  if (!NAMEABLE.has(lot.t)) {
    const what = lot.t === 'shop' || lot.t === 'landmark' ? `이미 '${lot.n}' 이름이 있는 곳` : `${josa(KIND_LABEL[lot.t] || '빈 땅', '이라서', '라서')} 문패를 달 데가 없음`;
    return { ok: false, reason: `${pid.id}번은 ${what}. 집, 아파트, 사무소, 창고에만 이름을 붙일 수 있음` };
  }
  if (names[pid.id]) return { ok: false, reason: `${pid.id}번에는 이미 '${names[pid.id].name}' 문패가 걸려 있음. 먼저 신청한 사람이 임자` };
  const c = checkName(rawName);
  if (!c.ok) return { ok: false, reason: c.reason };
  const taken = Object.values(names).some((v) => sameName(v.name, c.name)) ||
    st.blocks.some((x) => sameName(x.street, c.name) || (x.name && sameName(x.name, c.name)) || x.lots.some((l) => l.n && sameName(l.n, c.name)));
  if (taken) return { ok: false, reason: `'${c.name}' 이름은 도시 안에 이미 있음. 다른 이름으로` };
  const mine = Object.values(names).filter((v) => v.by === login && v.at === today).length;
  if (mine >= PER_DAY) return { ok: false, reason: `한 사람은 하루에 ${PER_DAY}곳까지만 붙일 수 있음. 내일 다시` };
  const entry = { name: c.name, by: login, issue: issue.number, at: today };
  names[pid.id] = entry;
  return { ok: true, id: pid.id, name: c.name, day: b.day, where: `${b.street}의 ${KIND_LABEL[lot.t]}` };
}

async function check() {
  const out = opt('--out');
  const data = JSON.parse(readFileSync(cityFile, 'utf8'));
  const st = replay(data.days);
  const names = readNames();
  const today = todayKST();
  const list = await gh(`/repos/${repo}/issues?state=open&sort=created&direction=asc&per_page=100`);
  const todo = list.filter((x) => !x.pull_request && (/^\[이름\]/.test(x.title) || /^###\s+건물 번호/m.test(x.body || '')));
  const results = [];
  for (const issue of todo) {
    const r = judge(st, names, issue, today);
    results.push({ number: issue.number, login: issue.user?.login, ...r });
    console.log(`#${issue.number} ${r.ok ? '통과' : '거절'}: ${r.ok ? `${r.id} ${r.name}` : r.reason}`);
  }
  if (results.some((r) => r.ok)) writeNames(names);
  const okList = results.filter((r) => r.ok);
  const msg = okList.length
    ? `문패 ${okList.length}개: ` + okList.map((r) => `${r.id} '${r.name}'`).join(', ')
    : '';
  if (out) writeFileSync(out, JSON.stringify({ results, msg }, null, 2));
}

async function reply() {
  const { results } = JSON.parse(readFileSync(opt('--in'), 'utf8'));
  for (const r of results) {
    const body = r.ok
      ? `'${r.name}' 문패를 ${r.id}번 건물(${r.where})에 걸었음.\n\n사이트에는 몇 분 안에 보임: ${SITE}#${r.day}\n\n다음 날 연대기에도 한 줄 남음.`
      : `이번 신청은 못 받았음.\n\n- ${r.reason}\n\n고쳐서 새 이슈로 다시 신청해 줘.`;
    await gh(`/repos/${repo}/issues/${r.number}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
    await gh(`/repos/${repo}/issues/${r.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed', state_reason: r.ok ? 'completed' : 'not_planned' }) });
  }
}

if (cmd === 'check') await check();
else if (cmd === 'reply') await reply();
else if (cmd) { console.error('check 또는 reply'); process.exit(1); }
