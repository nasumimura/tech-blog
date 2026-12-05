// 記事ページ：コードのコピーと、目次の現在位置表示
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('.code-copy');
  if (!btn) return;
  const code = btn.parentElement.querySelector('pre code');
  try {
    await navigator.clipboard.writeText(code.innerText);
    btn.textContent = 'コピーしました';
  } catch {
    btn.textContent = 'コピーできませんでした';
  }
  setTimeout(() => { btn.textContent = 'コピー'; }, 1600);
});

const items = [...document.querySelectorAll('.toc li')];
if (items.length) {
  const heads = items.map((li) =>
    document.getElementById(decodeURIComponent(li.querySelector('a').hash.slice(1))));
  let queued = false;
  const update = () => {
    queued = false;
    let current = 0;
    heads.forEach((h, i) => { if (h && h.getBoundingClientRect().top < 120) current = i; });
    items.forEach((li, i) => li.classList.toggle('is-active', i === current));
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}
