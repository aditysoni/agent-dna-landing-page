// The nav's menus (Product, Media, Company) on every page: they open on hover, click or focus, and close on Escape,
// a click outside or when focus leaves. In the phone and tablet drawer they fold open and shut on a tap, one at a
// time, starting with Product open; the page behind the open drawer is held still.
// Without this script the menus still open on hover and focus, and are simply open in the drawer (styles.css).
(() => {
  const groups = [...document.querySelectorAll('.nav__group')];
  if (!groups.length) return;
  document.documentElement.classList.add('nav-js');
  const wide = matchMedia('(min-width: 1101px)');
  const set = (g, open) => { g.classList.toggle('is-open', open); g.querySelector('.nav__top').setAttribute('aria-expanded', open); };
  const closeAll = (but) => groups.forEach((g) => g !== but && set(g, false));
  let timer;
  groups.forEach((g) => {
    const btn = g.querySelector('.nav__top');
    let byHover = false;
    g.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !wide.matches) return;
      clearTimeout(timer); closeAll(g);
      if (!g.classList.contains('is-open')) { byHover = true; set(g, true); }
    });
    // a short wait, so the pointer can cross from the button to the panel
    g.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && wide.matches) timer = setTimeout(() => set(g, false), 140); });
    btn.addEventListener('click', () => {
      if (!wide.matches) { const open = !g.classList.contains('is-open'); closeAll(g); set(g, open); return; }
      clearTimeout(timer);
      const open = !g.classList.contains('is-open') || byHover; // a click on a menu the pointer opened keeps it open
      byHover = false; closeAll(g); set(g, open);
    });
    g.addEventListener('focusout', (e) => { if (wide.matches && !g.contains(e.relatedTarget)) set(g, false); });
    g.querySelectorAll('.nav__panel a').forEach((a) => a.addEventListener('click', () => set(g, false)));

    // the picture on the right follows the item under the pointer (or in focus)
    const items = [...g.querySelectorAll('.nav__item[data-pv]')], views = [...g.querySelectorAll('.nav__pv')];
    const show = (item) => {
      items.forEach((i) => i.classList.toggle('is-on', i === item));
      views.forEach((v) => v.classList.toggle('is-on', v.dataset.pv === item.dataset.pv));
    };
    items.forEach((i) => { i.addEventListener('pointerenter', () => show(i)); i.addEventListener('focus', () => show(i)); });
  });
  document.addEventListener('click', (e) => { if (wide.matches && !e.target.closest('.nav__group')) closeAll(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = groups.find((g) => g.classList.contains('is-open'));
    if (open && wide.matches) { set(open, false); open.querySelector('.nav__top').focus(); }
  });
  // the drawer starts with Product open; the bar starts with all of them shut
  const reset = () => { closeAll(); if (!wide.matches) set(groups[0], true); };
  wide.addEventListener('change', reset);
  reset();

  // while the drawer is open the page behind it doesn't scroll (script.js and site.js open and close it)
  const nav = document.querySelector('.nav');
  new MutationObserver(() => {
    const open = nav.classList.contains('is-open');
    if (open && !document.documentElement.classList.contains('nav-open')) reset();
    document.documentElement.classList.toggle('nav-open', open);
  }).observe(nav, { attributes: true, attributeFilter: ['class'] });
})();
