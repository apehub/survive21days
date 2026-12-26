// Run after the single-file build: node tools/check-bundle.mjs
import {readFileSync} from 'node:fs';

// Only runtime GLBs, not every review sample. Update this list when adding or
// removing a runtime model. The chapter and Salt Bay share one flight.glb.
const runtime = {
  yard: ['alder', 'barrier', 'depot', 'stone', 'stump', 'verge', 'worker'],
  cast: ['hero', 'infected', 'officer'],
  props: ['props', 'refuge'],
  flight: ['flight'],
  chapter: ['clinic', 'operator', 'walker', 'patient', 'drone', 'escort', 'apron'],
};
const root = new URL('../', import.meta.url);
const originals = new Map();
for (const [dir, names] of Object.entries(runtime)) {
  for (const name of names) {
    const path = `art/review/${dir}/${name}.glb`;
    // Canonical Base64 is one-to-one with the bytes. Comparing the whole string
    // also catches junk and bad padding that Node's permissive decoder ignores.
    const data = readFileSync(new URL(path, root), 'base64');
    if (originals.has(data)) throw Error(`原件内容重复：${originals.get(data).path}、${path}`);
    originals.set(data, {path, positions: []});
  }
}

const html = readFileSync(new URL('dist/index.html', root), 'utf8');
const errors = [];
let count = 0;
// Scan the complete quoted payload, even when its magic bytes or alphabet are broken.
for (const match of html.matchAll(/data:model\/gltf-binary;base64,([^"'`]*)/gi)) {
  const [url, data] = match;
  const position = `#${++count} @${match.index}`;
  const quote = html[match.index - 1];
  if (!/["'`]/.test(quote) || quote !== html[match.index + url.length]) {
    errors.push(`${position} 模型 URL 引号不完整`);
  }
  const original = originals.get(data);
  if (original) {
    original.positions.push(position);
  } else {
    const bytes = Buffer.from(data, 'base64');
    errors.push(!data || bytes.toString('base64') !== data
      ? `${position} 模型 Base64 损坏`
      : `${position} 未知或损坏的模型（${bytes.length} 字节），与运行清单中任何原件均不符`);
  }
}
for (const {path, positions} of originals.values()) {
  if (!positions.length) errors.push(`缺少 ${path}`);
  if (positions.length > 1) errors.push(`重复 ${path}：${positions.join('、')}`);
}

const summary = `dist/index.html：内嵌 ${count} 个 GLB，运行清单 ${originals.size} 个`;
if (errors.length) {
  console.error([summary, ...errors].join('\n'));
  process.exitCode = 1;
} else {
  console.log(`${summary}，逐字节一致且各出现一次。`);
}
