// 表紙に使える絵文字名を検索する： npm run icons -- rocket
import fs from 'node:fs';
const icons = JSON.parse(fs.readFileSync(new URL('../node_modules/@iconify-json/fluent-emoji-flat/icons.json', import.meta.url), 'utf8')).icons;
const words = process.argv.slice(2).map((w) => w.toLowerCase());
const hit = Object.keys(icons).filter((k) => !/-(light|medium-light|medium|medium-dark|dark)$/.test(k) && words.every((w) => k.includes(w)));
console.log(hit.length ? hit.join('\n') : '見つかりません。別の英単語で試してください。');
