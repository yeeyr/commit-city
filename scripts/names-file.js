// data/names.json 읽고 쓰기. 건물 하나가 한 줄.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const namesFile = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'names.json');

export function readNames() {
  return existsSync(namesFile) ? JSON.parse(readFileSync(namesFile, 'utf8')) : {};
}

export function writeNames(names) {
  const ids = Object.keys(names).sort((a, b) => {
    const [x, y] = a.split('-').map(Number), [p, q] = b.split('-').map(Number);
    return x - p || y - q;
  });
  const body = ids.map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify(names[id])}`).join(',\n');
  writeFileSync(namesFile, ids.length ? `{\n${body}\n}\n` : '{}\n');
}
