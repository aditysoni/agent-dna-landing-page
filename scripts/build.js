// Builds the site into dist/: the static files as they are, plus the blog made from content/blog/*.md.
// The blog's head, nav and footer are taken from about.html, so a change there reaches the blog too.
// `npm run build` leaves drafts out; `npm run dev` keeps them off the blog too, and lists them at /media/blog/drafts.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';
import { parse } from 'yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const POSTS = join(ROOT, 'content/blog'), AUTHORS = join(ROOT, 'content/authors');
const SITE = 'https://agentdna.io', BLOG = '/media/blog'; // where the blog is served; old addresses redirect in vercel.json
// where agentdna.io redirects to, so what readers see in the address bar: the share buttons give out the same address,
// because apps keep a separate link preview for each one
const SHARE_SITE = 'https://www.agentdna.io';
// in the repo but not part of the website (dotfiles are skipped as well)
const PRIVATE = new Set(['dist', 'node_modules', 'api', 'content', 'scripts', 'sheets', 'package.json', 'package-lock.json', 'vercel.json']);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
const BACK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4"/></svg>';

// an image given as /assets/… has to be in the repo, or the page would show a blank
const missing = (src) => src && String(src).startsWith('/') && !existsSync(join(ROOT, decodeURI(String(src))));

/* ---------- authors ---------- */
const readAuthor = (file) => {
  const fail = (why) => { throw new Error(`content/authors/${file}: ${why}`); };
  let data;
  try { data = parse(readFileSync(join(AUTHORS, file), 'utf8')) || {}; } catch (e) { fail(e.message); }
  for (const k of ['name', 'role', 'bio']) if (!data[k]) fail(`"${k}" is missing`);
  for (const k of ['linkedin', 'x']) if (data[k] && !/^https:\/\//.test(data[k])) fail(`"${k}" must be a full address starting with https://`);
  if (missing(data.photo)) fail(`there is no photo at ${data.photo}`);
  const slug = file.replace(/\.ya?ml$/, '');
  return { ...data, slug, team: slug === 'agentdna-team' };
};

// the photo, or the author's initials
const avatar = (a) => {
  const initials = a.name.trim().split(/\s+/).map((w) => [...w][0]).filter((_, i, all) => i === 0 || i === all.length - 1).join('').toUpperCase();
  return `<span class="avatar${a.team ? ' avatar--team' : ''}" aria-hidden="true">${a.photo ? `<img src="${esc(a.photo)}" alt="" loading="lazy">` : esc(initials)}</span>`;
};
const profile = (a) => {
  const links = [['linkedin', 'LinkedIn'], ['x', 'X']].filter(([k]) => a[k])
    .map(([k, label]) => `<a href="${esc(a[k])}" target="_blank" rel="noopener" aria-label="${esc(a.name)} on ${label}"><img src="/assets/icon-${k}.svg" alt=""></a>`).join('');
  return `<aside class="author" aria-label="About the author">
            ${avatar(a)}
            <div>
              <small>Written by</small>
              <b>${esc(a.name)}</b>
              <span>${esc(a.role)}</span>
              <p>${esc(a.bio)}</p>
              ${links ? `<div class="social">${links}</div>` : ''}
            </div>
          </aside>`;
};

/* ---------- posts ---------- */
const readPost = (file, authors) => {
  const fail = (why) => { throw new Error(`content/blog/${file}: ${why}`); };
  const m = readFileSync(join(POSTS, file), 'utf8').match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/);
  if (!m) fail('it must start with its details between two --- lines');
  let data;
  try { data = parse(m[1]) || {}; } catch (e) { fail(e.message); }
  if (data.draft && !data.title) return { draft: true, untitled: true };
  for (const k of ['title', 'summary', 'date', 'author']) if (!data[k]) fail(`"${k}" is missing`);
  const date = String(data.date).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) fail(`"${data.date}" is not a date like 2026-12-16`);
  const slug = slugify(file.replace(/\.md$/, ''));
  if (!slug) fail('the file name needs letters or numbers, as it becomes the address');
  // the editor stores the author as the path of their file; the bare file name works too
  const author = authors.get(String(data.author).split('/').pop().replace(/\.ya?ml$/, ''));
  if (!author) fail(`there is no author "${data.author}" in content/authors`);
  if (missing(data.cover)) fail(`there is no cover image at ${data.cover}`);
  const body = m[2] || '';
  return {
    ...data, date, slug, draft: !!data.draft, author, url: `${BLOG}/${slug}`,
    day: new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    minutes: Math.max(1, Math.round(body.split(/\s+/).length / 220)),
    ...render(body),
  };
};

