// Google Apps Script behind the site's forms (demo.js, vuln.js, healthcheck.js), in the "AgentDNA" sheet. One script per
// sheet, so it also keeps the older email sign-up handler (Registrations tab). Setup steps are in README.md next to this file.
//
// - The site sends JSON with a `form` field → a row in the tab named after the form: demo, contact, health-check or
//   vulnerability.
// - Anything else (form-encoded email/ts/source) → a row in Registrations, as before.

const COLUMNS = {
  demo: ['firstName', 'lastName', 'email', 'company', 'companySize', 'role', 'message'],
  contact: ['firstName', 'lastName', 'email', 'company', 'topic', 'message'],
  // the details, then the result, each control area's rating, the gaps found, and the ten answers. The form asks only for
  // a name and email; company, companySize, agentCount and message stay, blank, so the columns after them don't move
  'health-check': ['firstName', 'lastName', 'email', 'company', 'companySize', 'agentCount', 'message',
    'overallRisk', 'businessImpact', 'identity', 'delegation', 'access', 'runtime', 'provenance', 'keyGaps',
    'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10', 'version'],
  vulnerability: ['ref', 'product', 'kind', 'severity', 'url', 'title', 'description', 'steps', 'impact', 'name', 'email', 'agree'],
};

// Column titles, where the field name alone wouldn't say enough
const TITLES = {
  q1: 'Q1 How agents are used', q2: 'Q2 What agents can do', q3: 'Q3 Credentials used', q4: 'Q4 How agents are identified',
  q5: 'Q5 How authority is delegated', q6: 'Q6 What decides access', q7: 'Q7 What controls actions',
  q8: 'Q8 How access is withdrawn', q9: 'Q9 How actions are recorded', q10: 'Q10 How incidents are traced',
  version: 'Questionnaire / rules version',
};

function doPost(e) {
  // Run in the editor, doPost gets no request; use testForm below instead
  if (!e || !e.postData) throw new Error('doPost only runs from a web request. To test, run testForm.');
  let data = null;
  try { data = JSON.parse(e.postData.contents); } catch (err) { /* not JSON: a registration */ }
  if (data && COLUMNS[data.form]) saveForm(data);
  else saveRegistration(e);
  return ContentService
    .createTextOutput(JSON.stringify({ success: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

function saveForm(data) {
  const cols = COLUMNS[data.form];
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName(data.form) || book.insertSheet(data.form);
    const titles = ['submittedAt', ...cols.map((c) => TITLES[c] || c)];
    if (sheet.getLastRow() === 0) sheet.appendRow(titles);
    // columns added to a form later (always at the end of its list) get their titles in a tab that already has rows
    const have = sheet.getLastColumn();
    if (have < titles.length) sheet.getRange(1, have + 1, 1, titles.length - have).setValues([titles.slice(have)]);
    sheet.appendRow([new Date(), ...cols.map((c) => clean(data[c]))]);
  } finally {
    lock.releaseLock();
  }
}

// the original sign-up handler, unchanged
function saveRegistration(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Registrations')
    || SpreadsheetApp.getActiveSpreadsheet().insertSheet('Registrations');

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Timestamp', 'Email', 'Source']);
  }

  var email = (e.parameter.email || '').trim();
  var ts = e.parameter.ts || new Date().toISOString();
  var source = e.parameter.source || '';

  if (email) {
    sheet.appendRow([ts, email, source]);
  }
}

// Run this from the editor (pick testForm in the function list, then Run): adds a test row to the contact tab
function testForm() {
  doPost({ postData: { contents: JSON.stringify({
    form: 'contact', firstName: 'Test', lastName: 'Row', email: 'test@agentdna.io', topic: 'Test', message: 'Delete me',
  }) }, parameter: {} });
}

// a leading = + - @ would make Sheets run the value as a formula
function clean(v) {
  v = String(v || '').slice(0, 5000);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}
