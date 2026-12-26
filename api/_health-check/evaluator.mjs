import { readFileSync } from 'node:fs';
const readConfig = name => JSON.parse(readFileSync(new URL('./config/' + name, import.meta.url), 'utf8'));
const questionnaire = readConfig('questions.json');
const rulebook = readConfig('rules.json');
export const versions = Object.freeze({ questionnaire: questionnaire.version, rules: rulebook.version });
const order = ['critical', 'high', 'moderate', 'low', 'review']; // Ordering only; never a score.
const questions = questionnaire.questions;
const questionMap = new Map(questions.map(q => [q.id,q]));
export class InputError extends Error { constructor(message) { super(message); this.name='InputError'; } }
const match = (condition, answers) => {
  if ('all' in condition) return condition.all.every(c => match(c, answers));
  if ('any' in condition) return condition.any.some(c => match(c, answers));
  const values = answers[condition.q] || [];
  if ('anyOf' in condition) return condition.anyOf.some(v => values.includes(v));
  if ('onlyOf' in condition) return values.length > 0 && values.every(v => condition.onlyOf.includes(v));
  throw new Error('Invalid rule condition');
};
function assertCondition(c) {
  if (c.all || c.any) {
    const children = c.all || c.any;
    if (!Array.isArray(children) || !children.length) throw new Error('Empty composite condition');
    children.forEach(assertCondition); return;
  }
  const q = questionMap.get(c.q), options = c.anyOf || c.onlyOf;
  if (!q || !Array.isArray(options) || !options.length || !options.every(v => q.options.some(o=>o.id===v))) {
    throw new Error('Rule references an unknown answer: '+JSON.stringify(c));
  }
}
const ids=new Set();
for (const rule of rulebook.rules) {
  if(ids.has(rule.id) || !rulebook.domains.some(d=>d.id===rule.domain) || !order.includes(rule.severity)) throw new Error('Invalid rule '+rule.id);
  ids.add(rule.id); assertCondition(rule.when);
  for(const e of rule.escalations) { assertCondition(e.when); if(!order.includes(e.severity)) throw new Error('Invalid escalation'); }
}
export function getQuestionnaire(){ return structuredClone(questionnaire); }
function validate(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || payload.version !== versions.questionnaire) throw new InputError('Unsupported or missing questionnaire version. Reload the assessment.');
  const raw=payload.answers;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new InputError('answers must be an object.');
  for(const key of Object.keys(raw)) if(!questionMap.has(key)) throw new InputError('Unknown question '+key);
  const answers=Object.create(null);
  const skipped=[];
  for(const q of questions){
    const visible=!q.showWhen || match(q.showWhen,answers);
    if(!visible){
      if(Object.hasOwn(raw,q.id)) throw new InputError(q.id+' is not applicable; omit it.');
      skipped.push(q.id);continue;
    }
    const value=raw[q.id];
    if(!Array.isArray(value) || !value.length || !value.every(v=>typeof v==='string')) throw new InputError('Select an answer for '+q.id+'.');
    if(q.mode==='single' && value.length!==1) throw new InputError(q.id+' requires exactly one answer.');
    if(value.length!==new Set(value).size) throw new InputError('Duplicate options for '+q.id+'.');
    for (const v of value) {
      if (!q.options.some(o=>o.id===v) || (q.optionWhen?.[v] && !match(q.optionWhen[v],answers))) throw new InputError('Invalid answer for '+q.id+'.');
    }
    if(value.length>1 && (q.exclusive || []).some(v=>value.includes(v))) throw new InputError('Select the exclusive option alone for '+q.id+'.');
    answers[q.id]=q.options.map(o=>o.id).filter(id=>value.includes(id));
  }
  return {answers,skipped};
}
function evidenceQuestions(condition,answers){
  if(condition.all) return condition.all.flatMap(c=>evidenceQuestions(c,answers));
  if(condition.any) return condition.any.filter(c=>match(c,answers)).flatMap(c=>evidenceQuestions(c,answers));
  return [condition.q];
}
function evidence(ids,answers) {
  return [...new Set(ids)].sort((a,b)=>questions.indexOf(questionMap.get(a))-questions.indexOf(questionMap.get(b))).map(id=>{
    const q=questionMap.get(id);return {questionId:id,question:q.text,selected:q.options.filter(o=>answers[id]?.includes(o.id)).map(o=>o.label)};
  });
}
function compareFindings(a,b){return order.indexOf(a.severity)-order.indexOf(b.severity)||a.id.localeCompare(b.id,'en');}
const label = x => ({critical:'Critical',high:'High',moderate:'Moderate',low:'Low',review:'Needs verification',not_applicable:'Not applicable'}[x]);
function worst(findings){return findings.filter(f=>f.kind==='risk').sort(compareFindings)[0]?.severity;}
export function evaluateAssessment(payload){
  const {answers,skipped}=validate(payload);
  const unknown=questions.filter(q=>answers[q.id]?.includes('unknown')).map(q=>q.id);
  const risks=[], verification=[];
  for(const r of rulebook.rules){
    if(!match(r.when,answers)) continue;
    let severity=r.severity;
    let sources=evidenceQuestions(r.when,answers);
    for(const e of r.escalations) if(match(e.when,answers) && order.indexOf(e.severity)<order.indexOf(severity)){ severity=e.severity;sources=[...evidenceQuestions(r.when,answers),...evidenceQuestions(e.when,answers)]; }
    const finding={id:r.id,domain:r.domain,kind:r.kind,title:r.title,severity,severityLabel:label(severity),reason:r.reason,recommendation:r.recommendation,owasp:r.owasp,evidence:evidence(sources,answers)};
    (r.kind==='risk'?risks:verification).push(finding);
  }
  risks.sort(compareFindings);verification.sort(compareFindings);
  // Suppress redundant critical summary when the composite already captures it? Keep each threat independently; no numerical dilution.
  const uncertainties=unknown.map(id=>({questionId:id,question:questionMap.get(id).text,recommendation:rulebook.unknownRecommendations[id]}));
  const domains=rulebook.domains.map(d=>{
    const notApplicable=d.id==='delegation'&&(skipped.includes('q5')||answers.q5?.includes('no_delegation'));
    const findings=risks.filter(r=>r.domain===d.id);
    const needsVerification=unknown.some(id=>d.questions.includes(id))||verification.some(r=>r.domain===d.id);
    const severity=notApplicable?'not_applicable':worst(findings)||(unknown.some(id=>d.questions.includes(id))?'review':'low');
    return {id:d.id,label:d.label,severity,severityLabel:label(severity),needsVerification:!notApplicable&&needsVerification,findingIds:findings.map(f=>f.id)};
  });
  // Scope unknown is never a failed control; if no risk rule matches, do not present low as a reliable assessment when answers are unknown.
  const overall=worst(risks)||(unknown.length?'review':'low');
  const caps=answers.q2||[];
  const businessImpact=caps.includes('transaction')||caps.includes('modify')?'High':caps.includes('internal')||caps.includes('delegate')?'Moderate':caps.includes('unknown')?'Unknown':'Limited';
  const priorities=[];
  for(const f of [...risks,...verification]){
    if(!priorities.some(p=>p.action===f.recommendation)) priorities.push({action:f.recommendation,reason:f.title,severity:f.severity,source:f.id});
  }
  for(const u of uncertainties) if(!priorities.some(p=>p.action===u.recommendation)) priorities.push({action:u.recommendation,reason:'Unanswered control or scope: '+u.question,severity:'review',source:u.questionId});
  if(!priorities.length) priorities.push({action:'Validate the reported controls against actual workflow configuration and test their enforcement.',reason:'Self-reported assessment only',severity:'review',source:'validation'});
  const summaries={critical:'One or more reported combinations indicate potentially critical exposure. Prioritize validating and containing high-impact actions.',high:'One or more reported controls may leave high-impact workflows exposed. Validate the key gaps before expanding agent autonomy.',moderate:'Reported mechanisms leave potential control gaps. Verify how these controls operate across the workflow.',low:'No elevated exposure rule matched the supplied answers. Validate the reported controls before relying on this result.',review:'The information supplied is insufficient for a reliable overall risk classification. Confirm the unknown capabilities and controls.'};
  return {versions:{...versions},overall:{severity:overall,label:label(overall),summary:summaries[overall],provisional:true,hasUnknowns:unknown.length>0},exposure:{deployment:evidence(['q1'],answers)[0].selected[0],capabilities:evidence(['q2'],answers)[0].selected,businessImpact,delegation:skipped.includes('q5')||answers.q5?.includes('no_delegation')?'Not reported':caps.includes('delegate')?'Reported':'Unknown'},domains,findings:risks,verification,unknowns:uncertainties,priorities,skippedQuestions:skipped,owaspReference:rulebook.owaspReference,disclaimer:'Preliminary self-reported assessment. Findings are possible exposures, not verified vulnerabilities. Risk labels are qualitative AgentDNA rules, not an OWASP score, audit or certification. Controls not asked about are outside scope.',cta:{title:'Talk to our security team',description:'Get an in-depth analysis of your agentic architecture and identify the controls needed to reduce your risk.'}};
}
