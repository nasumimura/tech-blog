// トップページ：タグ絞り込み + Pagefind による全文検索
const items = [...document.querySelectorAll('.post')];
const list = document.getElementById('list');
const input = document.getElementById('q');
const tagBox = document.getElementById('tags');
const status = document.getElementById('status');
const empty = document.getElementById('empty');

const params = new URLSearchParams(location.search);
let tag = params.get('tag') || '';
let query = params.get('q') || '';
let pagefind; // undefined: 未読込 / null: 使えない
let run = 0;

async function fullTextSearch(q) {
  if (pagefind === undefined) {
    try {
      pagefind = await import(new URL('pagefind/pagefind.js', document.baseURI).href);
      await pagefind.init();
    } catch {
      pagefind = null;
    }
  }
  if (!pagefind) return null;
  const res = await pagefind.search(q);
  const data = await Promise.all(res.results.slice(0, 100).map((r) => r.data()));
  const hits = new Map();
  data.forEach((d, i) => {
    const m = d.url.match(/posts\/([^/]+)\//);
    if (m && !hits.has(m[1])) hits.set(m[1], { rank: i, excerpt: d.excerpt });
  });
  return hits;
}

async function apply() {
  const mine = ++run;
  const q = query.trim();
  let hits = null;
  if (q) {
    hits = await fullTextSearch(q);
    if (mine !== run) return; // 入力が進んでいたら古い結果は捨てる
  }

  let shown = 0;
  const order = [];
  for (const li of items) {
    const tagOk = !tag || li.dataset.tags.split('|').includes(tag);
    const hit = hits ? hits.get(li.dataset.slug) : null;
    // Pagefind が使えない場合はタイトル・概要・タグの部分一致で代用
    const textOk = !q || (hits ? !!hit : li.dataset.text.includes(q.toLowerCase()));
    li.hidden = !(tagOk && textOk);
    const desc = li.querySelector('.post-desc');
    if (hit && !li.hidden) desc.innerHTML = hit.excerpt;
    else desc.textContent = desc.dataset.summary;
    if (!li.hidden) shown++;
    order.push([hit ? hit.rank : Infinity, li]);
  }
  if (hits) order.sort((a, b) => a[0] - b[0]).forEach(([, li]) => list.append(li));
  else items.forEach((li) => list.append(li));

  for (const b of tagBox.querySelectorAll('button')) b.classList.toggle('is-active', b.dataset.tag === tag);
  empty.hidden = shown > 0;
  status.textContent = q || tag ? `${shown} 件` : '';

  const next = new URLSearchParams();
  if (tag) next.set('tag', tag);
  if (q) next.set('q', q);
  history.replaceState(null, '', next.size ? `?${next}` : location.pathname);
}

let timer;
input.addEventListener('input', () => {
  query = input.value;
  clearTimeout(timer);
  timer = setTimeout(apply, 150);
});
tagBox.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  tag = b.dataset.tag;
  apply();
});
list.addEventListener('click', (e) => {
  const a = e.target.closest('a.tag');
  if (!a) return;
  e.preventDefault();
  tag = new URL(a.href).searchParams.get('tag') || '';
  apply();
  window.scrollTo({ top: tagBox.offsetTop - 80, behavior: 'smooth' });
});

input.value = query;
apply();
