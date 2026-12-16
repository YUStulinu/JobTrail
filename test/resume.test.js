/**
 * Tests for the tailored CV (lib/resume.js) and its Word/PDF writers, on the samples: an honest
 * plan that must pass and be written, and an overstated one that must be stopped.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { checkResume, resumeFromAnalysis, letterBlocks } = require('../lib/resume');
const { docxFromBlocks } = require('../lib/docx');
const { pdfFromBlocks } = require('../lib/pdf');
const { extractText } = require('../lib/parse');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'samples', f), 'utf8');
const cv = read('cv-alex-morgan.txt');
const job = read('job-frontend.txt');
const analysis = JSON.parse(read('analysis.json'));
const plan = JSON.parse(read('resume-plan.json'));
const overstated = JSON.parse(read('resume-plan-overstated.json'));

test('an honest tailored CV passes, keeps every achievement and the ad keywords the CV has', () => {
  const r = checkResume(plan, cv, { analysis, jobText: job });
  assert.deepEqual(r.problems, []);
  assert.equal(r.ok, true);
  assert.deepEqual(r.leftOut, []);
  assert.equal(r.coverage.adKeywordsInTailored, r.coverage.adKeywordsInOriginal);
  assert.deepEqual(r.coverage.notInCv, ['Cypress', 'GraphQL', 'fintech or payments', 'Mentoring junior developers']);
});

test('an overstated tailored CV is stopped, with each invented claim named', () => {
  const r = checkResume(overstated, cv, { analysis, jobText: job });
  assert.equal(r.ok, false);
  const said = r.problems.map((p) => p.problem).join('\n');
  for (const expected of [
    'The number 5 is not in the CV.',                  // "5 years" (the CV says 3)
    '"Next.js" is not in the CV.',
    '"fintech" is a requirement the CV does not show.',
    'This skill is not in the CV.',                    // GraphQL in the skills list
    'Not in the CV as written there.',                 // dates moved to 2021
    'The number 4 is not in the line it rewrites.',    // "a team of 4"
    '"led" claims more than the line it rewrites says.',
    '"Cypress" is a requirement the CV does not show.',
    '"from" is not a line of the CV',
    'The tailored CV says something on the "never claim" list.'
  ]) assert.ok(said.includes(expected), `expected: ${expected}`);
});

test('a reworded line keeps its own numbers only', () => {
  const p = { name: 'Alex Morgan', experience: [{ title: 'Frontend Developer', company: 'Brightline Analytics', dates: '2023 - present', bullets: [
    { text: 'Cut page load time by 35%.', from: 'Cut page load time by 35% by splitting bundles and lazy-loading charts.' },
    { text: 'Cut page load time by 40%.', from: 'Cut page load time by 35% by splitting bundles and lazy-loading charts.' }
  ] }] };
  const r = checkResume(p, cv);
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0].problem, /40/);
});

test('the Word file is valid OOXML in structure and reads back as the checked text', async () => {
  const r = checkResume(plan, cv, { analysis, jobText: job });
  const buf = docxFromBlocks(r.blocks, { title: 'Alex Morgan' });
  const back = await extractText(buf, 'cv.docx');
  const words = (t) => t.replace(/•/g, ' ').split(/\s+/).filter(Boolean).join(' ');
  assert.equal(words(back), words(r.blocks.map((b) => [b.text, b.right].filter(Boolean).join(' ')).join(' ')));
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
});

test('the PDF is real text: Romanian letters come back exactly, and it fits one page', async () => {
  const blocks = [
    { type: 'name', text: 'Ana Ștefănescu' }, { type: 'heading', text: 'Experiență profesională' },
    { type: 'entry', text: 'Contabil, Firma Țesătura SRL', right: '2020 - prezent' },
    { type: 'bullet', text: 'Am întocmit 120 de declarații fiscale pe an; Łódź, Brno, Győr.' }
  ];
  const { pdf, pages, replaced } = pdfFromBlocks(blocks, { title: 'Ana Ștefănescu' });
  assert.equal(pages, 1);
  assert.deepEqual(replaced, []);
  assert.ok(pdf.toString('latin1').startsWith('%PDF-1.4'));
  const { PDFParse } = require('pdf-parse');
  const text = (await new PDFParse({ data: pdf }).getText()).text;
  for (const s of ['Ana Ștefănescu', 'EXPERIENȚĂ PROFESIONALĂ', 'Firma Țesătura SRL', 'declarații', 'Łódź', 'Győr']) {
    assert.ok(text.includes(s), `missing: ${s}`);
  }
});

test('a long CV flows onto a second page', () => {
  const blocks = [{ type: 'name', text: 'A' }];
  for (let i = 0; i < 90; i++) blocks.push({ type: 'bullet', text: `Line ${i} of a long list of achievements written out in full.` });
  assert.equal(pdfFromBlocks(blocks).pages, 2);
  const raw = pdfFromBlocks(blocks).pdf.toString('latin1');
  const streams = [...raw.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'));
  assert.ok(streams.some((s) => s.includes('(Line 89 of a long list')));
});

test('without a plan: the analysis rewrites that pass the checks are applied, the others are not', () => {
  const r = resumeFromAnalysis(cv, analysis);
  assert.ok(r.applied.some((a) => a.now === 'Built a React/TypeScript dashboard used daily by 40 internal teams.'));
  assert.ok(r.skipped.some((s) => /Next\.js/.test(s.why)));
  assert.ok(r.text.includes('University of Leeds'));
});

test('a cover letter keeps its sign-off lines and rejoins wrapped paragraphs', () => {
  const b = letterBlocks('Dear team,\n\nI built a dashboard used by 40 internal teams and cut page load\ntime by 35% across the product, which mattered for our users.\n\nKind regards,\nAlex Morgan');
  assert.deepEqual(b.map((x) => x.text), ['Dear team,', 'I built a dashboard used by 40 internal teams and cut page load time by 35% across the product, which mattered for our users.', 'Kind regards,', 'Alex Morgan']);
});

test('command line: writes the files only when the check passes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobtrail-'));
  const bin = path.join(__dirname, '..', 'bin', 'jobtrail.js');
  const s = (f) => path.join(__dirname, '..', 'samples', f);
  const goodArgs = [bin, 'resume', '--cv', s('cv-alex-morgan.txt'), '--plan', s('resume-plan.json'),
    '--analysis', s('analysis.json'), '--job', s('job-frontend.txt'), '--out', path.join(dir, 'cv.docx'), '--pdf', path.join(dir, 'cv.pdf')];
  const code = JSON.parse(execFileSync(process.execPath, goodArgs)).approval.code;
  const good = JSON.parse(execFileSync(process.execPath, [...goodArgs, '--approve', code]));
  assert.equal(good.ok, true);
  assert.equal(good.written[0].readBack, 'same text as checked');
  assert.ok(fs.existsSync(path.join(dir, 'cv.pdf')));
  const bad = JSON.parse(execFileSync(process.execPath, [bin, 'resume', '--cv', s('cv-alex-morgan.txt'), '--plan', s('resume-plan-overstated.json'),
    '--analysis', s('analysis.json'), '--out', path.join(dir, 'bad.docx')]));
  assert.equal(bad.ok, false);
  assert.ok(!fs.existsSync(path.join(dir, 'bad.docx')));
});
