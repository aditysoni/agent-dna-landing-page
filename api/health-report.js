// POST /api/health-report: emails the visitor their Security Health Check report as a PDF (healthcheck.js calls it once
// they've given their name and email). The answers are rated again here, so only a report we wrote can be sent. It stores
// nothing. Needs RESEND_API_KEY (see .env.example).
import { createHash } from 'node:crypto';
import { evaluateAssessment, InputError } from './_health-check/evaluator.mjs';
import { reportEmail } from './_health-check/email.mjs';
import { renderPdf } from './_health-check/pdf.mjs';

const FROM = 'AgentDNA <info@agentdna.io>', TEAM = 'info@agentdna.io'; // TEAM gets the replies, and a hidden copy of each report
const MAX_BODY = 16384;
const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

// Anyone can type anyone's address, so the name only goes in if it reads like one: no links or messages to a stranger
export const cleanName = (v) => {
  const s = typeof v === 'string' ? v.normalize('NFC').trim().replace(/\s+/g, ' ') : '';
  return s.length <= 60 && /^[\p{L}\p{M}'’.\- ]+$/u.test(s) && !/\.\p{L}{2,}/u.test(s) ? s : '';
};
const cleanEmail = (v) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length > 254 || !/^[^\s@<>(),;:"\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s)) throw new InputError('Enter your company email, like name@company.com.');
  return s;
};

// Only our own pages may call this, and only so often. The counts are kept per running copy of the function, so they
// slow abuse down rather than rule it out; a rate limit in Vercel's firewall covers all copies.
const sameSite = (request) => { try { return new URL(request.headers.get('origin')).host === request.headers.get('host'); } catch { return false; } };
const seen = new Map();
const tooMany = (key, max, minutes) => {
  const now = Date.now();
  if (seen.size > 5000) seen.clear();
  const recent = (seen.get(key) || []).filter((t) => now - t < minutes * 60000);
  if (recent.length >= max) return true;
  seen.set(key, [...recent, now]);
  return false;
};

// resolves to true if this report had already been sent
const send = async (email, key) => {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(email),
  });
  if (res.ok) return false;
  const err = await res.json().catch(() => ({}));
  // the same report is already on its way (a double press, or a retry after a lost reply)
  if (res.status === 409 && /idempotent_request/.test(err.name)) return true;
  throw new Error(`Resend ${res.status} ${err.name || ''}: ${err.message || ''}`);
};

export async function POST(request) {
  try {
    if (!sameSite(request)) return reply(403, { error: 'Not allowed.' });
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) throw new InputError('Content-Type must be application/json.');
    const text = await request.text();
    if (text.length > MAX_BODY) return reply(413, { error: 'Request too large.' });
    let data;
    try { data = JSON.parse(text); } catch { throw new InputError('Invalid JSON.'); }
    const result = evaluateAssessment(data), to = cleanEmail(data.email);
    const firstName = cleanName(data.firstName), person = firstName ? { firstName, lastName: cleanName(data.lastName) } : null;
    if (!process.env.RESEND_API_KEY) { console.error('RESEND_API_KEY is not set, so no report was emailed.'); return reply(503, { error: 'Email is not set up.' }); }
    const ip = request.headers.get('x-real-ip') || 'local';
    if (tooMany(`ip ${ip}`, 10, 10) || tooMany(`to ${to.toLowerCase()}`, 4, 60)) return reply(429, { error: 'Too many reports. Please try again later.' });

    const { pdf, pages } = await renderPdf(result, person), day = new Date().toISOString();
    const filename = `AgentDNA-Security-Health-Check-${day.slice(0, 10)}.pdf`;
    // one email an hour for the same person and answers
    const key = createHash('sha256').update(JSON.stringify([to.toLowerCase(), person, data.answers, result.versions, day.slice(0, 13)])).digest('hex');
    const already = await send({
      from: FROM, to: [to], bcc: [TEAM], reply_to: TEAM, ...reportEmail(result, person, { filename, pages, bytes: pdf.length }),
      attachments: [{ filename, content: pdf.toString('base64'), content_type: 'application/pdf' }],
      tags: [{ name: 'form', value: 'health-check' }],
    }, `health-report/${key}`);
    return reply(200, { sent: true, already });
  } catch (err) {
    if (err instanceof InputError) return reply(400, { error: err.message });
    console.error(err);
    return reply(502, { error: 'The report could not be emailed.' });
  }
}