// Markdown → sections, one per h2, so pages.js can follow the one being read in the contents list
function render(body) {
  const toc = [], used = new Map();
  let diagrams = false;
  const md = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        if (depth > 2) return `<h${depth}>${html}</h${depth}>\n`;
        const text = html.replace(/<[^>]+>/g, ''), base = slugify(text) || 'section', n = used.get(base) || 0;
        used.set(base, n + 1);
        const id = n ? `${base}-${n + 1}` : base;
        toc.push({ id, text });
        return `${toc.length > 1 ? '</section>\n' : ''}<section id="${id}">\n<h2>${html}</h2>\n`;
      },
      link({ href, title, tokens }) {
        const out = /^https?:\/\//.test(href) && !/^https?:\/\/(www\.)?agentdna\.io(\/|$)/.test(href);
        return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''}${out ? ' target="_blank" rel="noopener"' : ''}>${this.parser.parseInline(tokens)}</a>`;
      },
      image: ({ href, title, text }) => `<img src="${esc(href)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ''} loading="lazy">`,
      // a ```mermaid block is a diagram: the post page loads Mermaid to draw it (until then, and without JS, its source shows)
      code({ text, lang }) {
        if ((lang || '').trim() !== 'mermaid') return false;
        diagrams = true;
        return `<figure class="post__diagram"><pre class="mermaid">${esc(text)}</pre></figure>\n`;
      },
      table(t) {
        const row = (cells, tag) => `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')}</tr>`;
        return `<div class="post__table"><table><thead>${row(t.header, 'th')}</thead><tbody>${t.rows.map((r) => row(r, 'td')).join('')}</tbody></table></div>\n`;
      },
    },
  });
  const html = md.parse(body);
  return { toc, diagrams, html: toc.length ? `${html}</section>` : html };
}

/* ---------- covers ---------- */
// No image: one of these drawings, picked and arranged from the post's address so every post keeps its own
const random = (slug) => {
  let h = 2166136261;
  for (const c of slug) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return (min, max) => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return min + Math.floor((h / 4294967296) * (max - min + 1)); };
};
const rect = (x, y, w, h, r, c) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const art = {
  // the strand: who an agent is
  strand(pick) {
    const phase = pick(0, 628) / 100, at = (x, p) => +(225 + Math.sin(x / 92 + phase + p) * 92).toFixed(1);
    const line = (p) => Array.from({ length: 109 }, (_, i) => `${i ? 'L' : 'M'}${i * 10 - 140} ${at(i * 10 - 140, p)}`).join('');
    let rungs = '', nodes = '';
    for (let x = -130; x < 940; x += 23) {
      const a = at(x, 0), b = at(x, Math.PI);
      if (Math.abs(a - b) < 20) continue;
      rungs += `M${x} ${a}V${b}`;
      nodes += `<circle class="f1" cx="${x}" cy="${a}" r="4"/><circle class="f2" cx="${x}" cy="${b}" r="4"/>`;
    }
    return `<g transform="rotate(${pick(0, 1) ? -20 : 20} 400 225)"><path class="s0" d="${rungs}"/><path class="s1" d="${line(0)}"/><path class="s2" d="${line(Math.PI)}"/>${nodes}</g>`;
  },
  // the scope: everything there is, the part that was granted, and one thing denied
  scope(pick) {
    const w = pick(4, 6), h = pick(3, 4), x0 = pick(2, 11 - w), y0 = pick(2, 6 - h), dx = x0 + w, dy = pick(y0, y0 + h - 1);
    let out = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 14; x++) {
      const on = x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
      out += rect(42 + x * 52, 23 + y * 52, 40, 40, 10, x === dx && y === dy ? 'deny' : on ? (pick(0, 3) ? 'f1' : 'f2') : 'f0');
    }
    return out;
  },
  // the custody chain: one path through many records
  chain(pick) {
    const rows = [0, 1, 2, 3, 4].map(() => 0), path = [];
    let y = pick(1, 3), out = '', links = '';
    for (let x = 0; x < 7; x++) { path.push(y); y = Math.min(4, Math.max(0, y + pick(-1, 1))); }
    const cx = (x) => 64 + x * 112, cy = (r) => 49 + r * 88;
    path.forEach((r, x) => { if (x) links += `M${cx(x - 1)} ${cy(path[x - 1])}C${cx(x) - 56} ${cy(path[x - 1])} ${cx(x) - 56} ${cy(r)} ${cx(x)} ${cy(r)}`; });
    for (let x = 0; x < 7; x++) rows.forEach((_, r) => { const on = path[x] === r; out += rect(cx(x) - 26, cy(r) - 18, 52, 36, 10, on ? (x === 6 ? 'ok' : 'f1') : 'f0'); });
    return `<path class="s1" d="${links}"/>${out}`;
  },
  // the code
  code(pick) {
    let out = '', indent = 0;
    for (let r = 0; r < 9; r++) {
      let x = 72 + indent * 44;
      out += rect(32, 38 + r * 43, 16, 12, 6, 'f0');
      for (let i = 0, n = pick(1, 4); i < n && x < 700; i++) { const w = pick(48, 150); out += rect(x, 36 + r * 43, w, 16, 8, ['f0', 'f1', 'f2', 'f0', 'ok'][pick(0, 4)]); x += w + 16; }
      indent = Math.max(0, Math.min(3, indent + pick(-1, 1)));
    }
    return out;
  },
};
const ART = [['strand', 1], ['scope', 0], ['chain', 1], ['code', 1]];
const drawing = (p) => {
  const pick = random(p.slug), [kind, navy] = ART[pick(0, ART.length - 1)];
  return `<svg class="art${navy ? ' art--navy' : ''}" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${art[kind](pick)}</svg>`;
};
const cover = (p, eager) => `<div class="post-cover">${p.cover ? `<img src="${esc(p.cover)}" alt=""${eager ? '' : ' loading="lazy"'}>` : drawing(p)}</div>`;

