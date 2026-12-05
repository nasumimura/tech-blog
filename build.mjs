// こじログ ビルドスクリプト
// posts/<slug>/index.html を読み、共通レイアウトで包んで dist/ に出力する。
// 依存ライブラリなし（検索インデックスは別途 pagefind が dist/ から作る）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import Prism from 'prismjs';
import loadLanguages from 'prismjs/components/index.js';

loadLanguages.silent = true;
loadLanguages(); // コードの色付けはビルド時に済ませる（閲覧側に JS を配らない）

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'dist');
const POSTS = path.join(ROOT, 'posts');

const SITE = {
  title: 'こじログ',
  desc: '自分向けの教科書。調べたこと、試したことを図と一緒に書きためる公開メモ。',
  repo: 'https://github.com/nasumimura/tech-blog',
};

// 表紙イラストの素材：Fluent Emoji Flat（Microsoft、MIT ライセンス）
const ICONS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'node_modules/@iconify-json/fluent-emoji-flat/icons.json'), 'utf8')).icons;
const COVER_COLORS = { blue: '#cfe3ff', yellow: '#ffe07a', coral: '#ffc2b8', mint: '#bfecd6', lilac: '#ddd2ff' };

// CSS/JS の URL に内容のハッシュを付け、更新後に古いキャッシュが使われないようにする
const asset = (f) => `${f}?v=${createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'src', f))).digest('hex').slice(0, 8)}`;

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
  for (const key of ['title', 'date', 'tags', 'summary', 'cover']) {
    if (!meta[key]) throw new Error(`posts/${slug}/index.html: メタ情報 "${key}" がありません`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) {
    throw new Error(`posts/${slug}/index.html: date は YYYY-MM-DD 形式で書いてください`);
  }
  if (!/^[a-z0-9-]+$/.test(slug)) {
    throw new Error(`posts/${slug}: フォルダ名は半角英小文字・数字・ハイフンのみにしてください`);
  }
  if (meta.updated && !/^\d{4}-\d{2}-\d{2}$/.test(meta.updated)) {
    throw new Error(`posts/${slug}/index.html: updated は YYYY-MM-DD 形式で書いてください`);
  }
  if (meta.order && !meta.series) {
    throw new Error(`posts/${slug}/index.html: order は series と一緒に書いてください`);
  }
  if (meta.series && !/^[1-9]\d*$/.test(meta.order || '')) {
    throw new Error(`posts/${slug}/index.html: series を書いたら、シリーズ内の読む順番を order: 1 のように書いてください`);
  }
  if (meta.color && !COVER_COLORS[meta.color]) {
    throw new Error(`posts/${slug}/index.html: color は ${Object.keys(COVER_COLORS).join(' / ')} のどれかにしてください`);
  }
  return {
    slug,
    cover: meta.cover,
    updated: meta.updated,
    color: meta.color,
    series: meta.series || '',
    order: meta.series ? Number(meta.order) : 0,
    title: meta.title,
    date: meta.date,
    summary: meta.summary,
    tags: meta.tags.replace(/^\[|\]$/g, '').split(',').map((t) => t.trim()).filter(Boolean),
    type: meta.type === 'standalone' ? 'standalone' : 'article',
    draft: meta.draft === 'true',
    body: raw.slice(m[0].length).trim(),
  };
}

