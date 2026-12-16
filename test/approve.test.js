/**
 * Approve before final: `jobtrail resume` and `jobtrail letter --out` write files only after the user
 * approved the exact checked text (--approve CODE), and an edit after approval needs a new yes.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { approvalCode, changedLines } = require('../lib/resume');

const root = path.join(__dirname, '..');
const sample = (f) => path.join(root, 'samples', f);
const run = (...args) => JSON.parse(execFileSync(process.execPath, [path.join(root, 'bin', 'jobtrail.js'), ...args], { encoding: 'utf8' }));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jobtrail-approve-'));

test('the approval code is a hash of the exact text', () => {
  assert.equal(approvalCode('Alex Morgan\nSummary'), approvalCode('Alex Morgan\nSummary'));
  assert.notEqual(approvalCode('Alex Morgan\nSummary'), approvalCode('Alex Morgan\nSummary.'));
  assert.match(approvalCode('x'), /^[0-9a-f]{10}$/);
});

test('changedLines lists only lines the CV does not have word for word', () => {
  const cv = 'Built a React dashboard used by 40 teams.\nMaintained the shop.';
  assert.deepEqual(changedLines('- Built a React dashboard used by 40 teams.\n- Maintained the online shop.', cv), ['Maintained the online shop.']);
});

test('resume: no files without --approve, then written with the code from the first run', () => {
  const out = path.join(tmp, 'cv.docx');
  const args = ['resume', '--cv', sample('cv-alex-morgan.txt'), '--plan', sample('resume-plan.json'), '--analysis', sample('analysis.json'), '--job', sample('job-frontend.txt'), '--out', out];
  const first = run(...args);
  assert.equal(first.ok, true);
  assert.deepEqual(first.written, []);
  assert.match(first.notWritten, /not approved/);
  assert.ok(first.approval.text.includes('Alex Morgan'));
  assert.ok(Array.isArray(first.approval.changedFromCv) && first.approval.changedFromCv.length > 0);
  assert.equal(fs.existsSync(out), false);

  const wrong = run(...args, '--approve', '0000000000');
  assert.deepEqual(wrong.written, []);
  assert.match(wrong.notWritten, /is not the code of this text/);
  assert.equal(fs.existsSync(out), false);

  const ok = run(...args, '--approve', first.approval.code);
  assert.equal(ok.written.length, 1);
  assert.equal(ok.written[0].readBack, 'same text as checked');
  assert.ok(fs.existsSync(out));
});

test('resume: an edit after approval needs a new approval', () => {
  const plan = JSON.parse(fs.readFileSync(sample('resume-plan.json'), 'utf8'));
  const base = ['resume', '--cv', sample('cv-alex-morgan.txt'), '--analysis', sample('analysis.json'), '--job', sample('job-frontend.txt')];
  const p1 = path.join(tmp, 'plan1.json');
  fs.writeFileSync(p1, JSON.stringify(plan));
  const code = run(...base, '--plan', p1).approval.code;
  const r = plan.resume || plan;
  r.skills = [...r.skills].reverse(); // a harmless edit that still passes every check
  const p2 = path.join(tmp, 'plan2.json');
  fs.writeFileSync(p2, JSON.stringify(plan));
  const out = path.join(tmp, 'edited.pdf');
  const res = run(...base, '--plan', p2, '--pdf', out, '--approve', code);
  assert.equal(res.ok, true);
  assert.notEqual(res.approval.code, code);
  assert.deepEqual(res.written, []);
  assert.match(res.notWritten, /is not the code of this text/);
  assert.equal(fs.existsSync(out), false);
});

test('letter --out: written only with the approval code of that letter', () => {
  const out = path.join(tmp, 'letter.docx');
  const letter = path.join(tmp, 'letter.txt');
  fs.writeFileSync(letter, 'Dear hiring team,\n\nI am a frontend developer working in React and TypeScript. I built a dashboard used by 40 internal teams.\n\nKind regards,\nAlex Morgan\n');
  const args = ['letter', '--cv', sample('cv-alex-morgan.txt'), '--letter', letter, '--out', out];
  const first = run(...args);
  assert.equal(first.ok, true);
  assert.deepEqual(first.written, []);
  assert.equal(fs.existsSync(out), false);
  const ok = run(...args, '--approve', first.approval.code);
  assert.equal(ok.written.length, 1);
  assert.ok(fs.existsSync(out));
});
