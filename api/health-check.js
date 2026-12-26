// POST /api/health-check: works out the risk profile for one set of Security Health Check answers (healthcheck.js).
// It runs on the server so the rules aren't published with the site; it stores nothing and never sees contact details.
// Without `full: true` it sends only what the page shows before the visitor asks for the full report: the ratings, and
// how many gaps, actions and checks there are. The findings themselves stay out of that reply.
import { evaluateAssessment, InputError } from './_health-check/evaluator.mjs';

const summary = (r) => ({
  versions: r.versions, overall: r.overall, domains: r.domains.map(({ findingIds, ...d }) => d),
  counts: { gaps: r.findings.length, actions: r.priorities.length, checks: r.verification.length + r.unknowns.length },
  owaspReference: r.owaspReference, disclaimer: r.disclaimer, cta: r.cta,
});

const MAX_BODY = 16384;
const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export async function POST(request) {
  try {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) throw new InputError('Content-Type must be application/json.');
    const text = await request.text();
    if (text.length > MAX_BODY) return reply(413, { error: 'Request too large.' });
    let data;
    try { data = JSON.parse(text); } catch { throw new InputError('Invalid JSON.'); }
    const result = evaluateAssessment(data);
    return reply(200, data.full === true ? result : summary(result));
  } catch (err) {
    if (err instanceof InputError) return reply(400, { error: err.message });
    console.error(err);
    return reply(500, { error: 'Unexpected server error.' });
  }
}
