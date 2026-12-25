/**
 * parse.js — turns an uploaded CV into plain text and checks how readable
 * it is for an applicant tracking system (ATS).
 *
 * The text extracted here is roughly what an ATS "sees". If extraction
 * returns almost nothing, the CV is very likely a scanned image or uses
 * text-as-graphics — and an ATS would reject it the same way.
 */
const path = require('path');
const { PDFParse } = require('pdf-parse');
const mammoth = require('mammoth');
const { cleanText, checkCvHealth } = require('./health');

async function extractText(buffer, filename) {
  const ext = path.extname(filename || '').toLowerCase();
  let text;

  if (ext === '.pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      text = (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  } else if (ext === '.docx') {
    text = (await mammoth.extractRawText({ buffer })).value;
  } else if (ext === '.txt' || ext === '.md') {
    text = buffer.toString('utf8');
  } else if (ext === '.doc') {
    throw userError('Old .doc files are not supported. Open it in Word or Google Docs and save it as .docx or PDF.');
  } else {
    throw userError('Unsupported file type. Upload a PDF, DOCX or TXT file.');
  }

  return cleanText(text);
}

function userError(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

module.exports = { extractText, cleanText, checkCvHealth };
