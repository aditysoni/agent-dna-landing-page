// Security Health Check (health-check.html): the questions one at a time, then the risk profile. The overall rating shows
// straight away; the rest is blurred filler until the visitor gives a name and company email in the box, and only then
// are the findings fetched. The questions come from the page (written in by scripts/build.js); the answers are rated by
// /api/health-check. The details, answers and result go to the Google Sheet (sendToSheet, in site.js) before the full
// report shows; then /api/health-report emails it to the visitor as a PDF. Every health check starts blurred again. A
// visitor who heads for the tabs or goes back without opening the report is asked once more, and can skip it.
(() => {
  const $ = (id) => document.getElementById(id);
  const card = $('hcCard'), form = $('hcForm'), report = $('hcReport');
  if (!form || !report) return;
  const config = JSON.parse($('hcQuestions').textContent), questions = config.questions;
  const box = $('hcQuestion'), next = $('hcNext'), back = $('hcBack'), hint = $('hcHint');
  const dialog = $('hcBox'), details = $('hcDetails'), go = $('hcBoxGo'), note = $('hcNote');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let answers = {}, step = 0, busy = false, saved = '', person = null;

  // ---------- which questions apply ----------
  const active = (c) => !c || c.anyOf.some((v) => answers[c.q]?.includes(v));
  const visible = () => questions.filter((q) => active(q.showWhen));
  // an answer that no longer applies (the delegation question depends on question 2) is dropped
  const trim = () => questions.forEach((q) => { if (!active(q.showWhen) || answers[q.id]?.some((v) => !active(q.optionWhen?.[v]))) delete answers[q.id]; });

  // ---------- the questions ----------
  const draw = (turn) => {
    trim();
    const qs = visible(), q = qs[step], last = step === qs.length - 1;
    // a question that depends on an unanswered one still counts, so the total starts at ten
    const total = questions.filter((x) => active(x.showWhen) || !answers[x.showWhen.q]).length;
    $('hcSection').textContent = q.section;
    $('hcCount').textContent = `Question ${step + 1} of ${total}`;
    form.style.setProperty('--p', ((step + 1) / total).toFixed(3));
    back.hidden = step === 0;
    next.innerHTML = `${last ? 'See my risk profile' : 'Continue'} ${ARROW}`;
    next.disabled = !answers[q.id]?.length;
    const many = q.mode === 'multiple';
    box.innerHTML = `<legend tabindex="-1">${esc(q.text)}</legend>
      <p class="hc__mode">${many ? 'Select all that apply.' : 'Select one answer.'}</p>
      <div class="hc__opts">${q.options.filter((o) => active(q.optionWhen?.[o.id])).map((o) => `
        <label class="hc__opt"><input type="${many ? 'checkbox' : 'radio'}" name="${q.id}" value="${o.id}"${answers[q.id]?.includes(o.id) ? ' checked' : ''}><span>${esc(o.label)}</span></label>`).join('')}
      </div>`;
    if (!turn) return;
    box.querySelector('legend').focus({ preventScroll: true });
    // a new step starts at the top of the card (on phones the button sits below the fold)
    if (form.getBoundingClientRect().top < 104) form.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
  };

  box.addEventListener('change', (e) => {
    const q = visible()[step], v = e.target.value, had = answers[q.id] || [], alone = q.exclusive || [];
    if (q.mode === 'single') answers[q.id] = [v];
    else if (!e.target.checked) answers[q.id] = had.filter((x) => x !== v);
    else answers[q.id] = alone.includes(v) ? [v] : [...had.filter((x) => !alone.includes(x)), v]; // "Not sure" and "none" stand alone
    box.querySelectorAll('input').forEach((i) => { i.checked = answers[q.id].includes(i.value); });
    next.disabled = !answers[q.id].length;
  });
  back.addEventListener('click', () => { if (!busy) { step--; draw(true); } });

  // ---------- the details: one message under a field, as on the other forms ----------
  const MSG = {
    name: 'Enter your name.', email: 'Enter your company email, like name@company.com.',
  };
  const valid = (el) => {
    const field = el.closest('.field'), bad = !el.checkValidity() || (el.required && !el.value.trim());
    let err = field.querySelector('.field__err');
    field.classList.toggle('is-bad', bad);
    el.setAttribute('aria-invalid', bad);
    if (bad && !err) { err = document.createElement('span'); err.className = 'field__err'; err.id = el.name + 'Err'; err.textContent = MSG[el.name]; field.appendChild(err); el.setAttribute('aria-describedby', err.id); }
    else if (!bad && err) { err.remove(); el.removeAttribute('aria-describedby'); }
    return !bad;
  };
  const required = [...details.querySelectorAll('[required]')];
  required.forEach((el) => {
    el.addEventListener('blur', () => { if (el.value) valid(el); });
    el.addEventListener('input', () => { if (el.closest('.field').classList.contains('is-bad')) valid(el); });
  });

  // ---------- rate the answers, save the row ----------
  // an error in the small print by the button, until the next try
  const say = (el, text) => { el.hidden = false; el.setAttribute('role', 'alert'); el.textContent = text; };
  const rate = async (full, el) => {
    el.dataset.own ??= el.innerHTML;
    if (el.hasAttribute('role')) { el.innerHTML = el.dataset.own; el.hidden = !el.dataset.own; el.removeAttribute('role'); }
    let res, body;
    try {
      res = await fetch('/api/health-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: config.version, answers, full }), signal: AbortSignal.timeout(15000) });
      body = await res.json();
    } catch { say(el, 'We couldn’t work out your risk profile. Check your connection and try again.'); throw new Error('unreachable'); }
    if (!res.ok) { say(el, body.error || 'Something went wrong. Please try again.'); throw new Error('refused'); }
    return body;
  };
  // the full report, once its row is in the sheet; looking back through the answers doesn't add a second row
  const fullReport = async (who) => {
    const r = await rate(true, note), data = row(r, who), key = JSON.stringify(data);
    if (key !== saved) { await sendToSheet(data, note); saved = key; }
    return r;
  };
  // the sheet's columns are in sheets/Code.gs
  const row = (r, who) => ({
    ...who, form: 'health-check', overallRisk: r.overall.label, businessImpact: r.exposure.businessImpact,
    ...Object.fromEntries(r.domains.map((d) => [d.id, d.severityLabel + (d.needsVerification && d.severity !== 'review' ? ' (verify)' : '')])),
    keyGaps: r.findings.map((f) => `${f.severityLabel}: ${f.title}`).join('\n') || 'None',
    ...Object.fromEntries(questions.map((q) => [q.id, answers[q.id] ? q.options.filter((o) => answers[q.id].includes(o.id)).map((o) => o.label).join('; ') : 'Not asked'])),
    version: `${r.versions.questionnaire} / ${r.versions.rules}`,
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const qs = visible();
    if (busy || !answers[qs[step].id]?.length) return;
    if (step < qs.length - 1) { step++; draw(true); return; }
    busy = next.disabled = back.disabled = true; next.classList.add('is-busy');
    try { show(await rate(false, hint)); } catch { /* the small print says what went wrong */ }
    busy = next.disabled = back.disabled = false; next.classList.remove('is-busy');
  });

  // ---------- the box that asks for the details, worded for the button that opened it ----------
  const WORDS = {
    view: ['See your full report', 'Every gap we found, the answers behind it, and what to focus on first. We’ll email you the PDF too.', 'View full report'],
    print: ['Get your full report', 'Tell us who it’s for. We’ll email you the PDF, and you can print or save it here.', 'Print or save report'],
    ask: ['Who should we reply to?', 'We’ll open your full report and email you the PDF too.', 'Send request'],
    leave: ['Before you go', '', 'View full report', 'No thanks'], // the text is what was found, set below
    back: ['Before you go', '', 'View full report', 'Skip and go back'],
  };
  const skip = $('hcBoxSkip');
  let then = null, reason = ''; // what to do once the report is open, and why the box is
  const askDetails = (why, after) => {
    const [title, text, button, no] = WORDS[why];
    $('hcBoxTitle').textContent = title; go.innerHTML = `${button} ${ARROW}`;
    $('hcBoxText').textContent = text || `We found ${found(result.counts)} in your workflow. Tell us who the report is for to see ${result.counts.gaps + result.counts.actions === 1 ? 'it' : 'them'}.`;
    skip.hidden = !no; skip.textContent = no || '';
    then = after; reason = why;
    if (!dialog.open) dialog.showModal();
    details.elements.name.focus();
  };
  // closing the box after the back button carries on back; Esc or a press outside it stays on the page
  [skip, $('hcBoxClose')].forEach((b) => b.addEventListener('click', () => {
    if (busy) return;
    dialog.close();
    if (reason === 'back') history.back();
  }));
  dialog.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
  // a press that starts and ends outside the box closes it (not a text selection that drifts out of a field)
  let outside = false;
  dialog.addEventListener('pointerdown', (e) => { outside = e.target === dialog; });
  dialog.addEventListener('click', (e) => { if (outside && e.target === dialog && !busy) dialog.close(); });

  // ---------- leaving with the report still blurred: the box opens once per health check ----------
  // Browsers don't let a page show anything of its own while a tab closes, so the box opens when the mouse goes up out
  // of the page, toward the tabs. The back button is caught with an extra history entry, added with the result.
  let result = null, asked = false, trapped = !!history.state?.hcResult;
  const canAsk = () => result && !person && !report.hidden && !asked && !busy;
  document.documentElement.addEventListener('mouseleave', (e) => {
    if (e.clientY > 0 || dialog.open || !canAsk()) return;
    asked = true; askDetails('leave', toRest);
  });
  addEventListener('popstate', (e) => {
    if (e.state?.hcResult) { trapped = true; return; } // forward again
    if (!trapped) return;
    trapped = false;
    if (canAsk()) { asked = true; askDetails('back', toRest); } else if (!busy) history.back(); // nothing to ask: go back as usual
  });

  details.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!required.map(valid).every(Boolean)) { details.querySelector('.is-bad input').focus(); return; }
    // the sheet keeps first and last names apart, as on the other forms
    const [firstName, ...rest] = details.elements.name.value.trim().split(/\s+/);
    const who = { firstName, lastName: rest.join(' '), email: details.elements.email.value.trim() };
    busy = go.disabled = true; go.classList.add('is-busy');
    try {
      const r = await fullReport(who);
      person = who;
      dialog.close();
      unlock(r);
      email();
      then();
    } catch { /* the small print says what went wrong */ }
    busy = go.disabled = false; go.classList.remove('is-busy');
  });

  // ---------- the risk profile ----------
  const chip = (f) => `<span class="hc-chip hc-chip--${f.severity}">${esc(f.severityLabel)}</span>`;
  const finding = (f) => `
    <li class="hc-find">
      <div class="hc-find__head"><h3>${esc(f.title)}</h3>${chip(f)}</div>
      <div>
        <p>${esc(f.reason)}</p>
        <p class="hc-find__focus"><b>Focus</b>${esc(f.recommendation)}</p>
        <details><summary>Why this was identified</summary>
          <dl>${f.evidence.map((x) => `<dt>${esc(x.question)}</dt><dd>${x.selected.map(esc).join('; ')}</dd>`).join('')}</dl>
          ${f.owasp.length ? `<p>Related OWASP categories: ${f.owasp.map(esc).join(', ')}</p>` : ''}
        </details>
      </div>
    </li>`;
  const actions = (list, start = 1) => `<ol class="hc-steps" start="${start}">${list.map((p, i) => `<li><i aria-hidden="true">${String(start + i).padStart(2, '0')}</i><span>${esc(p.action)}</span></li>`).join('')}</ol>`;
  const LEVELS = ['low', 'moderate', 'high', 'critical'];

  // everything under the overall rating, once the visitor has given their details
  const rest = (r) => {
    const more = r.priorities.slice(3);
    return `
      <section class="pg__section hc-first">
        <div>
          <h2 class="pg__h2" tabindex="-1">What to focus on first</h2>
          ${actions(r.priorities.slice(0, 3))}
          ${more.length ? `<details class="hc-more"><summary>${more.length} more recommended action${more.length === 1 ? '' : 's'}</summary>${actions(more, 4)}</details>` : ''}
        </div>
        <div class="hc-panel">
          <h2>Workflow exposure</h2>
          <dl class="hc-expo">
            <dt>Potential business impact</dt><dd><b>${esc(r.exposure.businessImpact)}</b></dd>
            <dt>How agents are used</dt><dd>${esc(r.exposure.deployment)}</dd>
            <dt>Reported capabilities</dt><dd><ul>${r.exposure.capabilities.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></dd>
          </dl>
        </div>
      </section>

      <section class="pg__section">
        <h2 class="pg__h2">Key gaps identified</h2>
        ${r.findings.length ? `<ul class="hc-finds">${r.findings.map(finding).join('')}</ul>` : '<p class="hc-none">No elevated exposure rule matched the reported answers. This does not establish that the workflow is secure.</p>'}
      </section>

      ${r.unknowns.length || r.verification.length ? `<section class="pg__section">
        <h2 class="pg__h2">Controls requiring verification</h2>
        <ul class="hc-finds">
          ${r.unknowns.length ? `<li class="hc-find"><div class="hc-find__head"><h3>Unknown answers</h3></div><ul class="hc-unknown">${r.unknowns.map((u) => `<li>${esc(u.recommendation)}</li>`).join('')}</ul></li>` : ''}
          ${r.verification.map(finding).join('')}
        </ul>
      </section>` : ''}`;
  };

  // before that: the same headings over blurred filler (the same for everyone; the real findings aren't on the page yet)
  const FILLER = 'The full report explains this point, with the answers that led to it and what to do about it next.';
  const blurred = (n) => `<ul class="hc-finds hc-blur" aria-hidden="true">${`
    <li class="hc-find"><div class="hc-find__head"><h3>In the full report</h3><span class="hc-chip">Rating</span></div><div><p>${FILLER}</p><p class="hc-find__focus"><b>Focus</b>${FILLER}</p></div></li>`.repeat(n)}</ul>`;
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const found = (c) => (c.gaps ? `${count(c.gaps, 'gap')} and ` : '') + count(c.actions, 'recommended action');
  const locked = ({ counts: c }) => `
      <div class="hc-lock">
        <section class="pg__section hc-first">
          <div>
            <h2 class="pg__h2">What to focus on first</h2>
            <ol class="hc-steps hc-blur" aria-hidden="true">${['01', '02', '03'].map((n) => `<li><i>${n}</i><span>${FILLER}</span></li>`).join('')}</ol>
          </div>
          <div class="hc-panel">
            <h2>Workflow exposure</h2>
            <dl class="hc-expo hc-blur" aria-hidden="true"><dt>In the full report</dt><dd><b>Rating</b></dd><dt>In the full report</dt><dd>${FILLER}</dd></dl>
          </div>
        </section>
        ${c.gaps ? `<section class="pg__section"><h2 class="pg__h2">Key gaps identified</h2>${blurred(Math.min(c.gaps, 2))}</section>` : ''}
        ${c.checks ? `<section class="pg__section"><h2 class="pg__h2">Controls requiring verification</h2>${blurred(1)}</section>` : ''}
        <div class="hc-lock__over">
          <div class="hc-lock__card">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>
            <p class="hc-lock__title">${found(c)} found</p>
            <p>See what’s behind your rating and what to focus on first.</p>
            <button class="btn btn--primary" type="button" data-do="view">View full report ${ARROW}</button>
          </div>
        </div>
      </div>`;

  const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const forWhom = () => `${person ? `${esc(`${person.firstName} ${person.lastName}`.trim())} · ` : ''}${today()}`;
  const replyTo = () => (person ? `We’ll reply to ${esc(person.email)}.` : 'We’ll ask for your name and company email next.');

  const show = (r) => {
    result = r; person = null; asked = false; // each health check starts blurred
    if (!trapped) { history.pushState({ hcResult: true }, ''); trapped = true; }
    const s = r.overall.severity, at = LEVELS.indexOf(s);
    report.innerHTML = `
      <section class="pg">
        <div class="pg__hero pg__hero--split hc-hero">
          <div>
            <span class="eyebrow">Security risk profile</span>
            <h1 class="pg__title" tabindex="-1">${s === 'review' ? 'Your risk exposure <span class="hc-word">needs verification.</span>' : `Your overall risk exposure is <span class="hc-word hc-word--${s}">${esc(r.overall.label.toLowerCase())}.</span>`}</h1>
            <ol class="hc-scale" aria-hidden="true">${LEVELS.map((l, i) => `<li class="${i <= at ? 'is-on' : ''} ${i === at ? 'is-at' : ''} hc-scale--${s}">${l[0].toUpperCase() + l.slice(1)}</li>`).join('')}</ol>
            <p class="pg__lede">${esc(r.overall.summary)}</p>
            ${r.overall.hasUnknowns ? '<p class="pg__lede">Some answers are unknown. The classification is provisional; unverified controls may change it.</p>' : ''}
            <p class="pg__meta" id="hcFor">${forWhom()}</p>
            <div class="pg__ctas">
              <button class="btn btn--primary" type="button" data-do="print">Print or save report</button>
              <button class="btn btn--outline" type="button" data-do="review">Review answers</button>
              <button class="hc-link" type="button" data-do="again">Start again</button>
            </div>
            <p class="hc-mail" id="hcMail" role="status" hidden></p>
          </div>
          <div class="hc-panel">
            <h2>Risk by control area</h2>
            <ul class="hc-areas">${r.domains.map((d) => `<li><span><b>${esc(d.label)}</b>${d.needsVerification && d.severity !== 'review' ? '<small>Further verification needed</small>' : ''}</span>${chip(d)}</li>`).join('')}</ul>
          </div>
        </div>
      </section>

      <div id="hcRest">${locked(r)}</div>

      <section class="pg__section hc-talk">
        <div class="pg__band">
          <div><h2>${esc(r.cta.title)}</h2><p>${esc(r.cta.description)}</p></div>
          <form class="hc-ask" id="hcAsk">
            <label><span>What would you like to discuss? <small>Optional</small></span><textarea name="message" rows="2" maxlength="2000"></textarea></label>
            <button class="btn btn--primary" type="submit">Request an in-depth analysis ${ARROW}</button>
            <p class="hc-ask__note">${replyTo()}</p>
          </form>
        </div>
      </section>

      <section class="pg__section hc-fine">
        <p>${esc(r.disclaimer)}</p>
        <p>Questionnaire v${esc(r.versions.questionnaire)} · Rules v${esc(r.versions.rules)} · <a href="${esc(r.owaspReference)}" target="_blank" rel="noopener">OWASP reference</a></p>
      </section>`;
    card.hidden = true; report.hidden = false;
    Paper.set(r); // what prints (healthpaper.js)
    window.scrollTo({ top: 0, behavior: 'instant' });
    report.querySelector('h1').focus({ preventScroll: true });
    $('hcAsk').addEventListener('submit', (e) => {
      e.preventDefault();
      if (person) ask(e.target, r); else askDetails('ask', () => ask(e.target, r));
    });
  };

  // the details are in: the blur clears where it was, and the rest of the page (a note half typed, say) stays as it is
  const unlock = (r) => {
    Paper.set(r, person);
    $('hcRest').innerHTML = rest(r); $('hcRest').className = 'is-clear';
    $('hcFor').innerHTML = forWhom(); report.querySelector('.hc-ask__note').innerHTML = replyTo();
  };
  const toRest = () => {
    $('hcRest').querySelector('h2').focus({ preventScroll: true });
    if ($('hcRest').getBoundingClientRect().top < 0) $('hcRest').scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
  };

  // the PDF by email, while the visitor reads on: the line under the buttons says how it's going
  const email = async () => {
    const line = $('hcMail'), who = person;
    line.hidden = false; line.textContent = `Emailing the PDF to ${who.email}…`;
    try {
      const res = await fetch('/api/health-report', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: config.version, answers, ...who }), signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error('refused');
      line.textContent = `We’ve emailed the PDF to ${who.email}. If it isn’t there in a few minutes, check your spam folder.`;
    } catch { line.innerHTML = `We couldn’t email the PDF to ${esc(who.email)}. You can still print or save it here, or <button class="hc-link" type="button" data-do="email">try again</button>.`; }
  };

  // the follow-up goes to the contact tab, with the result, so the visitor doesn't fill in their details twice
  const ask = (f, r) => {
    const who = person, btn = f.querySelector('button'), text = f.elements.message.value.trim();
    btn.disabled = true;
    sendToSheet({
      ...who, form: 'contact',
      topic: 'In-depth analysis', message: `${text ? text + '\n\n' : ''}Health check result: ${r.overall.label}`,
    }, f.querySelector('.hc-ask__note')).then(() => {
      f.innerHTML = `<p class="hc-ask__done" tabindex="-1">Thanks, ${esc(who.firstName)}. We’ll write to ${esc(who.email)}.</p>`;
      f.firstChild.focus();
    }, () => { btn.disabled = false; });
  };

  report.addEventListener('click', (e) => {
    const what = e.target.closest('[data-do]')?.dataset.do;
    if (!what) return;
    if (what === 'view') { askDetails('view', toRest); return; }
    if (what === 'email') { email(); return; }
    if (what === 'print') { if (person) window.print(); else askDetails('print', () => window.print()); return; }
    if (what === 'again') { answers = {}; saved = ''; details.reset(); } // a new health check, maybe for someone else
    step = 0; report.hidden = true; card.hidden = false; Paper.set(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
    draw(true);
  });
  draw();
})();
