// 하루치 블록을 지어서 data/city.json에 붙임.
// 사용: node scripts/grow.js [--date YYYY-MM-DD] [--message-file 경로]
// 날짜를 안 주면 한국 시각 기준 오늘. 그날 이미 지었으면 아무것도 안 함.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { replay, growDay, CITY_NAME, SEED } from '../lib/world.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = join(root, 'data', 'city.json');

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

function todayKST() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

const date = opt('--date') || todayKST();
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
  console.error('날짜 형식이 이상함:', date);
  process.exit(1);
}

const data = existsSync(file)
  ? JSON.parse(readFileSync(file, 'utf8'))
  : { name: CITY_NAME, seed: SEED, days: [] };

const last = data.days[data.days.length - 1];
if (last && last.date >= date) {
  console.log(`${date}는 이미 지었음 (${last.day}일째). 건너뜀.`);
  process.exit(0);
}

const st = replay(data.days);
const rec = growDay(st, date);
data.days.push(rec);

// 하루를 한 줄로 써서 커밋 diff가 하루 한 줄씩 늘어나게 함
const body = data.days.map((d) => '    ' + JSON.stringify(d)).join(',\n');
const json = `{\n  "name": ${JSON.stringify(data.name)},\n  "seed": ${data.seed},\n  "days": [\n${body}\n  ]\n}\n`;
writeFileSync(file, json);

const msg = `${rec.day}일째 (${rec.date}, ${rec.weather}): ${rec.line}`;
const mf = opt('--message-file');
if (mf) writeFileSync(mf, msg + '\n');
console.log(msg);