// 表紙を用意する。cover が画像ファイル名ならそれを使い、絵文字名（1〜3 個）なら SVG を組み立てる
function prepareCover(p, dstDir) {
  if (/\.(svg|png|jpe?g|webp|avif)$/i.test(p.cover)) {
    if (!fs.existsSync(path.join(POSTS, p.slug, p.cover))) {
      throw new Error(`posts/${p.slug}: cover の画像 "${p.cover}" が見つかりません`);
    }
    return p.cover;
  }
  const names = p.cover.split(',').map((n) => n.trim()).filter(Boolean).slice(0, 3);
  for (const n of names) {
    if (!ICONS[n]) {
      const key = n.split('-')[0];
      const near = Object.keys(ICONS).filter((k) => k.includes(key)).slice(0, 12).join(', ');
      throw new Error(`posts/${p.slug}: cover の絵文字 "${n}" がありません。候補: ${near || '（npm run icons -- <英単語> で検索）'}`);
    }
  }
  const keys = Object.keys(COVER_COLORS);
  const hash = [...p.slug].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const bg = COVER_COLORS[p.color || keys[hash % keys.length]];
  const icon = (n, x, y, size, rot = 0) =>
    `<g transform="translate(${x} ${y}) rotate(${rot} ${size / 2} ${size / 2}) scale(${size / 32})">${ICONS[n].body}</g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 250">
<rect width="400" height="250" fill="${bg}"/>
<g fill="#fff" opacity=".7"><circle cx="52" cy="48" r="9"/><circle cx="352" cy="204" r="13"/><circle cx="330" cy="36" r="5"/><circle cx="84" cy="214" r="6"/></g>
<g stroke="#1a1a1a" stroke-width="3" stroke-linecap="round" fill="none"><path d="M28 196l14 0M35 189l0 14"/><path d="M362 96l12 0M368 90l0 12"/><path d="M300 222q8-10 16 0t16 0"/><path d="M60 92q7-9 14 0t14 0"/></g>
<circle cx="204" cy="131" r="88" fill="#1a1a1a"/><circle cx="200" cy="125" r="88" fill="#fff" stroke="#1a1a1a" stroke-width="3"/>
${icon(names[0], 136, 61, 128)}
${names[1] ? icon(names[1], 34, 112, 66, -14) : ''}
${names[2] ? icon(names[2], 298, 44, 66, 14) : ''}
</svg>
`;
  fs.writeFileSync(path.join(dstDir, 'cover.svg'), svg);
  return 'cover.svg';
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
<link rel="icon" href="${root}${asset('favicon.svg')}" type="image/svg+xml">
<link rel="icon" href="${root}${asset('favicon-32.png')}" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="${root}${asset('apple-touch-icon.png')}">
<link rel="stylesheet" href="${root}${asset('style.css')}">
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
  <div class="wrap">${SITE.title} は、AI と一緒に調べた内容をまとめた個人の学習メモです。誤りや古い情報を含むことがあります。<br><a href="${SITE.repo}" rel="noopener">ソースは GitHub</a></div>
</footer>
</body>
</html>
`;
}

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#(?:39|x27);/g, "'").replace(/&amp;/g, '&');

// 本文の加工：見出しに id を振って目次を作り、コードブロックに色を付ける
function processBody(body) {
  const toc = [];
  const used = new Set();
  let html = body.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g, (m0, lv, attrs, inner) => {
    const text = inner.replace(/<[^>]+>/g, '').trim();
    let id = (attrs.match(/\sid="([^"]+)"/) || [])[1];
    if (!id) {
      const base = unesc(text).replace(/[\s"'<>&#?%\/]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
      id = base;
      for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
      attrs += ` id="${id}"`;
    }
    used.add(id);
    toc.push({ lv: Number(lv), id, text });
    return `<h${lv}${attrs}>${inner}</h${lv}>`;
  });

  html = html.replace(/<pre([^>]*)>\s*<code([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/g, (m0, preAttrs, codeAttrs, inner) => {
    const lang = (codeAttrs.match(/language-([\w+#-]+)/) || [])[1] || '';
    const file = (preAttrs.match(/data-file="([^"]+)"/) || [])[1] || '';
    const grammar = lang && Prism.languages[lang];
    const code = grammar ? Prism.highlight(unesc(inner), grammar, lang) : inner;
    return `<div class="code-block">${file ? `<div class="code-file">${file}</div>` : ''}<pre class="language-${lang || 'text'}"><code>${code}</code></pre><button class="code-copy" type="button" data-pagefind-ignore>コピー</button></div>`;
  });
  return { html, toc };
}

const fmtDate = (d) => d.replaceAll('-', '.');
// シリーズごとに order 順に並べ、各記事に「シリーズの中の位置」を持たせる
function attachSeries(posts) {
  const map = new Map();
  for (const p of posts) {
    if (!p.series) continue;
    if (!map.has(p.series)) map.set(p.series, []);
    map.get(p.series).push(p);
  }
  for (const [name, list] of map) {
    list.sort((a, b) => a.order - b.order);
    list.forEach((p, i) => {
      if (i > 0 && list[i - 1].order === p.order) {
        throw new Error(`シリーズ「${name}」で order: ${p.order} が重複しています（${list[i - 1].slug} と ${p.slug}）`);
      }
      p.seriesList = list;
      p.seriesIndex = i;
    });
  }
  return map;
}

function renderSeriesNav(p) {
  const list = p.seriesList;
  if (!list) return '';
  const i = p.seriesIndex;
  const prev = list[i - 1];
  const next = list[i + 1];
  return `<nav class="series-nav" id="series" aria-label="シリーズ" data-pagefind-ignore>
        <p class="series-nav-title">シリーズ「${esc(p.series)}」<span>${i + 1} / ${list.length}</span></p>
        <ol>${list.map((q, j) => j === i
          ? `<li aria-current="page"><span>${esc(q.title)}</span></li>`
          : `<li><a href="../${q.slug}/">${esc(q.title)}</a></li>`).join('')}</ol>
        <div class="series-pn">${prev ? `<a class="prev" href="../${prev.slug}/"><small>← 前の記事</small>${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="next" href="../${next.slug}/"><small>次の記事 →</small>${esc(next.title)}</a>` : ''}</div>
      </nav>`;
}

const tagLink = (t, root) => `<a class="tag" href="${root}?tag=${encodeURIComponent(t)}">${esc(t)}</a>`;

function renderPost(p) {
  const { html, toc } = processBody(p.body);
  const tocList = toc.length
    ? `<ol>${toc.map((t) => `<li class="lv${t.lv}"><a href="#${encodeURIComponent(t.id)}">${t.text}</a></li>`).join('')}</ol>`
    : '';
  const main = `<div class="post-page" data-pagefind-body>
  <header class="post-head">
    <img class="post-cover" src="${esc(p.coverFile)}" width="400" height="250" alt="" data-pagefind-ignore>
    ${p.seriesList ? `<p class="post-series" data-pagefind-ignore><a href="#series">シリーズ「${esc(p.series)}」 ${p.seriesIndex + 1} / ${p.seriesList.length}</a></p>` : ''}
    <h1>${esc(p.title)}</h1>
    <p class="post-date"><time datetime="${p.date}">${fmtDate(p.date)}</time> に公開${p.updated ? `<span><time datetime="${p.updated}">${fmtDate(p.updated)}</time> に更新</span>` : ''}</p>
  </header>
  <div class="post-layout">
    <article class="post-card">
      <p class="tags" data-pagefind-ignore>${p.tags.map((t) => tagLink(t, '../../')).join('')}</p>
      ${tocList ? `<details class="toc-mobile" data-pagefind-ignore><summary>目次</summary>${tocList}</details>` : ''}
      <div class="prose">
${html}
      </div>
      ${renderSeriesNav(p)}
    </article>
    ${tocList ? `<aside class="post-side" data-pagefind-ignore><nav class="toc" aria-label="目次"><p class="toc-title">目次</p>${tocList}</nav></aside>` : ''}
  </div>
</div>
<p class="back"><a href="../../">← 記事一覧に戻る</a></p>
<script src="../../${asset('post.js')}" defer></script>`;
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

function renderIndex(posts, seriesMap) {
  const counts = new Map();
  for (const p of posts) for (const t of p.tags) counts.set(t, (counts.get(t) || 0) + 1);
  const tags = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'));

  // 新しく書き足したシリーズほど上に出す
  const series = [...seriesMap.entries()]
    .map(([name, list]) => ({ name, list, latest: list.reduce((d, p) => ((p.updated || p.date) > d ? (p.updated || p.date) : d), '') }))
    .sort((a, b) => b.latest.localeCompare(a.latest) || a.name.localeCompare(b.name, 'ja'));
  const singles = posts.filter((p) => !p.seriesList);

  const card = (p) => `  <li class="post card" data-slug="${p.slug}" data-tags="${esc(p.tags.join('|'))}" data-text="${esc((p.title + ' ' + p.summary + ' ' + p.tags.join(' ') + ' ' + p.series).toLowerCase())}">
    <a class="post-link" href="posts/${p.slug}/">
      <div class="card-meta">${p.seriesList
        ? `<span class="card-series">${esc(p.series)}</span><i></i><span>${p.seriesIndex + 1} / ${p.seriesList.length}</span>`
        : `<time datetime="${p.date}">${fmtDate(p.date)}</time><i></i><span>${esc(p.tags[0])}</span>`}</div>
      <img class="cover" src="posts/${p.slug}/${esc(p.coverFile)}" width="400" height="250" alt="" loading="lazy">
      <h2>${esc(p.title)}</h2>
      <p class="post-desc" data-summary="${esc(p.summary)}">${esc(p.summary)}</p>
    </a>
    <p class="tags">${p.tags.map((t) => tagLink(t, './')).join('')}</p>
  </li>`;

  // 一覧の並び：シリーズはまとめて読む順に、そのあとに単発の記事を新しい順に
  const ordered = [...series.flatMap((s) => s.list), ...singles];

  const main = `<section class="hero">
  <div class="hero-text">
    <h1>${SITE.title}</h1>
    <p>${SITE.desc}</p>
  </div>
  <img class="hero-photo" src="${asset('kojiro.jpg')}" width="1440" height="960" alt="ソファでくつろぐ猫のコジロウ">
</section>

${series.length ? `<section class="series-area" aria-labelledby="series-title">
  <h2 class="section-title" id="series-title">シリーズで読む</h2>
  <p class="section-lead">1 つの分野を順番に学び直すための記事のまとまり。1 本目が全体の地図なので、そこから番号順に読む。シリーズに入っていない記事は「その他」にまとめている。</p>
  <div class="series-grid">
${series.map((s) => `    <article class="series card">
      <a class="series-head" href="posts/${s.list[0].slug}/">
        <img src="posts/${s.list[0].slug}/${esc(s.list[0].coverFile)}" width="400" height="250" alt="" loading="lazy">
        <div><h3>${esc(s.name)}</h3><p>全 ${s.list.length} 本 ・ まずは 1 から</p></div>
      </a>
      <ol class="series-list">
${s.list.map((p, i) => `        <li><a href="posts/${p.slug}/"><b>${i + 1}</b><span>${esc(p.title)}</span></a></li>`).join('\n')}
      </ol>
    </article>`).join('\n')}
${singles.length ? `    <article class="series series-other card">
      <div class="series-head">
        <img src="posts/${singles[0].slug}/${esc(singles[0].coverFile)}" width="400" height="250" alt="" loading="lazy">
        <div><h3>その他</h3><p>全 ${singles.length} 本 ・ どれからでも</p></div>
      </div>
      <ul class="series-list">
${singles.map((p) => `        <li><a href="posts/${p.slug}/"><b aria-hidden="true"></b><span>${esc(p.title)}</span></a></li>`).join('\n')}
      </ul>
    </article>` : ''}
  </div>
</section>

<h2 class="section-title">すべての記事</h2>
` : ''}<section class="finder" aria-label="記事を探す">
  <input id="q" type="search" placeholder="記事を検索（本文も対象）" autocomplete="off" aria-label="記事を検索">
  <div class="tag-filter" id="tags">
    <button type="button" class="tag is-active" data-tag="">すべて <span>${posts.length}</span></button>
    ${tags.map(([t, n]) => `<button type="button" class="tag" data-tag="${esc(t)}">${esc(t)} <span>${n}</span></button>`).join('\n    ')}
  </div>
  <p class="status" id="status" aria-live="polite"></p>
</section>

<ul class="post-list" id="list">
${ordered.map(card).join('\n')}
</ul>
<p class="empty" id="empty" hidden>条件に合う記事がありません。</p>
<script type="module" src="${asset('index.js')}"></script>`;
  return layout({ root: '', main });
}

// ---- 公開前の確認用：1 記事を 1 枚の HTML にまとめる（npm run draft -- <slug>）----
// できた preview/<slug>.html を非公開のアーティファクトとして出し、本人の確認を取ってから公開する
const pv = process.argv.indexOf('--preview');
if (pv !== -1) {
  const slug = process.argv[pv + 1];
  const p = slug && fs.existsSync(path.join(POSTS, slug)) ? parsePost(slug) : null;
  if (!p) throw new Error('使い方: npm run draft -- <slug>（posts/<slug>/index.html が必要）');
  if (p.series) {
    const others = fs.readdirSync(POSTS, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== slug)
      .map((d) => parsePost(d.name))
      .filter((q) => q && !q.draft && q.series === p.series);
    attachSeries([p, ...others]);
  }
  const dir = path.join(ROOT, 'preview');
  fs.mkdirSync(dir, { recursive: true });
  let html;
  if (p.type === 'standalone') {
    html = p.body;
  } else {
    const isFile = /\.(svg|png|jpe?g|webp|avif)$/i.test(p.cover);
    p.coverFile = prepareCover(p, dir);
    const coverPath = path.join(isFile ? path.join(POSTS, slug) : dir, p.coverFile);
    const ext = path.extname(coverPath).slice(1).toLowerCase();
    const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext === 'jpg' ? 'jpeg' : ext}`;
    const dataUri = `data:${mime};base64,${fs.readFileSync(coverPath).toString('base64')}`;
    const css = fs.readFileSync(path.join(ROOT, 'src/style.css'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'src/post.js'), 'utf8');
    html = renderPost(p)
      .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
      .replace(`src="${esc(p.coverFile)}"`, () => `src="${dataUri}"`)
      .replace(/<script src="[^"]*post\.js[^"]*" defer><\/script>/, () => `<script>${js}</script>`)
      .replace('<body>', () => '<body>\n<p style="margin:0;padding:8px 16px;background:#1a1a1a;color:#fff;font-size:13px;text-align:center">公開前の確認用プレビュー（まだブログには載っていません）</p>');
    if (!isFile) fs.rmSync(path.join(dir, 'cover.svg'));
  }
  fs.writeFileSync(path.join(dir, `${slug}.html`), html);
  console.log(`preview/${slug}.html を出力しました`);
  process.exit(0);
}

