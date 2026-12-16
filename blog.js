// Blog: the category buttons on the list, and "Copy link" on a post. Without this script every post is shown.
(() => {
  const copy = document.querySelector('[data-copy]');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Couldn’t copy'; }
      clearTimeout(copy.t); copy.t = setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
    });
  }

  const bar = document.querySelector('.bl-filter');
  if (!bar) return;
  const grid = document.querySelector('.bl-grid'), buttons = [...bar.querySelectorAll('button')];
  bar.hidden = false;
  buttons.forEach((b) => b.addEventListener('click', () => {
    const want = b.dataset.category;
    buttons.forEach((o) => o.setAttribute('aria-pressed', o === b));
    grid.classList.toggle('is-filtered', !!want); // one category is a plain list, without the featured post
    [...grid.children].forEach((c) => { c.hidden = !!want && c.dataset.category !== want; });
  }));
})();
