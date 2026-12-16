/**
 * resume.js — a complete CV tailored to one job ad, checked line by line against the original CV
 * before it is written as .docx, .pdf or text.
 *
 * The agent (or the app) decides what to keep, reorder and reword; this code decides whether it may
 * be sent. A tailored CV may reorder, shorten and reword, but every fact must come from the
 * original: names, employers, titles, dates and schools as written there, every number from the
 * line it rewrites, every skill and tool from somewhere in the CV, nothing from the candidate's
 * "never claim" list. Files are written only when nothing is left to fix.
 *
 *   checkResume(plan, cvText, { analysis, jobText })  the plan checked; blocks to render
 *   resumeFromAnalysis(cvText, analysis)              the original CV with its checked rewrites applied
 *   letterBlocks(letter)                              a cover letter as blocks
 */
const { normalize, containsTerm, containsSkill, snippetAppearsIn, numbersNotIn } = require('./text');
const { verifyRequirements } = require('./scoring');

const compact = (s) => normalize(s).replace(/[\s\-–—,.;:()|/]+/g, '');

/** A fact field (employer, title, dates, school...) must appear in the CV as written there. */
function factInCv(value, cvText) {
  const v = compact(value);
  return v.length >= 2 && compact(cvText).includes(v);
}

/**
 * Words that look like a skill, tool or acronym: GraphQL, Next.js, C#, AWS, S3, CI/CD, PostgreSQL.
 * Ordinary capitalized words ("Built", "London") are not in this list.
 */
