#!/usr/bin/env node
/**
 * jobtrail — JobTrail's checks on the command line, for an AI agent (or anyone). The agent reads
 * the CV and the job ad; the code checks every claim before the candidate sees it. No API key.
 *
 *   jobtrail cv CV_FILE [--text-out FILE]          what an ATS reads from a PDF/DOCX/TXT CV, and its problems
 *   jobtrail schema                                the analysis format to fill in
 *   jobtrail match --cv CV_FILE --analysis FILE [--job JOB_FILE]
 *                                                  claims checked against the CV, score by a fixed formula
 *   jobtrail letter --cv CV_FILE --letter FILE [--notes FILE] [--analysis FILE] [--out letter.docx|letter.pdf]
 *                   [--approve CODE]               numbers and skills in a cover letter that the CV does not show;
 *                                                  --out writes the letter only when the check passes and the
 *                                                  user approved this exact text (--approve CODE)
 *   jobtrail resume --cv CV_FILE --plan FILE [--analysis FILE] [--job JOB_FILE]
 *                   [--out cv.docx] [--pdf cv.pdf] [--md cv.md] [--paper a4|letter] [--approve CODE]
 *                                                  a complete tailored CV, every line checked against the CV,
 *                                                  written as Word/PDF/Markdown only when nothing is left to fix
 *                                                  and the user approved this exact text
 *
 * Approve before final: a check that passes answers with approval.code, the full text and the lines that
 * differ from the CV. The agent shows them to the user; only after the user says yes does it run the same
 * command again with --approve CODE. The code is a hash of the checked text, so any later edit needs a new yes.
 *   jobtrail resume --cv CV_FILE --analysis FILE [--out cv.docx] [--pdf cv.pdf]
 *                                                  without a plan: the CV with the analysis's checked rewrites
 *
 * Every answer is JSON on standard output. FILE may be "-" for standard input.
 */
const fs = require('fs');
const path = require('path');
const { extractText, checkCvHealth } = require('../lib/parse');
const { checkMatch, checkLetter, SCHEMA } = require('../lib/check');
const { checkResume, resumeFromAnalysis, letterBlocks, blocksToMarkdown, blocksToText, approvalCode, changedLines, RESUME_SCHEMA } = require('../lib/resume');
const { docxFromBlocks } = require('../lib/docx');
const { pdfFromBlocks } = require('../lib/pdf');

function fail(msg) {
  process.stderr.write(`error: ${msg}\n`);
  process.exit(1);
}

function emit(v) {
  process.stdout.write(JSON.stringify(v, null, 1) + '\n');
}

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const v = argv[i + 1];
      if (v === undefined || (v.startsWith('--') && v !== '-')) fail(`${argv[i]} needs a value`);
      out[argv[i].slice(2)] = v;
      i++;
    } else out._.push(argv[i]);
  }
  return out;
}

function readFile(p) {
  try {
    return p === '-' ? fs.readFileSync(0) : fs.readFileSync(p);
  } catch (e) {
    fail(`cannot read ${p}: ${e.code || e.message}`);
  }
}

/** A CV as text: PDF, DOCX, TXT or MD, extracted the way the app does it. */
async function cvText(p) {
  try {
    return await extractText(readFile(p), p === '-' ? 'cv.txt' : p);
  } catch (e) {
    fail(e.message);
  }
}

function readJson(p) {
  try {
    return JSON.parse(readFile(p).toString('utf8').replace(/^﻿/, ''));
  } catch (e) {
    fail(`${p} is not valid JSON: ${e.message} (see: jobtrail schema)`);
  }
}

/**
 * Writes blocks as .docx or .pdf (by the extension), then reads the file back: the text an ATS
 * extracts from it must be the text that was checked.
 */
async function writeOut(blocks, { out, paper, title }) {
  const ext = path.extname(out).toLowerCase();
  const expected = blocks.map((b) => [b.text, b.right].filter(Boolean).join(' ')).join(' ');
  const words = (t) => String(t).normalize('NFC').replace(/\u2022/g, ' ').split(/\s+/).filter(Boolean);
  if (ext === '.docx') {
    const buf = docxFromBlocks(blocks, { paper, title });
    fs.writeFileSync(out, buf);
    const back = await extractText(buf, 'x.docx');
    const same = words(back).join(' ') === words(expected).join(' ');
    return [{ file: out, bytes: buf.length, readBack: same ? 'same text as checked' : 'DIFFERENT text: do not send it' }];
  }
  if (ext === '.pdf') {
    const { pdf, pages, replaced } = pdfFromBlocks(blocks, { paper, title });
    fs.writeFileSync(out, pdf);
    const r = { file: out, bytes: pdf.length, pages };
    if (replaced.length) r.replacedCharacters = `${replaced.join(' ')}: the PDF fonts cannot show these, so they were written without the accent. Send the .docx if a name changed.`;
    return [r];
  }
  if (ext === '.md' || ext === '.txt') {
    fs.writeFileSync(out, blocksToMarkdown(blocks), 'utf8');
    return [{ file: out }];
  }
  fail(`--out must end in .docx, .pdf, .md or .txt: ${out}`);
}

