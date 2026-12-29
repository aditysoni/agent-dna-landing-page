import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAssessment, versions } from './evaluator.mjs';
import { reportEmail } from './email.mjs';
import { POST, cleanName } from '../health-report.js';

const answers = { q1: ['pilot'], q2: ['transaction', 'delegate'], q3: ['platform'], q4: ['workflow'], q5: ['context'], q6: ['roles'], q7: ['workflow'], q8: ['disable'], q9: ['dedicated'], q10: ['workflow'] };
const unknown = Object.fromEntries(Object.keys(answers).map((k) => [k, ['unknown']]));
const rate = (a) => evaluateAssessment({ version: versions.questionnaire, answers: a });
const file = { filename: 'report.pdf', pages: 5, bytes: 300000 };
const good = { version: versions.questionnaire, answers, firstName: 'Asha', lastName: 'Rao', email: 'asha@example.com' };
const post = (body, headers = {}) => POST(new Request('https://www.agentdna.io/api/health-report', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://www.agentdna.io', Host: 'www.agentdna.io', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }));

test('names stay; links, markup and messages do not reach a stranger’s inbox', () => {
  for (const n of ['Asha', 'Jean-Luc', 'O’Brien', "D'Arcy", 'J.R.', 'Zoë', 'अनिल', '王伟']) assert.equal(cleanName(n), n);
  for (const n of ['evil.com', 'https://evil.com', '<b>x</b>', 'you won $500!', 'a'.repeat(61), '', null, ['x']]) assert.equal(cleanName(n), '');
  assert.equal(cleanName('  Asha \n Rao '), 'Asha Rao');
});
test('the email carries the rating, counts and first three actions, in HTML and plain text', () => {
  const r = rate(answers), m = reportEmail(r, { firstName: 'Asha', lastName: 'Rao' }, file);
  for (const body of [m.html, m.text]) {
    assert.match(body, /Hi Asha,/); assert.match(body, /high\./); assert.doesNotMatch(body, /undefined|null|NaN|\[object/);
  }
  r.priorities.slice(0, 3).forEach((p) => assert.ok(m.text.includes(p.action)));
  assert.ok(Buffer.byteLength(m.html) < 100000, 'Gmail cuts off emails over 102 KB');
});
test('an all-unknown result and a missing name still read properly', () => {
  const m = reportEmail(rate(unknown), null, { ...file, pages: 1 });
  assert.match(m.text, /^Hello,/); assert.match(m.text, /Your risk exposure needs verification\./); assert.match(m.html, /PDF, 1 page,/);
  assert.doesNotMatch(m.html, /undefined|null|NaN/);
});
test('values are escaped in the HTML', () => {
  assert.doesNotMatch(reportEmail(rate(answers), { firstName: '<img src=x>', lastName: '' }, file).html, /<img src=x>/);
});
test('refuses other sites, bad input, and sending without a key', async () => {
  delete process.env.RESEND_API_KEY;
  assert.equal((await post(good, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('{')).status, 400);
  assert.equal((await post({ ...good, answers: {} })).status, 400);
  assert.equal((await post('x'.repeat(16385))).status, 413);
  for (const email of ['nope', 'a@b', 'a@x.com,b@x.com', 'A <a@x.com>', 'a@x.com\nbcc:b@x.com', ['a@x.com'], undefined]) assert.equal((await post({ ...good, email })).status, 400, String(email));
  const err = console.error; console.error = () => {};
  try { assert.equal((await post(good)).status, 503); } finally { console.error = err; }
});
