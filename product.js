// Product pages (SDK, Gateway): the tabs, the install line's copy button, and the envelope that is signed, extended
// and verified once it scrolls into view. Without this script the first tab and the finished envelope are shown.
(() => {
  // tabs: a click or the arrow keys pick one; the others leave the tab order, as screen readers expect
  document.querySelectorAll('[role="tablist"]').forEach((list) => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const pick = (t, focus) => {
      tabs.forEach((x) => {
        const on = x === t;
        x.setAttribute('aria-selected', on);
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => pick(t));
      t.addEventListener('keydown', (e) => {
        const n = tabs.length;
        const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        pick(tabs[(to + n) % n], true);
      });
    });
  });

  // copy the install line
  const copy = document.getElementById('pipCopy');
  if (copy) copy.addEventListener('click', async () => {
    let ok = true;
    try { await navigator.clipboard.writeText('pip install agent-dna'); } catch (e) { ok = false; }
    copy.textContent = ok ? 'Copied' : 'Failed';
    clearTimeout(copy.t); copy.t = setTimeout(() => { copy.textContent = 'Copy'; }, 1800);
  });

  // the envelope: signed by the user, carried to the agent, checked and wrapped, then the same again at the tool.
  // A part waits behind a wait- class until its beat takes it away (product.css)
  const stage = document.getElementById('envStage');
  if (!stage || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const WAITS = ['wait-in', 'wait-trip', 'wait-tag', 'wait-wrap', 'wait-stop'];
  const [user, agent, tool] = stage.querySelectorAll('.env-stop__box > .env');
  const [, agentStop, toolStop] = stage.querySelectorAll('.env-stop');
  const [toAgent, toTool] = stage.querySelectorAll('.env-link');
  const toldAgent = agent.querySelector('.env'), toldTool = tool.querySelector('.env'); // what each was handed
  const own = (env) => env.querySelector(':scope > .env__by .pd-tag');
  const show = (el) => el.classList.remove(...WAITS);

  // the copy starts on top of the original and glides to its own place, across or (on phones) down
  const trips = [];
  const travel = (from, to, link, stop) => {
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const x = a.left + a.width / 2 - b.left - b.width / 2, y = a.top + a.height / 2 - b.top - b.height / 2;
    show(to); show(stop);
    link.classList.add('is-go');
    if (!to.animate) return;
    to.classList.add('is-trip');
    const trip = to.animate([{ transform: `translate(${x}px, ${y}px)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'none', opacity: 1 }],
      { duration: 900, easing: 'cubic-bezier(.65,0,.35,1)' });
    trip.onfinish = trip.oncancel = () => to.classList.remove('is-trip');
    trips.push(trip);
  };

  // [when, in ms from the start; what happens]
  const beats = [
    [150, () => show(user)],
    [600, () => show(own(user))],
    [1200, () => travel(user, toldAgent, toAgent, agentStop)],
    [2200, () => show(own(toldAgent))],
    [2650, () => show(agent)],
    [3100, () => show(own(agent))],
    [3700, () => travel(agent, toldTool, toTool, toolStop)],
    [4700, () => show(own(toldTool))],
    [4950, () => show(own(toldTool.querySelector('.env')))],
    [5400, () => show(tool)],
    [5850, () => show(own(tool))],
  ];
  let timers = [];
  const stop = () => { timers.forEach(clearTimeout); timers = []; trips.splice(0).forEach((t) => t.cancel()); };
  const reset = () => {
    stop();
    stage.classList.add('is-live', 'is-reset');
    [toAgent, toTool].forEach((l) => l.classList.remove('is-go'));
    [agentStop, toolStop].forEach((s) => s.classList.add('wait-stop'));
    [agent, tool].forEach((env) => env.classList.add('shell', 'wait-wrap'));
    [toldAgent, toldTool].forEach((env) => env.classList.add('wait-trip'));
    user.classList.add('wait-in');
    stage.querySelectorAll('.pd-tag').forEach((t) => t.classList.add('wait-tag'));
    void stage.offsetWidth; // apply all that at once, before the transitions come back
    stage.classList.remove('is-reset');
  };
  const play = () => { timers = beats.map(([at, run]) => setTimeout(run, at)); };
  const replay = stage.querySelector('.env-replay');
  replay.hidden = false;
  replay.addEventListener('click', () => { reset(); play(); });
  if (!('IntersectionObserver' in window)) return;
  reset();
  // on a phone the stage is taller than the screen, so it starts on a sliver of it rather than a share
  const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen.disconnect(); play(); } }, { rootMargin: '0px 0px -30% 0px' });
  seen.observe(stage);
  addEventListener('beforeprint', () => { stop(); [stage, ...stage.querySelectorAll('*')].forEach((el) => el.classList.remove('is-live', ...WAITS)); });
})();