/* ---------- pages ---------- */
// only on posts with a diagram: Mermaid from the CDN, drawn in the site's colours
const MERMAID = `  <script type="module">
    import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
    mermaid.initialize({ startOnLoad: false, theme: 'base', fontFamily: 'inherit', themeVariables: {
      primaryColor: '#eef2fe', primaryBorderColor: '#3b6cf0', primaryTextColor: '#14246b', lineColor: '#5d6f96', textColor: '#14246b',
      secondaryColor: '#f3f5fa', tertiaryColor: '#ffffff', noteBkgColor: '#f3f5fa', noteBorderColor: '#c9d5ff', noteTextColor: '#3a4a66',
      actorBkg: '#eef2fe', actorBorder: '#3b6cf0', actorTextColor: '#14246b', signalColor: '#5d6f96', signalTextColor: '#14246b', fontSize: '15px' } });
    mermaid.run({ querySelector: '.post__diagram pre.mermaid' });
  </script>\n`;
const shell = readFileSync(join(ROOT, 'about.html'), 'utf8');
const swap = (html, find, put) => {
  if (!find.test(html)) throw new Error(`about.html changed: the blog can't find ${find} in it (see scripts/build.js)`);
  return html.replace(find, () => put);
};
// the logo, 1200×630: the picture shown when the blog or a post is shared (covers stay on the pages)
// a Vercel preview loads it from its own address, so a change to it can be checked before it is live
const { VERCEL_ENV, VERCEL_BRANCH_URL } = process.env;
const SHARE = `${VERCEL_ENV === 'preview' && VERCEL_BRANCH_URL ? `https://${VERCEL_BRANCH_URL}` : SITE}/assets/og-blog.png`;
const page = ({ path, title, description, type = 'website', main, head = '', scripts = '', draft }) => {
  const url = SITE + path, d = esc(description), t = esc(title);
  let h = shell;
  h = swap(h, /<title>[^<]*<\/title>/, `<title>${t}</title>`);
  h = swap(h, /<meta name="description"[^>]*>/, `<meta name="description" content="${d}">`);
  h = swap(h, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}">`);
  if (draft) h = swap(h, /<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex">');
  h = swap(h, /<meta property="og:type"[^>]*>/, `<meta property="og:type" content="${type}">\n  <meta property="og:url" content="${url}">`);
  h = swap(h, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${t}">`);
  h = swap(h, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${d}">`);
  h = swap(h, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${SHARE}">\n  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">\n  <meta property="og:image:type" content="image/png">\n  <meta property="og:image:alt" content="AgentDNA">\n  <meta name="twitter:image" content="${SHARE}">\n  <meta name="twitter:image:alt" content="AgentDNA">`);
  h = swap(h, /<\/head>/, `  <link rel="stylesheet" href="blog.css">\n${head}</head>`);
  h = swap(h, /<body class="[^"]*">/, '<body class="page page--blog">');
  h = h.replaceAll(' aria-current="page"', '');
  h = h.replace(/(<button class="nav__top"[^>]*) aria-current="true"/g, '$1'); // about.html is under Company, the blog under Media
  h = swap(h, /(?<=<button class="nav__top")(?=[^>]*aria-controls="navMedia")/, ' aria-current="true"');
  h = swap(h, /<main>[\s\S]*?(?=<div class="closing )/, '<main>\n%%MAIN%%\n    ');
  h = swap(h, /<\/body>/, `${scripts}</body>`);
  // the blog sits in a folder, so the page's own links have to start from the root
  h = h.replace(/(\s(?:href|src)=")(?!https?:|\/|#|mailto:|data:)/g, '$1/');
  return h.replace('%%MAIN%%', () => main);
};

const card = (p, first) => `<li class="bl-card"><a href="${p.url}">
          ${cover(p, first)}
          <div class="bl-card__body">
            ${p.draft ? '<small>Draft</small>' : ''}<h2>${esc(p.title)}</h2>
            <p>${esc(p.summary)}</p>
            <span class="bl-card__meta">${avatar(p.author)}<b>${esc(p.author.name)}</b><time datetime="${p.date}">${p.day.replace(/([A-Z][a-z]{2})[a-z]*/, '$1')}</time></span>
          </div>
        </a></li>`;

const band = `<section class="pg__section bl-band">
      <div class="pg__band">
        <div>
          <h2>See AgentDNA on your agents.</h2>
          <p>A walkthrough on your workflows, with your questions answered.</p>
        </div>
        <div class="pg__ctas">
          <a class="btn btn--primary" href="/demo.html">Get A Demo ${ARROW}</a>
          <a class="btn btn--outline" href="/health-check.html">Security Health Check</a>
        </div>
      </div>
    </section>`;

// the list; in `npm run dev` a second copy at /media/blog/drafts also shows the drafts
const listPage = (posts, drafts = false) => {
  return page({
    path: drafts ? `${BLOG}/drafts` : BLOG, title: drafts ? 'Blog, with drafts | AgentDNA' : 'Blog | AgentDNA', draft: drafts,
    description: 'Notes from AgentDNA on securing AI agents: identity, context-aware access, provenance and how to build with them.',
    scripts: '  <script src="blog.js"></script>\n',
    main: `    <section class="pg">
      <div class="pg__hero bl-hero">
        <div>
          <span class="eyebrow"><span class="eyebrow__mark"><img src="/assets/logo-helix.png" alt=""></span>AgentDNA Blog</span>
          <h1 class="pg__title">Notes on securing <span class="pg__accent">AI agents at work.</span></h1>
        </div>
        <p class="pg__lede">Identity, access and evidence for autonomous AI, written for the people who answer for it and the engineers who build it.</p>
      </div>
    </section>

    <section class="bl">
      ${posts.length ? `<ul class="bl-grid">
        ${posts.map((p, i) => card(p, i === 0)).join('\n        ')}
      </ul>` : '<p class="bl-empty">No posts yet. The first one is on its way.</p>'}
    </section>

    ${band}`,
  });
};

const postPage = (p, posts) => {
  const more = posts.filter((o) => o !== p).slice(0, 3); // the newest
  const ld = {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: p.summary, datePublished: p.date,
    author: { '@type': p.author.team ? 'Organization' : 'Person', name: p.author.name, sameAs: [p.author.linkedin, p.author.x].filter(Boolean) },
    publisher: { '@type': 'Organization', name: 'AgentDNA', logo: `${SITE}/assets/favicon-512.png` },
    image: new URL(p.cover || '/assets/og-image.png', SITE).href, mainEntityOfPage: SITE + p.url,
  };
  return page({
    path: p.url, title: `${p.title} | AgentDNA`, description: p.summary, type: 'article', draft: p.draft,
    head: `  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n`,
    scripts: `  <script src="pages.js"></script>\n  <script src="blog.js"></script>\n${p.diagrams ? MERMAID : ''}`,
    main: `    <article>
      <div class="pg">
        <header class="pg__hero post__head">
          <div>
            <a class="post__back" href="${BLOG}">${BACK} All posts</a>
            ${p.draft ? '<span class="pg__kicker">Draft</span>' : ''}<h1 class="pg__title">${esc(p.title)}</h1>
            <p class="pg__lede">${esc(p.summary)}</p>
            <div class="post__by">
              ${avatar(p.author)}
              <div><b>${esc(p.author.name)}</b><span><time datetime="${p.date}">${p.day}</time> · ${p.minutes} min read</span></div>
            </div>
          </div>
          ${cover(p, true)}
        </header>
      </div>
      <div class="lg post${p.toc.length > 1 ? '' : ' post--plain'}">
        ${p.toc.length > 1 ? `<nav class="lg__toc" aria-label="On this page"><p>On this page</p><ol>${p.toc.map((s) => `<li><a href="#${s.id}">${s.text}</a></li>`).join('')}</ol></nav>` : ''}
        <div class="lg__doc post__doc">
${p.html}
          ${profile(p.author)}
        </div>
        <aside class="rail" aria-label="Share and next steps">
          <p>Share</p>
          <div class="rail__share">
            <a href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(SHARE_SITE + p.url)}" target="_blank" rel="noopener" aria-label="Share on LinkedIn"><img src="/assets/icon-linkedin.svg" alt=""></a>
            <a href="https://x.com/intent/post?url=${encodeURIComponent(SHARE_SITE + p.url)}&amp;text=${encodeURIComponent(p.title)}" target="_blank" rel="noopener" aria-label="Share on X"><img src="/assets/icon-x.svg" alt=""></a>
            <button type="button" data-copy="${SHARE_SITE + p.url}" hidden>Copy link</button>
          </div>
          <a class="rail__card" href="/health-check.html"><b>How secure are your agents?</b><span>Get a security health score and a customised report in 5 minutes.</span><em>Security Health Check ${ARROW}</em></a>
        </aside>
      </div>
    </article>

    ${more.length ? `<section class="bl bl--more">
      <h2 class="bl__title">Keep reading</h2>
      <ul class="bl-grid bl-grid--more">
        ${more.map((o) => card(o)).join('\n        ')}
      </ul>
    </section>` : ''}

    ${band}`,
  });
};

/* ---------- write it all ---------- */
export function build({ drafts = false, out = join(ROOT, 'dist') } = {}) {
  const authors = new Map(readdirSync(AUTHORS).filter((f) => /\.ya?ml$/.test(f)).map(readAuthor).map((a) => [a.slug, a]));
  const read = readdirSync(POSTS).filter((f) => f.endsWith('.md')).map((f) => readPost(f, authors));
  const posts = read.filter((p) => !p.untitled && (drafts || !p.draft)).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const slugs = new Set();
  for (const p of posts) { if (slugs.has(p.slug)) throw new Error(`Two posts have the address ${p.url}`); slugs.add(p.slug); }

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  for (const f of readdirSync(ROOT)) if (!f.startsWith('.') && !PRIVATE.has(f)) cpSync(join(ROOT, f), join(out, f), { recursive: true });

  // the health check's questions go into its page; the rules that rate the answers stay on the server (api/health-check.js)
  const check = join(out, 'health-check.html'), slot = '<script type="application/json" id="hcQuestions"></script>', html = readFileSync(check, 'utf8');
  if (!html.includes(slot)) throw new Error(`health-check.html changed: the questions have nowhere to go (${slot} is missing)`);
  const questions = JSON.stringify(JSON.parse(readFileSync(join(ROOT, 'api/_health-check/config/questions.json'), 'utf8'))).replace(/</g, '\\u003c');
  writeFileSync(check, html.replace(slot, () => slot.replace('><', () => `>${questions}<`)));

  const write = (path, html) => { mkdirSync(join(out, path), { recursive: true }); writeFileSync(join(out, path, 'index.html'), html); };
  // drafts stay off the list and out of other posts' "more" links; with drafts on, they get their own list and pages
  const live = posts.filter((p) => !p.draft);
  if (drafts && slugs.has('drafts')) throw new Error(`A post can't have the address ${BLOG}/drafts: the dev server lists the drafts there`);
  write(BLOG, listPage(live));
  if (drafts) write(`${BLOG}/drafts`, listPage(posts, true));
  for (const p of posts) write(p.url, postPage(p, p.draft ? posts : live));

  const entry = (path, date) => `  <url>\n    <loc>${SITE}${path}</loc>\n${date ? `    <lastmod>${date}</lastmod>\n` : ''}  </url>\n`;
  const map = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');
  writeFileSync(join(out, 'sitemap.xml'), swap(map, /<\/urlset>/, `${entry(BLOG, live[0]?.date)}${live.map((p) => entry(p.url, p.date)).join('')}</urlset>`));
  console.log(`Built the site with ${live.length} blog post${live.length === 1 ? '' : 's'}${drafts ? ` and ${posts.length - live.length} draft${posts.length - live.length === 1 ? '' : 's'} (at ${BLOG}/drafts)` : ''}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
