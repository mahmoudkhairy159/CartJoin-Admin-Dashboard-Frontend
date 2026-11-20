import { readFileSync } from 'node:fs';

function scanDups(text, file) {
  const stack = [new Map()];
  const dup = [];
  let i = 0;
  const n = text.length;
  let inStr = false;
  let esc = false;
  let cur = '';
  let state = 'value';
  let inArray = 0;
  while (i < n) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') {
        inStr = false;
        if (state === 'key') {
          const map = stack[stack.length - 1];
          map.set(cur, (map.get(cur) ?? 0) + 1);
          cur = '';
          state = 'colon';
        }
      } else cur += c;
      i++;
      continue;
    }
    if (c === '"') {
      inStr = true;
      cur = '';
      i++;
      continue;
    }
    if (c === '{') {
      stack.push(new Map());
      state = 'key';
      i++;
      continue;
    }
    if (c === '}') {
      const m = stack.pop();
      for (const [k, v] of m) if (v > 1) dup.push(k);
      state = 'value';
      i++;
      continue;
    }
    if (c === '[') {
      inArray++;
      i++;
      continue;
    }
    if (c === ']') {
      inArray--;
      state = 'value';
      i++;
      continue;
    }
    if (c === ':' && inArray === 0) state = 'value';
    if (c === ',' && inArray === 0) state = 'key';
    i++;
  }
  console.log(
    file +
      ': raw duplicate keys at same object level: ' +
      (dup.length ? [...new Set(dup)].join(', ') : 'none'),
  );
}

function flat(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, path, out);
    else out.add(path);
  }
}

scanDups(readFileSync('public/i18n/en.json', 'utf8'), 'en.json');
scanDups(readFileSync('public/i18n/ar.json', 'utf8'), 'ar.json');

const en = new Set();
const ar = new Set();
flat(JSON.parse(readFileSync('public/i18n/en.json', 'utf8')), '', en);
flat(JSON.parse(readFileSync('public/i18n/ar.json', 'utf8')), '', ar);
const onlyEn = [...en].filter((k) => !ar.has(k));
const onlyAr = [...ar].filter((k) => !en.has(k));
console.log('en leaf keys:', en.size, '| ar leaf keys:', ar.size);
console.log('only in en:', onlyEn.length, onlyEn.slice(0, 8).join(', '));
console.log('only in ar:', onlyAr.length, onlyAr.slice(0, 8).join(', '));