// ---- 実行 ----
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const posts = fs.readdirSync(POSTS, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => parsePost(d.name))
  .filter((p) => p && !p.draft)
  .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
const seriesMap = attachSeries(posts);

for (const p of posts) {
  const src = path.join(POSTS, p.slug);
  const dst = path.join(OUT, 'posts', p.slug);
  fs.cpSync(src, dst, { recursive: true }); // 画像などの添付ファイルも一緒に運ぶ
  p.coverFile = prepareCover(p, dst);
  fs.writeFileSync(path.join(dst, 'index.html'), p.type === 'standalone' ? renderStandalone(p) : renderPost(p));
}

for (const f of ['style.css', 'index.js', 'post.js', 'kojiro.jpg', 'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png']) {
  fs.copyFileSync(path.join(ROOT, 'src', f), path.join(OUT, f));
}
fs.writeFileSync(path.join(OUT, 'index.html'), renderIndex(posts, seriesMap));
fs.writeFileSync(path.join(OUT, '404.html'), layout({
  title: 'ページが見つかりません',
  root: '/tech-blog/',
  main: '<p class="empty">ページが見つかりませんでした。<a href="/tech-blog/">記事一覧へ</a></p>',
}));

console.log(`${posts.length} 件の記事を dist/ に出力しました`);