function techTerms(text) {
  const re = /[A-Za-z][A-Za-z0-9]*(?:[.+#/-][A-Za-z0-9+#]+)*[+#]*/g;
  const out = new Set();
  for (const m of String(text || '').match(re) || []) {
    const t = m.replace(/[.\-/]+$/, '');
    if (t.length < 2) continue;
    const inner = /[a-z][A-Z]/.test(t) || /^[A-Z][a-z]+[A-Z]/.test(t);
    const mixedDigits = /[A-Za-z]/.test(t) && /\d/.test(t);
    const symbols = /[.+#/]/.test(t) && /[A-Za-z]/.test(t);
    const caps = /^[A-Z]{2,}s?$/.test(t);
    if (inner || mixedDigits || symbols || caps) out.add(t);
  }
  return [...out];
}

/** True when the source shows the term, allowing a plural ("APIs" for "API" and back). */
function termIn(source, term) {
  const n = normalize(source);
  const t = term.replace(/s$/, '');
  return containsTerm(n, term) || containsTerm(n, t) || containsTerm(n, `${t}s`) || snippetAppearsIn(n, term);
}

/**
 * Capitalized words from the job ad (not at the start of a sentence) and its tool-like terms: the
 * words a tailored CV is most tempted to borrow.
 */
function adTerms(jobText) {
  const terms = new Set(techTerms(jobText));
  const re = /(?<=[a-z0-9,;:(\-–—] )[A-Z][a-zA-Z]{2,}/g;
  for (const m of String(jobText || '').match(re) || []) terms.add(m);
  return [...terms];
}

/** A requirement and its parts: "fintech or payments" is also "fintech" and "payments". */
const reqTerms = (r) => [r.name, ...r.aliases, ...String(r.name).split(/\s*(?:\bor\b|\band\b|\/|,)\s*/i)]
  .map((t) => t.trim()).filter((t, i, a) => t.length >= 4 && a.indexOf(t) === i);

// Words that claim seniority or ownership. A rewrite may use one only if the line it rewrites does.
const SENIORITY = /\b(led|lead|leading|managed|manager|managing|mentor(?:ed|ing)?|supervis\w*|head(?:ed)? of|headed|director|owner|owned|spearheaded|founded|co-founded|architected|oversaw|principal|senior)\b/gi;

const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
const item = (b) => (typeof b === 'string' ? { text: b, from: b } : { text: String(b.text || ''), from: b.from === undefined ? b.text : b.from });

/** The format the agent writes for `jobtrail resume --plan`. */
const RESUME_SCHEMA = {
  resume: {
    name: 'as written in the CV',
    headline: 'a job title the CV shows, e.g. "Frontend Developer" (optional)',
    contact: ['email, phone, city, LinkedIn: each as written in the CV'],
    summary: '2-4 sentences, CV style, only facts from the CV, worded toward the ad',
    skills: ['skills and tools the CV shows; the ones the ad asks for first'],
    experience: [{
      title: 'as in the CV', company: 'as in the CV', location: 'as in the CV (optional)', dates: 'as in the CV',
      bullets: [{ text: 'the line as it should read now', from: 'the CV line it is based on, copied exactly (or a list of lines it merges)' }]
    }],
    projects: [{ name: 'as in the CV', bullets: [{ text: '...', from: '...' }] }],
    education: [{ degree: 'as in the CV', school: 'as in the CV', dates: 'as in the CV', details: [{ text: '...', from: '...' }] }],
    extra: [{ heading: 'e.g. Languages, Certifications', lines: [{ text: '...', from: '...' }] }],
    neverClaim: ['things the candidate does not want claimed, e.g. "team lead", "fluent German"'],
    headings: { summary: 'optional, for a CV in another language: e.g. "Profil"', skills: '...', experience: '...', projects: '...', education: '...' }
  },
  rules: [
    'Reorder, shorten and reword freely; never add a fact. A bullet copied unchanged may give just the text (a string).',
    'Every bullet names the CV line it rewrites in "from". It may use only the numbers of that line (or lines).',
    'Do not add a skill, tool or acronym the CV does not show, even if the ad asks for it: list it as a gap instead.',
    'Put the ad\'s own words where the CV supports them (ATS software matches literal keywords).',
    'Keep the employers, titles, dates and schools exactly as the CV writes them.',
    'Leave out what does not help for this job, but keep every job with its dates (gaps raise questions).'
  ]
};

/**
 * plan: see RESUME_SCHEMA. Returns { ok, problems, warnings, blocks, text, coverage, leftOut, words }.
 * `problems` must be empty before the file is written; `warnings` are for the agent to confirm.
 */
function checkResume(plan, cvText, { analysis = null, jobText = '' } = {}) {
  plan = plan || {};
  const problems = [];
  const warnings = [];
  const usedFrom = [];
  const normCv = normalize(cvText);
  const never = asList(plan.neverClaim).map(String).filter((s) => s.trim());
  const reqs = analysis && Array.isArray(analysis.requirements) ? verifyRequirements(analysis.requirements, cvText) : [];
  const notShown = reqs.filter((r) => r.status === 'missing' || (r.status === 'partial' && r.note));
  const fromAd = jobText ? adTerms(jobText) : [];
  // Section headings: English by default; a CV in another language gives its own ("Experiență profesională").
  const H = { summary: 'Summary', skills: 'Skills', experience: 'Work Experience', projects: 'Projects', education: 'Education',
    ...Object.fromEntries(Object.entries(plan.headings || {}).filter(([, v]) => String(v || '').trim()).map(([k, v]) => [k, String(v).trim()])) };

  const fact = (where, value) => {
    if (value === undefined || value === null || String(value).trim() === '') return;
    if (!factInCv(value, cvText)) problems.push({ where, text: String(value), problem: 'Not in the CV as written there.' });
  };

  /** Claims in free text: numbers from `numberSource`, skills and tools from the CV. */
  const claims = (where, text, numberSource) => {
    for (const n of numbersNotIn(text, numberSource)) {
      problems.push({ where, text, problem: `The number ${n} is not in ${numberSource === cvText ? 'the CV' : 'the line it rewrites'}.` });
    }
    for (const t of techTerms(text)) {
      if (!termIn(cvText, t)) problems.push({ where, text, problem: `"${t}" is not in the CV.` });
    }
    for (const r of notShown) {
      const named = reqTerms(r).find((t) => containsSkill(text, t));
      if (named && !containsSkill(cvText, named) && !techTerms(text).includes(named)) {
        problems.push({ where, text, problem: `"${named}" is a requirement the CV does not show.` });
      }
    }
    const before = new Set((numberSource.match(SENIORITY) || []).map((w) => w.toLowerCase()));
    for (const w of new Set((text.match(SENIORITY) || []).map((x) => x.toLowerCase()))) {
      if (!before.has(w)) problems.push({ where, text, problem: `"${w}" claims more than ${numberSource === cvText ? 'the CV' : 'the line it rewrites'} says.` });
    }
    for (const t of fromAd) {
      if (techTerms(text).some((x) => x === t || x.startsWith(t))) continue; // reported above
      if (containsSkill(text, t) && !termIn(cvText, t)) {
        problems.push({ where, text, problem: `"${t}" comes from the job ad, not from the CV.` });
      }
    }
  };

  const bullet = (where, b) => {
    const it = item(b);
    if (!it.text.trim()) return null;
    const froms = asList(it.from).map(String);
    const missing = froms.filter((f) => !snippetAppearsIn(normCv, f));
    if (!froms.length || missing.length) {
      problems.push({ where, text: it.text, problem: froms.length
        ? `"from" is not a line of the CV: ${missing.join(' / ')}`
        : 'No "from": name the CV line this bullet is based on.' });
      return it.text;
    }
    usedFrom.push(...froms);
    claims(where, it.text, froms.join('\n'));
    return it.text;
  };

  // --- the header
  fact('name', plan.name);
  if (!String(plan.name || '').trim()) problems.push({ where: 'name', text: '', problem: 'The name is missing.' });
  fact('headline', plan.headline);
  for (const c of asList(plan.contact)) fact('contact', c);

  // --- what the CV becomes, as blocks
  const blocks = [];
  if (plan.name) blocks.push({ type: 'name', text: String(plan.name).trim() });
  if (plan.headline) blocks.push({ type: 'headline', text: String(plan.headline).trim() });
  const contact = asList(plan.contact).map(String).filter((s) => s.trim());
  if (contact.length) blocks.push({ type: 'contact', text: contact.join(' | ') });

  if (String(plan.summary || '').trim()) {
    claims('summary', String(plan.summary), cvText);
    blocks.push({ type: 'heading', text: H.summary }, { type: 'para', text: String(plan.summary).trim() });
  }

  const skills = asList(plan.skills).map(String).map((s) => s.trim()).filter(Boolean);
  for (const s of skills) {
    if (!containsSkill(cvText, s) && !termIn(cvText, s)) problems.push({ where: 'skills', text: s, problem: 'This skill is not in the CV.' });
  }
  if (skills.length) blocks.push({ type: 'heading', text: H.skills }, { type: 'para', text: skills.join(', ') });

  const jobs = asList(plan.experience);
  if (jobs.length) blocks.push({ type: 'heading', text: H.experience });
  jobs.forEach((j, i) => {
    const where = `experience[${i}]`;
    fact(`${where}.title`, j.title);
    fact(`${where}.company`, j.company);
    fact(`${where}.location`, j.location);
    fact(`${where}.dates`, j.dates);
    if (!j.dates) warnings.push({ where, text: String(j.title || ''), problem: 'No dates: an ATS and a recruiter expect them for every job.' });
    blocks.push({ type: 'entry', text: [j.title, j.company].filter(Boolean).join(', '), right: j.dates ? String(j.dates) : '' });
    if (j.location) blocks.push({ type: 'sub', text: String(j.location) });
    for (const b of asList(j.bullets)) {
      const t = bullet(`${where}.bullets`, b);
      if (t) blocks.push({ type: 'bullet', text: t });
    }
  });

  const projects = asList(plan.projects);
  if (projects.length) blocks.push({ type: 'heading', text: H.projects });
  projects.forEach((p, i) => {
    const where = `projects[${i}]`;
    fact(`${where}.name`, p.name);
    if (p.name) blocks.push({ type: 'entry', text: String(p.name), right: p.dates ? String(p.dates) : '' });
    fact(`${where}.dates`, p.dates);
    for (const b of asList(p.bullets)) {
      const t = bullet(`${where}.bullets`, b);
      if (t) blocks.push({ type: 'bullet', text: t });
    }
  });

  const schools = asList(plan.education);
  if (schools.length) blocks.push({ type: 'heading', text: H.education });
  schools.forEach((e, i) => {
    const where = `education[${i}]`;
    fact(`${where}.degree`, e.degree);
    fact(`${where}.school`, e.school);
    fact(`${where}.dates`, e.dates);
    blocks.push({ type: 'entry', text: [e.degree, e.school].filter(Boolean).join(', '), right: e.dates ? String(e.dates) : '' });
    for (const b of asList(e.details)) {
      const t = bullet(`${where}.details`, b);
      if (t) blocks.push({ type: 'bullet', text: t });
    }
  });

  asList(plan.extra).forEach((x, i) => {
    const lines = asList(x.lines);
    if (!x.heading || !lines.length) return;
    blocks.push({ type: 'heading', text: String(x.heading) });
    for (const b of lines) {
      const t = bullet(`extra[${i}]`, b);
      if (t) blocks.push({ type: lines.length === 1 ? 'para' : 'bullet', text: t });
    }
  });

  const text = blocksToText(blocks);

  for (const phrase of never) {
    if (containsTerm(normalize(text), phrase)) problems.push({ where: 'neverClaim', text: phrase, problem: 'The tailored CV says something on the "never claim" list.' });
  }

  // What the ad asks for that the CV shows: is it in the tailored CV, where an ATS will look?
  let coverage = null;
  if (reqs.length) {
    // Only the ad's keywords that the CV itself writes count: a downgraded claim must not be pushed back in.
    const terms = (r) => [r.name, ...r.aliases];
    const inCvText = reqs.filter((r) => terms(r).some((t) => containsSkill(cvText, t)));
    const inResume = inCvText.filter((r) => terms(r).some((t) => containsSkill(text, t)));
    coverage = {
      adKeywordsInOriginal: inCvText.length,
      adKeywordsInTailored: inResume.length,
      of: reqs.length,
      leftOut: inCvText.filter((r) => !inResume.includes(r)).map((r) => r.name),
      notInCv: reqs.filter((r) => r.status === 'missing').map((r) => r.name)
    };
    if (coverage.leftOut.length) {
      warnings.push({ where: 'coverage', text: coverage.leftOut.join(', '), problem: 'The CV shows these, but the tailored CV does not name them.' });
    }
  }

  // Achievements of the original that the tailored CV no longer carries.
  const cvLines = String(cvText).split('\n').map((l) => l.trim()).filter((l) => /^[-•·*▪]/.test(l));
  const usedNorm = usedFrom.map(normalize);
  const leftOut = cvLines
    .map((l) => l.replace(/^[-•·*▪]\s*/, ''))
    .filter((l) => !usedNorm.some((u) => u.includes(normalize(l)) || normalize(l).includes(u)));

  return {
    ok: problems.length === 0,
    problems,
    warnings,
    coverage,
    leftOut,
    words: text.split(/\s+/).filter(Boolean).length,
    blocks,
    text
  };
}

function blocksToText(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === 'heading') out.push('', b.text);
    else if (b.type === 'bullet') out.push(`- ${b.text}`);
    else if (b.type === 'entry') out.push(b.right ? `${b.text} (${b.right})` : b.text);
    else out.push(b.text);
  }
  return out.join('\n').trim() + '\n';
}

/** Markdown for pasting into a job portal or an email. */
function blocksToMarkdown(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.type === 'name') out.push(`# ${b.text}`);
    else if (b.type === 'heading') out.push('', `## ${b.text}`);
    else if (b.type === 'entry') out.push('', `**${b.text}**${b.right ? ` (${b.right})` : ''}`);
    else if (b.type === 'sub') out.push(`*${b.text}*`);
    else if (b.type === 'bullet') out.push(`- ${b.text}`);
    else out.push(b.text);
  }
  return out.join('\n').trim() + '\n';
}

