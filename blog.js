// Blog: "Copy link" on a post.
(() => {
  const copy = document.querySelector('[data-copy]');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(copy.dataset.copy); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Couldn’t copy'; }
      clearTimeout(copy.t); copy.t = setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
    });
  }
})();
