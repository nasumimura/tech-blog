// こじログ ビルドスクリプト
// posts/<slug>/index.html を読み、共通レイアウトで包んで dist/ に出力する。
// 依存ライブラリなし（検索インデックスは別途 pagefind が dist/ から作る）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');
const POSTS = path.join(ROOT, 'posts');

const SITE = {
  title: 'こじログ',
  desc: '調べたこと、試したことを図と一緒にまとめる技術メモ。',
  repo: 'https://github.com/nasumimura/tech-blog',
};

const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 先頭の <!-- key: value --> コメントをメタ情報として読む
function parsePost(slug) {
  const file = path.join(POSTS, slug, 'index.html');
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, 'utf8');
  const m = raw.match(/^\s*<!--([\s\S]*?)-->/);
  if (!m) throw new Error(`posts/${slug}/index.html: 先頭にメタ情報コメントがありません`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^\s*([a-z]+)\s*:\s*(.*?)\s*$/);
    if (kv) meta[kv[1]] = kv[2];
  }
  for (const key of ['title', 'date', 'tags', 'summary']) {
    if (!meta[key]) throw new Error(`posts/${slug}/index.html: メタ情報 "${key}" がありません`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) {
    throw new Error(`posts/${slug}/index.html: date は YYYY-MM-DD 形式で書いてください`);
  }
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error(`posts/${slug}: フォルダ名は半角英小文字・数字・ハイフンのみにしてください`);
  }
  return {
    slug,
    title: meta.title,
    date: meta.date,
    summary: meta.summary,
    tags: meta.tags.replace(/^\[|\]$/g, '').split(',').map((t) => t.trim()).filter(Boolean),
    type: meta.type === 'standalone' ? 'standalone' : 'article',
    draft: meta.draft === 'true',
    body: raw.slice(m[0].length).trim(),
  };
}

function layout({ title, desc, root, main }) {
  const pageTitle = title ? `${title} | ${SITE.title}` : SITE.title;
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(desc || SITE.desc)}">
<meta property="og:title" content="${esc(pageTitle)}">
<meta property="og:description" content="${esc(desc || SITE.desc)}">
<meta property="og:type" content="${title ? 'article' : 'website'}">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<header class="site-header">
  <div class="wrap">
    <a class="brand" href="${root || './'}">${SITE.title}</a>
    <nav><a href="${root || './'}">記事一覧</a><a href="${SITE.repo}" rel="noopener">GitHub</a></nav>
  </div>
</header>
<main class="wrap">
${main}
</main>
<footer class="site-footer">
  <div class="wrap">${SITE.title} — <a href="${SITE.repo}" rel="noopener">ソースは GitHub</a></div>
</footer>
</body>
</html>
`;
}

const fmtDate = (d) => d.replaceAll('-', '.');
const tagLink = (t, root) => `<a class="tag" href="${root}?tag=${encodeURIComponent(t)}">${esc(t)}</a>`;

function renderPost(p) {
  const main = `<article class="post-page" data-pagefind-body>
  <header class="post-head">
    <p class="post-date"><time datetime="${p.date}">${fmtDate(p.date)}</time></p>
    <h1>${esc(p.title)}</h1>
    <p class="post-summary">${esc(p.summary)}</p>
    <p class="tags" data-pagefind-ignore>${p.tags.map((t) => tagLink(t, '../../')).join('')}</p>
  </header>
  <div class="prose">
${p.body}
  </div>
</article>
<p class="back"><a href="../../">← 記事一覧に戻る</a></p>`;
  return layout({ title: p.title, desc: p.summary, root: '../../', main });
}

// アーティファクトをそのまま載せる場合：元の HTML に検索用の印と「戻る」リンクだけ足す
function renderStandalone(p) {
  let html = p.body;
  if (!/<body[\s>]/i.test(html)) {
    throw new Error(`posts/${p.slug}/index.html: type: standalone には <body> を含む完全な HTML が必要です`);
  }
  html = html.replace(/<body(\s[^>]*)?>/i, (m0, attrs = '') =>
    `<body${attrs} data-pagefind-body>
<a href="../../" data-pagefind-ignore style="position:fixed;left:12px;bottom:12px;z-index:99999;padding:6px 12px;border-radius:999px;background:#fff;border:1px solid #d5dbe3;color:#2f5f8f;font:13px/1.4 system-ui,sans-serif;text-decoration:none;box-shadow:0 1px 4px rgba(0,0,0,.08)">← ${SITE.title}</a>`);
  return html;
}

function renderIndex(posts) {
  const counts = new Map();
  for (const p of posts) for (const t of p.tags) counts.set(t, (counts.get(t) || 0) + 1);
  const tags = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'));

  const main = `<section class="hero">
  <div class="hero-text">
    <h1>${SITE.title}</h1>
    <p>${SITE.desc}</p>
    <p class="hero-note">写真は看板猫のコジロウです。</p>
  </div>
  <img class="hero-photo" src="kojiro.jpg" width="1440" height="960" alt="ソファでくつろぐ猫のコジロウ">
</section>

<section class="finder" aria-label="記事を探す">
  <input id="q" type="search" placeholder="記事を検索（本文も対象）" autocomplete="off" aria-label="記事を検索">
  <div class="tag-filter" id="tags">
    <button type="button" class="tag is-active" data-tag="">すべて <span>${posts.length}</span></button>
    ${tags.map(([t, n]) => `<button type="button" class="tag" data-tag="${esc(t)}">${esc(t)} <span>${n}</span></button>`).join('\n    ')}
  </div>
  <p class="status" id="status" aria-live="polite"></p>
</section>

<ul class="post-list" id="list">
${posts.map((p) => `  <li class="post" data-slug="${p.slug}" data-tags="${esc(p.tags.join('|'))}" data-text="${esc((p.title + ' ' + p.summary + ' ' + p.tags.join(' ')).toLowerCase())}">
    <a class="post-link" href="posts/${p.slug}/">
      <time datetime="${p.date}">${fmtDate(p.date)}</time>
      <h2>${esc(p.title)}</h2>
      <p class="post-desc" data-summary="${esc(p.summary)}">${esc(p.summary)}</p>
    </a>
    <p class="tags">${p.tags.map((t) => tagLink(t, './')).join('')}</p>
  </li>`).join('\n')}
</ul>
<p class="empty" id="empty" hidden>条件に合う記事がありません。</p>
<script type="module" src="index.js"></script>`;
  return layout({ root: '', main });
}

// ---- 実行 ----
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const posts = fs.readdirSync(POSTS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => parsePost(d.name))
  .filter((p) => p && !p.draft)
  .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

for (const p of posts) {
  const src = path.join(POSTS, p.slug);
  const dst = path.join(OUT, 'posts', p.slug);
  fs.cpSync(src, dst, { recursive: true }); // 画像などの添付ファイルも一緒に運ぶ
  fs.writeFileSync(path.join(dst, 'index.html'), p.type === 'standalone' ? renderStandalone(p) : renderPost(p));
}

for (const f of ['style.css', 'index.js', 'kojiro.jpg']) {
  fs.copyFileSync(path.join(ROOT, 'src', f), path.join(OUT, f));
}
fs.writeFileSync(path.join(OUT, 'index.html'), renderIndex(posts));
fs.writeFileSync(path.join(OUT, '404.html'), layout({
  title: 'ページが見つかりません',
  root: '/tech-blog/',
  main: '<p class="empty">ページが見つかりませんでした。<a href="/tech-blog/">記事一覧へ</a></p>',
}));

console.log(`${posts.length} 件の記事を dist/ に出力しました`);