const HEADING = /^(summary|profile|about me|work experience|professional experience|experience|employment|work history|projects|education|studies|skills|technical skills|competencies|languages|certifications|certificates|awards|interests|volunteering|publications|experienta profesionala|experienta|educatie|studii|competente|abilitati|aptitudini|limbi straine|proiecte|certificari)$/;

/**
 * The app's path, without a plan: the original CV, line by line, with the analysis's rewrites and
 * tailored summary put in where they pass the same checks. Lines are never added or removed.
 */
function resumeFromAnalysis(cvText, analysis) {
  const lines = String(cvText || '').split('\n').map((l) => l.trim());
  const applied = [];
  const skipped = [];
  const reqs = analysis && Array.isArray(analysis.requirements) ? verifyRequirements(analysis.requirements, cvText) : [];
  const notShown = reqs.filter((r) => r.status === 'missing' || (r.status === 'partial' && r.note));

  const passes = (text, numberSource) => {
    const why = [];
    for (const n of numbersNotIn(text, numberSource)) why.push(`the number ${n} is not in the original`);
    for (const t of techTerms(text)) if (!termIn(cvText, t)) why.push(`"${t}" is not in the CV`);
    for (const r of notShown) {
      const named = reqTerms(r).find((t) => containsSkill(text, t));
      if (named && !containsSkill(cvText, named)) why.push(`"${named}" is not in the CV`);
    }
    const before = new Set((numberSource.match(SENIORITY) || []).map((w) => w.toLowerCase()));
    for (const w of new Set((text.match(SENIORITY) || []).map((x) => x.toLowerCase()))) {
      if (!before.has(w)) why.push(`"${w}" claims more than the original says`);
    }
    return [...new Set(why)];
  };

  const rewrites = new Map();
  for (const s of (analysis && analysis.bulletSuggestions) || []) {
    if (!s || !s.original || !s.improved) continue;
    const why = passes(String(s.improved), String(s.original));
    if (why.length) skipped.push({ original: String(s.original), improved: String(s.improved), why: why.join('; ') });
    else rewrites.set(normalize(String(s.original).replace(/^[-•·*▪]\s*/, '')), String(s.improved).trim());
  }

  const blocks = [];
  let section = '';
  let summaryDone = false;
  const summary = String((analysis && analysis.tailoredSummary) || '').trim();
  const summaryWhy = summary ? passes(summary, cvText) : ['no tailored summary'];
  lines.forEach((line, i) => {
    if (!line) return;
    const norm = normalize(line.replace(/:$/, ''));
    if (i === 0) { blocks.push({ type: 'name', text: line }); return; }
    if (HEADING.test(norm)) {
      section = norm;
      blocks.push({ type: 'heading', text: line.replace(/:$/, '') });
      return;
    }
    if (!section) {
      const contactish = /@|\+?\d[\d\s().-]{7,}\d|linkedin\.com|github\.com|https?:\/\//i.test(line);
      blocks.push({ type: contactish ? 'contact' : 'headline', text: line });
      return;
    }
    if (/^(summary|profile|about me)$/.test(section)) {
      if (!summaryWhy.length && !summaryDone) {
        blocks.push({ type: 'para', text: summary });
        applied.push({ original: line, now: summary });
        summaryDone = true;
      } else if (summaryWhy.length || !summaryDone) {
        blocks.push({ type: 'para', text: line });
      }
      return;
    }
    const isBullet = /^[-•·*▪]/.test(line);
    const body = line.replace(/^[-•·*▪]\s*/, '');
    if (isBullet) {
      const r = rewrites.get(normalize(body));
      if (r) applied.push({ original: body, now: r });
      blocks.push({ type: 'bullet', text: r || body });
      return;
    }
    const entry = /(19|20)\d\d/.test(line) && line.split(/\s+/).length <= 16;
    blocks.push({ type: entry ? 'entry' : 'para', text: line });
  });
  if (summary && summaryWhy.length && summaryWhy[0] !== 'no tailored summary') {
    skipped.push({ original: '(summary)', improved: summary, why: summaryWhy.join('; ') });
  }
  if (summary && !summaryWhy.length && !summaryDone) {
    // The CV had no summary section: add one under the header.
    const at = blocks.findIndex((b) => b.type === 'heading');
    blocks.splice(at < 0 ? blocks.length : at, 0, { type: 'heading', text: 'Summary' }, { type: 'para', text: summary });
    applied.push({ original: '(no summary)', now: summary });
  }
  return { blocks, applied, skipped, text: blocksToText(blocks) };
}

