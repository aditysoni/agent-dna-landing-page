// The Security Health Check report on paper (the PDF made by api/health-report.js, or the browser's own print). Not the web page squeezed
// onto a sheet: real A4 pages with the logo, a footer and page numbers. Every card is measured first and the cards are
// shared out evenly, so none is cut in two and no heading is left without its content. Styles are in healthpaper.css;
// healthcheck.js says what's in it: Paper.set(result, person), or Paper.set(null) for no report.
const Paper = (() => {
  const root = document.documentElement;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LEVELS = ['low', 'moderate', 'high', 'critical'], GAP = 14; // GAP: between blocks, as in healthpaper.css
  let r = null, who = null, paper = null, dark = false;

  const chip = (x) => `<span class="hp-chip hp-chip--${x.severity}">${esc(x.severityLabel)}</span>`;
  const label = (s) => ({ review: 'Needs verification' }[s] || s[0].toUpperCase() + s.slice(1));
  const num = (i) => String(i + 1).padStart(2, '0');
  const plural = (n, one, many = one + 's') => (n === 1 ? one : many);

  // ---------- the pages ----------
  const name = () => (who ? `${who.firstName} ${who.lastName}`.trim() : '');
  const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const page = (body, at, of) => `
    <section class="hp-page">
      <header class="hp-head"><span class="hp-logo"><img src="assets/logo-emblem.png" alt=""><img src="assets/logo-wordmark.png" alt="AgentDNA"></span><span>Security Health Check</span></header>
      <div class="hp-body">${body}</div>
      <footer class="hp-foot"><span>${name() ? `Prepared for ${esc(name())}` : 'Security risk profile'}</span><a href="https://agentdna.io">agentdna.io</a><span>Page ${at} of ${of}</span></footer>
    </section>`;

  const cover = () => {
    const s = r.overall.severity, at = LEVELS.indexOf(s), full = !!r.findings;
    const n = full ? { gaps: r.findings.length, actions: r.priorities.length, checks: r.verification.length + r.unknowns.length } : r.counts;
    return `
      <div class="hp-hero">
        <img src="assets/logo-helix.png" alt="">
        <p class="hp-kicker">Security risk profile</p>
        <h1>${s === 'review' ? 'Your risk exposure <b>needs verification.</b>' : `Your overall risk exposure is <b class="hp-word--${s}">${esc(r.overall.label.toLowerCase())}.</b>`}</h1>
        <ol class="hp-scale">${LEVELS.map((l, i) => `<li class="${i <= at ? `hp-on--${s}` : ''} ${i === at ? 'is-at' : ''}">${label(l)}</li>`).join('')}</ol>
        <p class="hp-hero__text">${esc(r.overall.summary)}${r.overall.hasUnknowns ? ' Some answers are unknown, so this rating is provisional; unverified controls may change it.' : ''}</p>
        <dl class="hp-meta">${name() ? `<div><dt>Prepared for</dt><dd>${esc(name())}</dd></div>` : ''}<div><dt>Date</dt><dd>${today()}</dd></div><div><dt>Based on</dt><dd>Your answers to the health check</dd></div></dl>
      </div>
      <ul class="hp-counts">
        <li><b>${n.gaps}</b>${plural(n.gaps, 'key gap')} identified</li>
        <li><b>${n.actions}</b>recommended ${plural(n.actions, 'action')}</li>
        <li><b>${n.checks}</b>${plural(n.checks, 'control')} to verify</li>
      </ul>
      <div class="hp-cols">
        <div class="hp-card"><h2>Risk by control area</h2>
          <ul class="hp-areas">${r.domains.map((d) => `<li><span>${esc(d.label)}${d.needsVerification && d.severity !== 'review' ? '<small>Further verification needed</small>' : ''}</span>${chip(d)}</li>`).join('')}</ul></div>
        ${full ? `<div class="hp-card"><h2>Workflow exposure</h2>
          <dl class="hp-expo"><dt>Potential business impact</dt><dd><b>${esc(r.exposure.businessImpact)}</b></dd>
            <dt>How agents are used</dt><dd>${esc(r.exposure.deployment)}</dd>
            <dt>Reported capabilities</dt>${r.exposure.capabilities.map((c) => `<dd>${esc(c)}</dd>`).join('')}</dl></div>`
    : `<div class="hp-card hp-more"><h2>See the full report</h2><p>It lists each point we found, the answers behind it and what to focus on first. Choose “Get report on email” on the health check page.</p><a href="https://agentdna.io/health-check">agentdna.io/health-check</a></div>`}
      </div>`;
  };

  const action = (p, i) => `
    <div class="hp-card hp-action ${i < 3 ? 'hp-action--first' : ''}"><i>${num(i)}</i><div><h3>${esc(p.action)}</h3><p>${esc(p.reason.replace(/^Unanswered control or scope: /, 'Not sure: '))}</p></div>${chip({ severity: p.severity, severityLabel: label(p.severity) })}</div>`;
  const finding = (f) => `
    <div class="hp-card hp-find">
      <div class="hp-find__head"><h3>${esc(f.title)}</h3>${chip(f)}</div>
      <p>${esc(f.reason)}</p>
      <p class="hp-focus"><b>Focus</b>${esc(f.recommendation)}</p>
      <dl>${f.evidence.map((x) => `<div><dt>${esc(x.question)}</dt><dd>${x.selected.map(esc).join('; ')}</dd></div>`).join('')}</dl>
      ${f.owasp.length ? `<p class="hp-owasp">Related OWASP categories: ${f.owasp.map(esc).join(', ')}</p>` : ''}
    </div>`;
  const heading = (title, text) => `<div class="hp-title"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>`;
  const sections = () => [
    { head: heading('What to focus on first', 'Recommended next steps, most urgent first.'), blocks: r.priorities.map(action) },
    { head: heading('Key gaps identified', r.findings.length && 'Each gap, what to focus on, and the answers that led to it.'),
      blocks: r.findings.length ? r.findings.map(finding) : ['<div class="hp-card"><p>No elevated exposure rule matched the reported answers. This does not establish that the workflow is secure.</p></div>'] },
    { head: heading('Controls requiring verification', 'Not failed controls: points your answers alone can’t confirm.'),
      blocks: [...(r.unknowns.length ? [`<div class="hp-card hp-find"><div class="hp-find__head"><h3>Unknown answers</h3>${chip({ severity: 'review', severityLabel: 'To confirm' })}</div><ul class="hp-list">${r.unknowns.map((u) => `<li>${esc(u.recommendation)}</li>`).join('')}</ul></div>`] : []), ...r.verification.map(finding)] },
  ].filter((s) => s.blocks.length);
  const end = () => `
    <div class="hp-end">
      <div class="hp-cta"><div><h2>${esc(r.cta.title)}</h2><p>${esc(r.cta.description)}</p></div><a href="https://agentdna.io/contact">agentdna.io/contact</a></div>
      <p class="hp-fine">${esc(r.disclaimer)} Questionnaire v${esc(r.versions.questionnaire)}, rules v${esc(r.versions.rules)}. <a href="${esc(r.owaspReference)}">OWASP reference</a></p>
    </div>`;

  // ---------- which block goes on which page ----------
  // the fewest pages that hold the blocks, filled as evenly as possible, and better broken where a section starts
  const split = (blocks, room) => {
    const best = Array(blocks.length + 1).fill(null); best[blocks.length] = { cost: 0, cuts: [] };
    for (let i = blocks.length - 1; i >= 0; i--) {
      let left = room;
      for (let j = i; j < blocks.length; j++) {
        left -= blocks[j].height;
        if (left < 0 && j > i) break;
        const cost = 1e9 + left ** 2 - (blocks[i].starts ? 4e4 : 0) + best[j + 1].cost;
        if (!best[i] || cost < best[i].cost) best[i] = { cost, cuts: [j + 1, ...best[j + 1].cuts] };
      }
    }
    return best[0].cuts;
  };

  const build = () => {
    paper?.remove();
    paper = document.createElement('div');
    paper.className = 'hp'; paper.setAttribute('aria-hidden', 'true');
    document.body.appendChild(paper);
    const pages = [cover()];
    if (r.findings) {
      // a heading goes with the first card under it, and the closing band with the last card
      const blocks = sections().flatMap((s) => s.blocks.map((html, i) => ({ html: (i ? '' : s.head) + html, starts: !i })));
      blocks[blocks.length - 1].html += end();
      paper.innerHTML = page('', 1, 1);
      const body = paper.querySelector('.hp-body');
      blocks.forEach((b) => { body.innerHTML = b.html; b.height = [...body.children].reduce((sum, el) => sum + el.getBoundingClientRect().height + GAP, 0); });
      let from = 0;
      split(blocks, body.clientHeight + GAP).forEach((to) => { pages.push(blocks.slice(from, to).map((b) => b.html).join('')); from = to; });
    }
    paper.innerHTML = pages.map((p, i) => page(p, i + 1, pages.length)).join('');
  };

  addEventListener('beforeprint', () => {
    if (!r) return;
    dark = root.classList.contains('forced-dark'); root.classList.remove('forced-dark');
    root.classList.add('has-paper');
    build();
  });
  // the pages stay (out of sight) until the next print: some phones are still drawing the preview by now
  addEventListener('afterprint', () => { if (dark) root.classList.add('forced-dark'); dark = false; });

  return {
    set(result, person = null) {
      r = result; who = person;
      if (!r) { paper?.remove(); paper = null; root.classList.remove('has-paper'); }
    },
  };
})();
