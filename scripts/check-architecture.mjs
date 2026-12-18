// Проверяет правило: код в src/modules не зависит от React и интерфейса.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/modules', import.meta.url).pathname;
const bad = [];
for (const f of readdirSync(root, { recursive: true })) {
  if (!/\.tsx?$/.test(f)) continue;
  const src = readFileSync(join(root, f), 'utf8');
  if (f.endsWith('.tsx') || /from\s+['"](react|react-dom|.*\/(ui|pages|app)(\/|['"]))/.test(src)) bad.push(f);
}
if (bad.length) {
  console.error('Игровые модули не должны зависеть от интерфейса:\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log('Архитектура: OK');