/** What the user must see before saying yes, and the code that stands for that yes. */
function approvalFor(text, cv) {
  const r = { code: approvalCode(text), text };
  if (cv) r.changedFromCv = changedLines(text, cv);
  r.next = 'Show the user this text' + (cv ? ' and changedFromCv' : '') + '. Only after they approve, run the same command again with --approve ' + r.code + '.';
  return r;
}

function notApproved(given) {
  return given
    ? 'Nothing written: --approve ' + given + ' is not the code of this text (it changed since the user approved it). Show the new text and ask again.'
    : 'Nothing written yet: the user has not approved this text. Show approval.text, then run again with --approve approval.code.';
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const a = args(rest);
  switch (cmd) {
    case 'cv': {
      if (a._.length !== 1) fail('usage: jobtrail cv CV_FILE [--text-out FILE]');
      const text = await cvText(a._[0]);
      if (a['text-out']) fs.writeFileSync(a['text-out'], text, 'utf8');
      emit({ file: path.basename(a._[0]), ...checkCvHealth(text), text });
      break;
    }
    case 'schema':
      emit({ ...SCHEMA, ...RESUME_SCHEMA, resumeRules: RESUME_SCHEMA.rules, rules: SCHEMA.rules });
      break;
    case 'match': {
      if (!a.cv || !a.analysis) fail('usage: jobtrail match --cv CV_FILE --analysis FILE [--job JOB_FILE]');
      const analysis = readJson(a.analysis);
      if (!Array.isArray(analysis.requirements) || !analysis.requirements.length) fail('the analysis has no requirements (see: jobtrail schema)');
      const job = a.job ? readFile(a.job).toString('utf8') : '';
      emit(checkMatch(analysis, await cvText(a.cv), job));
      break;
    }
    case 'letter': {
      if (!a.cv || !a.letter) fail('usage: jobtrail letter --cv CV_FILE --letter FILE [--notes FILE] [--analysis FILE]');
      const letter = readFile(a.letter).toString('utf8');
      const notes = a.notes ? readFile(a.notes).toString('utf8') : '';
      const analysis = a.analysis ? readJson(a.analysis) : null;
      const result = checkLetter(letter, await cvText(a.cv), notes, analysis);
      if (result.ok) result.approval = approvalFor(blocksToText(letterBlocks(letter)), '');
      if (a.out) {
        const approved = result.ok && a.approve === result.approval.code;
        result.written = approved ? await writeOut(letterBlocks(letter), { out: a.out, paper: a.paper, title: 'Cover letter' }) : [];
        if (!result.ok) result.notWritten = 'Fix numbersNotInCv and skillsNotInCv first, then run again.';
        else if (!approved) result.notWritten = notApproved(a.approve);
      }
      emit(result);
      break;
    }
    case 'resume': {
      if (!a.cv || (!a.plan && !a.analysis)) fail('usage: jobtrail resume --cv CV_FILE --plan FILE [--analysis FILE] [--job JOB_FILE] [--out FILE.docx] [--pdf FILE.pdf] [--md FILE.md]');
      const cv = await cvText(a.cv);
      const analysis = a.analysis ? readJson(a.analysis) : null;
      const job = a.job ? readFile(a.job).toString('utf8') : '';
      let result;
      if (a.plan) {
        const plan = readJson(a.plan);
        result = checkResume(plan.resume || plan, cv, { analysis, jobText: job });
      } else {
        result = { ok: true, problems: [], ...resumeFromAnalysis(cv, analysis) };
      }
      const title = (result.blocks.find((b) => b.type === 'name') || {}).text || 'CV';
      const files = [];
      if (result.ok) result.approval = approvalFor(result.text || blocksToText(result.blocks), cv);
      const wants = a.out || a.pdf || a.md;
      if (result.ok && wants && a.approve !== result.approval.code) {
        result.notWritten = notApproved(a.approve);
      } else if (result.ok) {
        if (a.out) files.push(...await writeOut(result.blocks, { out: a.out, paper: a.paper, title }));
        if (a.pdf) files.push(...await writeOut(result.blocks, { out: a.pdf, paper: a.paper, title }));
        if (a.md) { fs.writeFileSync(a.md, blocksToMarkdown(result.blocks), 'utf8'); files.push({ file: a.md }); }
      } else if (a.out || a.pdf || a.md) {
        result.notWritten = 'Nothing written: fix every item in problems, then run again.';
      }
      delete result.blocks;
      emit({ ...result, written: files });
      break;
    }
    default:
      fail('usage: jobtrail cv|schema|match|letter|resume ... (see the comment at the top of bin/jobtrail.js)');
  }
}

main();
