// The email the Security Health Check report goes out with (api/health-report.js): subject, HTML and plain text.
// Email apps are not browsers: tables for layout, every style inline, a plain colour behind each gradient or picture,
// and pictures by full address: the live site's, or a preview's own (as for the blog's share image in scripts/build.js).
// The colours are healthpaper.css's.
const { VERCEL_ENV, VERCEL_BRANCH_URL } = process.env;
const SITE = 'https://agentdna.io';
const ASSETS = `https://${VERCEL_ENV === 'preview' && VERCEL_BRANCH_URL ? VERCEL_BRANCH_URL : 'www.agentdna.io'}/assets`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SANS = "'Google Sans','DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const LEVELS = ['low', 'moderate', 'high', 'critical'];
const WORD = { low: '#7be0a5', moderate: '#ffcf70', high: '#ffa36b', critical: '#ff948a', review: '#9db9ff' };
const BAR = { low: '#2bb673', moderate: '#e3a21a', high: '#ef7a2d', critical: '#e5484d' };
const plural = (n, one) => (n === 1 ? one : `${one}s`);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const table = (inner, style = '', attrs = '') => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${attrs} style="border-collapse:separate;${style}">${inner}</table>`;
const text = (size, line, color, more = '') => `font-family:${SANS};font-size:${size}px;line-height:${line}px;color:${color};${more}`;

export const reportEmail = (r, person, { filename, pages, bytes }) => {
  const s = r.overall.severity, at = LEVELS.indexOf(s), hi = person ? `Hi ${person.firstName},` : 'Hello,';
  const counts = [[r.findings.length, `key ${plural(r.findings.length, 'gap')}`], [r.priorities.length, `recommended ${plural(r.priorities.length, 'action')}`],
    [r.verification.length + r.unknowns.length, `${plural(r.verification.length + r.unknowns.length, 'control')} to verify`]];
  const first = r.priorities.slice(0, 3), more = r.priorities.length - first.length;
  const rating = s === 'review' ? ['Your risk exposure', 'needs verification.'] : ['Your overall risk exposure is', `${r.overall.label.toLowerCase()}.`];
  const intro = 'Thanks for taking the AgentDNA Security Health Check. Your full report is attached: every gap we found, the answers behind it, and what to do about it.';
  const provisional = r.overall.hasUnknowns ? ' Some answers are unknown, so this rating is provisional.' : '';
  const size = `PDF, ${pages} ${plural(pages, 'page')}, ${Math.max(1, Math.round(bytes / 1024))} KB`;
  const why = 'You’re getting this one-off email because this address was entered for a Security Health Check on agentdna.io. If that wasn’t you, you can ignore it, or reply and we’ll delete the details.';
  const preheader = `${rating.join(' ')} ${counts.map((c) => c.join(' ')).join(', ')}. The full report is attached.`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Your Security Health Check report</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500&amp;display=swap">
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
  img { border: 0; display: block; }
  @media (max-width: 600px) {
    .out { padding: 0 !important; }
    .card { border-radius: 0 !important; }
    .pad { padding-left: 24px !important; padding-right: 24px !important; }
    .hero { padding: 32px 24px 28px !important; }
    .h1 { font-size: 32px !important; line-height: 38px !important; }
    .num { font-size: 26px !important; line-height: 32px !important; }
    .tile { padding: 14px 12px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#eaeff8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#eaeff8;">${esc(preheader)}${'&#847;&zwnj;&nbsp;'.repeat(60)}</div>
${table(`<tr><td class="out" align="center" style="padding:32px 16px;">
<table role="presentation" class="card" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;border-collapse:separate;background-color:#ffffff;border-radius:20px;overflow:hidden;">
  <tr><td class="pad" style="padding:22px 36px 20px;">
    <a href="${SITE}" style="text-decoration:none;${text(20, 32, '#062150', 'font-weight:500;')}"><img src="${ASSETS}/email-logo.png" width="152" height="36" alt="AgentDNA" style="width:152px;height:36px;border-radius:6px;"></a>
  </td></tr>

  <tr><td class="hero" bgcolor="#062150" style="padding:40px 36px 34px;background-color:#062150;background-image:url('${ASSETS}/email-helix.png'),linear-gradient(150deg,#0d3479,#062150 48%,#04173a);background-repeat:no-repeat;background-position:right -40px top -28px,0 0;background-size:260px auto,100% 100%;">
    <p style="margin:0;${text(11, 16, '#9db9ff', 'font-weight:500;letter-spacing:.14em;text-transform:uppercase;')}">Security risk profile</p>
    <h1 class="h1" style="margin:12px 0 0;max-width:430px;${text(38, 45, '#ffffff', 'font-weight:400;letter-spacing:-.02em;')}">${rating[0]} <span style="font-weight:500;color:${WORD[s]};">${esc(rating[1])}</span></h1>
    ${table(`<tr>${LEVELS.map((l, i) => `<td width="25%" valign="top" style="padding:0 ${i < 3 ? 6 : 0}px 0 0;">
      ${table(`<tr><td height="6" bgcolor="${i <= at ? BAR[s] : '#26427a'}" style="height:6px;font-size:0;line-height:0;border-radius:3px;background-color:${i <= at ? BAR[s] : '#26427a'};">&nbsp;</td></tr>`)}
      <p style="margin:8px 0 0;${text(12, 16, i === at ? '#ffffff' : '#9fb2da', i === at ? 'font-weight:500;' : '')}">${cap(l)}</p></td>`).join('')}</tr>`, 'margin-top:28px;')}
    <p style="margin:22px 0 0;${text(15, 23, '#dfe7f8')}">${esc(r.overall.summary)}${provisional}</p>
  </td></tr>

  <tr><td class="pad" style="padding:32px 36px 0;">
    <p style="margin:0 0 10px;${text(18, 26, '#0b1b3a', 'font-weight:500;')}">${esc(hi)}</p>
    <p style="margin:0;${text(15, 24, '#3a4a66')}">${intro}</p>
    ${table(`<tr>
      <td width="44" valign="middle" style="padding:14px 0 14px 16px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="40" height="44" align="center" valign="middle" bgcolor="#2552d8" style="width:40px;height:44px;border-radius:9px;background-color:#2552d8;${text(11, 14, '#ffffff', 'font-weight:500;letter-spacing:.04em;')}">PDF</td></tr></table></td>
      <td valign="middle" style="padding:14px 16px 14px 14px;"><p style="margin:0;word-break:break-word;${text(14, 20, '#0b1b3a', 'font-weight:500;')}">${esc(filename)}</p><p style="margin:2px 0 0;${text(12, 17, '#5d6a80')}">Attached to this email &middot; ${size}</p></td>
    </tr>`, 'margin-top:22px;border:1px solid #cddafb;border-radius:14px;')}
  </td></tr>

  <tr><td class="pad" style="padding:14px 36px 0;">
    ${table(`<tr>${counts.map(([n, label], i) => `${i ? '<td width="10" style="width:10px;font-size:0;">&nbsp;</td>' : ''}<td class="tile" width="31%" valign="top" bgcolor="#eef3ff" style="padding:16px 18px;border-radius:14px;background-color:#eef3ff;">
      <p class="num" style="margin:0;${text(30, 36, '#062150', 'letter-spacing:-.02em;')}">${n}</p><p style="margin:2px 0 0;${text(13, 18, '#3a4a66')}">${label}</p></td>`).join('')}</tr>`)}
  </td></tr>

  <tr><td class="pad" style="padding:34px 36px 0;">
    <h2 style="margin:0 0 6px;${text(22, 30, '#0b1b3a', 'font-weight:400;letter-spacing:-.01em;')}">What to focus on first</h2>
    ${table(first.map((p, i) => `<tr>
      <td width="34" valign="top" style="padding:14px 0;${i ? 'border-top:1px solid #e3e8f1;' : ''}${text(13, 22, '#2552d8', 'font-weight:500;')}">0${i + 1}</td>
      <td valign="top" style="padding:14px 0;${i ? 'border-top:1px solid #e3e8f1;' : ''}${text(15, 22, '#0b1b3a')}">${esc(p.action)}</td></tr>`).join(''))}
    ${more > 0 ? `<p style="margin:6px 0 0;${text(13, 20, '#5d6a80')}">${more} more ${plural(more, 'action')} in the attached report.</p>` : ''}
  </td></tr>

  <tr><td class="pad" style="padding:34px 36px 36px;">
    ${table(`<tr><td style="padding:26px 28px 28px;">
      <h2 style="margin:0;${text(19, 26, '#ffffff', 'font-weight:500;')}">${esc(r.cta.title)}</h2>
      <p style="margin:6px 0 20px;${text(14, 22, '#c9d6f2')}">${esc(r.cta.description)}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#ffffff" style="border-radius:10px;background-color:#ffffff;"><a href="${SITE}/contact" style="display:inline-block;padding:12px 20px;text-decoration:none;${text(15, 20, '#062150', 'font-weight:500;')}">Get in touch</a></td></tr></table>
      <p style="margin:14px 0 0;${text(13, 20, '#9fb2da')}">Or just reply to this email.</p>
    </td></tr>`, 'border-radius:16px;background-color:#062150;background-image:linear-gradient(120deg,#0d3479,#062150 60%);', 'bgcolor="#062150"')}
  </td></tr>

  <tr><td class="pad" bgcolor="#f6f8fc" style="padding:24px 36px 28px;background-color:#f6f8fc;border-top:1px solid #e3e8f1;">
    <p style="margin:0;${text(12, 18, '#5d6a80')}">${esc(r.disclaimer)}</p>
    <p style="margin:10px 0 0;${text(12, 18, '#5d6a80')}">${why}</p>
    <p style="margin:14px 0 0;${text(12, 18, '#5d6a80')}">${[[SITE, 'agentdna.io'], [`${SITE}/privacy`, 'Privacy Policy'], ['https://www.linkedin.com/company/agentdna', 'LinkedIn'], ['https://x.com/Agent_DNA', 'X']].map(([href, label]) => `<a href="${href}" style="color:#062150;font-weight:500;text-decoration:none;">${label}</a>`).join(' &nbsp;&middot;&nbsp; ')}</p>
  </td></tr>
</table>
</td></tr>`, 'background-color:#eaeff8;', 'bgcolor="#eaeff8"')}
</body>
</html>`;

  const plain = `${hi}

${intro}

${rating.join(' ')}
${r.overall.summary}${provisional}
${counts.map((c) => c.join(' ')).join(', ')}.

What to focus on first
${first.map((p, i) => `${i + 1}. ${p.action}`).join('\n')}${more > 0 ? `\n${more} more ${plural(more, 'action')} in the attached report.` : ''}

${r.cta.title}
${r.cta.description}
${SITE}/contact, or just reply to this email.

--
${r.disclaimer}

${why}

AgentDNA: ${SITE}
Privacy Policy: ${SITE}/privacy
`;
  return { subject: 'Your AgentDNA Security Health Check report', html, text: plain };
};
