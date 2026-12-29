// The Security Health Check report as a PDF: the same A4 pages the site prints (healthpaper.js and healthpaper.css),
// printed by a headless Chrome. On Vercel that's @sparticuz/chromium; in `npm run dev` it's the Chrome on this computer.
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const read = (path, as) => readFileSync(new URL(`../../${path}`, import.meta.url), as);
const PAGE = 'http://report.invalid/'; // never leaves the browser: answered from FILES below
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const FILES = new Map([
  ['', ['text/html; charset=utf-8', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>AgentDNA Security Health Check report</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500&family=Space+Grotesk:wght@400;500&display=swap">
<style>:root { --sans: "Google Sans", "Open Sans", system-ui, sans-serif; --mono: "Space Grotesk", ui-monospace, sans-serif; } a { color: inherit; text-decoration: none; }
${read('healthpaper.css', 'utf8')}</style></head><body><script>${read('healthpaper.js', 'utf8')}</script></body></html>`]],
  ...['emblem', 'wordmark', 'helix'].map((n) => [`assets/logo-${n}.png`, ['image/png', read(`assets/logo-${n}.png`)]]),
]);

// Unpacked once per running copy of the function: two requests unpacking at the same time would start a half-written file
let unpacked;
const launch = async () => {
  if (!process.env.VERCEL) return puppeteer.launch({ headless: 'shell', ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }) });
  const { default: chromium } = await import('@sparticuz/chromium');
  chromium.setGraphicsMode = false;
  unpacked ??= chromium.executablePath().catch((err) => { unpacked = null; throw err; });
  return puppeteer.launch({ headless: 'shell', args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }), executablePath: await unpacked });
};

// `person` is { firstName, lastName }, as in healthcheck.js, or null for a report without a name
export const renderPdf = async (result, person) => {
  const browser = await launch();
  try {
    const tab = await browser.newPage();
    tab.setDefaultTimeout(20000);
    await tab.setRequestInterception(true);
    tab.on('request', (req) => {
      const url = req.url(), file = url.startsWith(PAGE) && FILES.get(url.slice(PAGE.length));
      if (file) req.respond({ contentType: file[0], body: file[1] });
      else if (FONTS.test(url)) req.continue();
      else req.abort();
    });
    await tab.goto(PAGE, { waitUntil: 'load' });
    const pages = await tab.evaluate(async (r, who) => {
      /* global Paper */
      Paper.set(r, who);
      const lay = () => dispatchEvent(new Event('beforeprint')); // healthpaper.js lays the pages out on this
      lay();
      // the cards are measured, so they're laid out again once the fonts they use are in (without them after 5s)
      await Promise.race([document.fonts.ready, new Promise((ok) => setTimeout(ok, 5000))]);
      lay();
      await Promise.all([...document.images].map((i) => i.decode()));
      addEventListener('beforeprint', (e) => e.stopImmediatePropagation(), true); // printing would lay them out once more
      return document.querySelectorAll('.hp-page').length;
    }, result, person);
    const pdf = await tab.pdf({ preferCSSPageSize: true, printBackground: true });
    return { pdf: Buffer.from(pdf), pages };
  } finally { await browser.close(); }
};
