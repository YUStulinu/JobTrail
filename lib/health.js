/**
 * health.js: cleans the text read from a CV and checks it for what trips up ATS software.
 */

const { normalize } = require('./text');

function cleanText(raw) {
  return String(raw || '')
    .replace(/\r/g, '')
    .replace(/^-- \d+ of \d+ --$/gm, '')   // page markers added by pdf-parse
    .replace(/\u00a0/g, ' ')                // non-breaking spaces
    .replace(/[ \t]+/g, ' ')
    .replace(/(\w)-\n(\w)/g, '$1$2')        // words hyphenated across lines
    .split('\n').map((l) => l.trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// English and Romanian headings an ATS commonly looks for.
const SECTION_PATTERNS = {
  experience: /\b(work experience|professional experience|experience|employment|work history|experienta profesionala|experienta)\b/,
  education: /\b(education|studies|academic|educatie|studii|formare profesionala)\b/,
  skills: /\b(skills|technical skills|competencies|technologies|competente|abilitati|aptitudini|tehnologii)\b/
};

function checkCvHealth(text) {
  const norm = normalize(text);
  const words = text.split(/\s+/).filter(Boolean).length;

  const hasEmail = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text);
  const hasPhone = /(?:\+?\d[\d\s().-]{7,}\d)/.test(text);
  const hasLinkedIn = /linkedin\.com\//i.test(text);
  const sections = Object.keys(SECTION_PATTERNS).filter((k) => SECTION_PATTERNS[k].test(norm));

  const warnings = [];
  const problems = []; // the same as codes, for a page in another language
  if (words < 150) {
    problems.push('little-text');
    warnings.push('Very little text could be read from this file. If your CV is a scanned image or uses text inside graphics, ATS software can\'t read it either — export a text-based PDF or DOCX instead.');
  }
  if (words > 1300) {
    problems.push('long');
    warnings.push(`Your CV is about ${words} words, which usually means 3+ pages. Recruiters skim; 1–2 pages is the norm for most roles.`);
  }
  if (!hasEmail) {
    problems.push('no-email');
    warnings.push('No email address was found. Make sure it is written as plain text, not inside an image or header graphic.');
  }
  if (!hasPhone) {
    problems.push('no-phone');
    warnings.push('No phone number was found.');
  }
  for (const s of ['experience', 'education', 'skills']) {
    if (!sections.includes(s)) {
      problems.push(`no-${s}`);
      const label = { experience: 'Experience', education: 'Education', skills: 'Skills' }[s];
      warnings.push(`No standard "${label}" heading was found. ATS parsers rely on conventional section names to sort your information.`);
    }
  }

  return { words, hasEmail, hasPhone, hasLinkedIn, sections, warnings, problems };
}

module.exports = { cleanText, checkCvHealth };
