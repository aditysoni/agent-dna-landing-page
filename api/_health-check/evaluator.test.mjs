import test from 'node:test';
import assert from 'node:assert/strict';
import {getQuestionnaire,evaluateAssessment,versions,InputError} from './evaluator.mjs';
import {POST} from '../health-check.js';
const sample={q1:['pilot'],q2:['transaction','delegate'],q3:['platform'],q4:['workflow'],q5:['context'],q6:['roles'],q7:['workflow'],q8:['disable'],q9:['dedicated'],q10:['workflow']};
const strong={q1:['approval'],q2:['transaction','delegate'],q3:['individual'],q4:['agent'],q5:['record'],q6:['task'],q7:['purpose'],q8:['task'],q9:['verifiable'],q10:['chain']};
const evaluate=answers=>evaluateAssessment({version:versions.questionnaire,answers});
test('exactly ten questions, five risk areas and separate versioning',()=>{
 assert.equal(getQuestionnaire().questions.length,10);assert.equal(evaluate(sample).domains.length,5);
 assert.deepEqual(evaluate(sample).versions,versions);
});
test('sample reports high qualitative risk and explainable authority gap',()=>{
 const r=evaluate(sample);assert.equal(r.overall.severity,'high');assert.equal(r.exposure.businessImpact,'High');
 const d=r.findings.find(x=>x.id==='delegation.context');assert.equal(d.severity,'high');
 assert.deepEqual(d.evidence.map(x=>x.questionId),['q2','q5']);assert.ok(r.priorities.length);
 assert.equal(r.verification.find(x=>x.id==='identity.platform').severity,'review');
});
test('determinism regardless of key or multi-select ordering',()=>{
 const reversed=Object.fromEntries(Object.entries(sample).reverse().map(([k,v])=>[k,[...v].reverse()]));
 assert.deepEqual(evaluate(sample),evaluate(reversed));
 assert.deepEqual(evaluate(sample),evaluate(sample));
});
test('no numeric scores or maturity bands in result schema',()=>{
 const r=evaluate(sample);function visit(v){if(!v||typeof v!=='object')return;for(const [k,x] of Object.entries(v)){assert.ok(!['score','overallScore','maturity','percentage'].includes(k));if(typeof x==='number')assert.fail('Unexpected numeric risk value: '+k);visit(x);}}visit(r);
});
test('no elevated rule on reported strongest controls; still unverified',()=>{
 const r=evaluate(strong);assert.equal(r.overall.severity,'low');assert.equal(r.findings.length,0);assert.ok(r.verification.length);assert.equal(r.overall.provisional,true);
});
test('unknown is verification, not a failed control',()=>{
 const a=Object.fromEntries(Object.keys(sample).map(k=>[k,['unknown']]));
 const r=evaluate(a);assert.equal(r.overall.severity,'review');assert.equal(r.findings.length,0);assert.equal(r.unknowns.length,10);assert.equal(r.exposure.businessImpact,'Unknown');
});
test('known severe threat is not masked by unknown answers or good audit',()=>{
 const r=evaluate({...strong,q1:['independent'],q3:['unknown'],q6:['none'],q7:['none']});assert.equal(r.overall.severity,'critical');assert.ok(r.overall.hasUnknowns);assert.ok(r.findings.some(f=>f.id==='runtime.high_impact'));
});
test('single-agent conditional skip and rejects stale q5',()=>{
 const a={...strong,q2:['transaction']};delete a.q5;const r=evaluate(a);
 assert.deepEqual(r.skippedQuestions,['q5']);assert.equal(r.domains.find(d=>d.id==='delegation').severity,'not_applicable');
 assert.throws(()=>evaluate({...a,q5:['record']}),InputError);
});
test('unknown scope can explicitly report no delegation',()=>{
 const r=evaluate({...strong,q2:['unknown'],q5:['no_delegation']});assert.equal(r.domains.find(d=>d.id==='delegation').severity,'not_applicable');
 assert.throws(()=>evaluate({...strong,q5:['no_delegation']}),InputError);
});
test('mixed task and role-based mechanisms flagged for verification',()=>{
 const r=evaluate({...strong,q6:['roles','task']});assert.ok(r.verification.some(f=>f.id==='access.mixed'));assert.ok(!r.findings.some(f=>f.id==='access.scope'));
});
test('malformed, extra, missing, exclusive, duplicate, invalid and stale-version submissions rejected',()=>{
 for(const a of [null,[],{}, {...sample,q3:['invalid']},{...sample,q3:['platform','unknown']},{...sample,q3:['platform','platform']},{...sample,q1:['pilot','independent']},{...sample,q11:['unknown']},{...sample,q3:'platform'}])assert.throws(()=>evaluate(a),InputError);
 assert.throws(()=>evaluateAssessment({version:'old',answers:sample}),InputError);
});
test('the function: evaluation, invalid submissions and wrong content type',async()=>{
 const send=(body,type='application/json')=>POST(new Request('http://localhost/api/health-check',{method:'POST',headers:{'Content-Type':type},body}));
 const ok=await send(JSON.stringify({version:versions.questionnaire,answers:sample}));assert.equal(ok.status,200);assert.equal((await ok.json()).overall.severity,'high');
 for(const body of ['{}','null','not json'])assert.equal((await send(body)).status,400);
 assert.equal((await send('{}','text/plain')).status,400);
 assert.equal((await send(' '.repeat(16385))).status,413);
});
test('the function: the findings are sent only when the full report is asked for',async()=>{
 const send=async extra=>(await POST(new Request('http://localhost/api/health-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:versions.questionnaire,answers:sample,...extra})}))).json();
 const all=evaluate(sample);assert.deepEqual(await send({full:true}),JSON.parse(JSON.stringify(all)));
 for(const extra of [{},{full:'true'}]){
  const r=await send(extra),text=JSON.stringify(r);
  assert.deepEqual(r.counts,{gaps:all.findings.length,actions:all.priorities.length,checks:all.verification.length+all.unknowns.length});
  assert.deepEqual(r.overall,all.overall);assert.equal(r.domains.length,5);
  for(const f of [...all.findings,...all.verification])for(const hidden of [f.id,f.title,f.reason,f.recommendation])assert.ok(!text.includes(hidden),hidden);
 }
});