/** A cover letter as blocks: its paragraphs, as written. */
function letterBlocks(letter) {
  const out = [];
  for (const p of String(letter || '').replace(/\r/g, '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)) {
    const lines = p.split('\n').map((l) => l.trim()).filter(Boolean);
    // A greeting, an address or a sign-off keeps its lines; a paragraph wrapped by an editor is rejoined.
    if (lines.length > 1 && lines.every((l) => l.length <= 60)) lines.forEach((l) => out.push({ type: 'para', text: l }));
    else out.push({ type: 'para', text: lines.join(' ') });
  }
  return out;
}

/**
 * The approval code of a checked text: the first 10 hex digits of its SHA-256. Final files are
 * written only with --approve CODE, so the user must have seen this exact text: any edit after
 * they said yes gives a new code, and the files are refused until they approve again.
 */
function approvalCode(text) {
  return require('crypto').createHash('sha256').update(String(text).normalize('NFC')).digest('hex').slice(0, 10);
}

/** Lines of the new text that are not in the CV word for word: what the user must look at. */
function changedLines(text, cvText) {
  const cv = normalize(cvText);
  return String(text).split('\n')
    .map((l) => l.replace(/^\s*[-\u2022*]\s*/, '').trim())
    .filter((l) => l && !cv.includes(normalize(l)));
}

module.exports = { checkResume, resumeFromAnalysis, letterBlocks, blocksToText, blocksToMarkdown, techTerms, approvalCode, changedLines, RESUME_SCHEMA };
