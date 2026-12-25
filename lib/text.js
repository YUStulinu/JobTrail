/**
 * text.js — normalization and matching helpers shared by parsing and scoring.
 *
 * Matching must survive the ways the same word gets written differently:
 * diacritics (experiență vs experienta), case, dashes, and technical names
 * with punctuation (C++, C#, Node.js, .NET, CI/CD).
 */

function normalize(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')      // strip diacritics: ș → s, ă → a
    .toLowerCase()
    .replace(/[\u2010-\u2015]/g, '-')     // unicode dashes → hyphen
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * True when `term` appears in the (already normalized) text as a whole term.
 * Boundaries are only enforced on sides where the term starts/ends with a
 * letter or digit, so "C++" and ".NET" still match inside "ASP.NET" etc.,
 * while "Java" does not match inside "JavaScript".
 */
function containsTerm(normText, term) {
  const t = normalize(term);
  if (t.length < 2) return false; // single letters ("R", "C") are too noisy to check literally
  const lead = /^[a-z0-9]/.test(t) ? '(?:^|[^a-z0-9])' : '';
  const tail = /[a-z0-9]$/.test(t) ? '(?:$|[^a-z0-9])' : '';
  return new RegExp(lead + escapeRegExp(t) + tail).test(normText);
}

/**
 * Skill names that are also everyday words ("go live", "I excel at", "the spring release"). For
 * these a plain word match proves nothing, so containsSkill wants them written as a name.
 */
const COMMON_WORD_SKILLS = new Set([
  'go', 'excel', 'spring', 'swift', 'rust', 'react', 'express', 'ruby', 'dart', 'julia', 'elixir', 'flask',
  'chef', 'puppet', 'salt', 'spark', 'hive', 'pandas', 'jest', 'mocha', 'make', 'ember', 'meteor', 'backbone',
  'apex', 'crystal', 'scheme', 'ada', 'word', 'access', 'teams', 'outlook', 'office', 'project', 'sketch',
  'notion', 'slack', 'zoom', 'linear', 'storm', 'beam', 'airflow', 'helm', 'vault', 'consul', 'nomad', 'pulse'
]);

/**
 * True when the raw (not normalized) text shows `term` as a skill. Most terms only need to appear
 * (containsTerm); an everyday word ("Go", "Excel", "Spring") must be written as a name: with a
 * capital, and not merely as the first word of a sentence, unless it is a short list line ("Go"
 * alone under "Languages") or a list follows ("Go, Python"). "go live", "I excel at" and
 * "Swift response to clients." do not count.
 */
function containsSkill(rawText, term) {
  const t = normalize(term);
  if (!COMMON_WORD_SKILLS.has(t)) return containsTerm(normalize(rawText), term);
  const raw = String(rawText || '').normalize('NFC');
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(String(term).trim())}(?![A-Za-z0-9-])`, 'gi');
  let m;
  while ((m = re.exec(raw))) if (isNameAt(raw, m.index, m[0].length)) return true;
  return false;
}

/** True when the everyday word at this place in the raw text is written as a name (see containsSkill). */
function isNameAt(raw, index, length) {
  if (raw[index] === raw[index].toLowerCase()) return false; // "go", "excel": the everyday word
  const lineStart = raw.lastIndexOf('\n', index) + 1;
  const lineEnd = raw.indexOf('\n', index);
  const line = raw.slice(lineStart, lineEnd < 0 ? raw.length : lineEnd);
  const before = raw.slice(lineStart, index).replace(/^[\s•·▪●◦*\-–—]+/u, '').trimEnd();
  const sentenceStart = before === '' || /[.!?]["')\]]?$/.test(before);
  if (!sentenceStart) return true;
  if (line.trim().split(/\s+/).length <= 4) return true; // a list line: "Go", "• Excel (advanced)"
  return /^[,/|;(]/.test(raw.slice(index + length).trimStart()); // "Go, Python, SQL"
}

function tokens(str) {
  return normalize(str).split(/[^a-z0-9+#.]+/).filter((w) => w.length >= 3);
}

/**
 * True when a quoted snippet really comes from the text: either an exact
 * (normalized) substring, or at least 80% of its meaningful words present.
 * The fuzzy path tolerates small differences like line breaks inside a
 * quote without letting invented evidence through; every number in the
 * quote must still appear in the text.
 */
function snippetAppearsIn(normText, snippet) {
  const n = normalize(snippet);
  if (n.length >= 4 && normText.includes(n)) return true;
  // The fuzzy path skips short words, digits included: a quote must not turn "3 years" into "5 years".
  if (numbersNotIn(snippet, normText).length) return false;
  const words = tokens(snippet);
  if (words.length < 2) return false;
  const hits = words.filter((w) => normText.includes(w)).length;
  return hits / words.length >= 0.8;
}

/** Short, stable hash, used to detect when a CV or job ad has changed. */
function hash(str) {
  let h = 5381;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Numbers in `text` that never appear in `source` — a cheap guard against
 * invented figures ("4+ years", "saved 30%") in generated text. Digits that
 * are part of a word, like the 2 in "B2" or "Web3", are ignored.
 */
function numbersNotIn(text, source) {
  const found = normalize(text).match(/(?<![a-z0-9])\d+(?:[.,]\d+)?(?![a-z0-9])/g) || [];
  const src = normalize(source);
  return [...new Set(found)].filter((n) => {
    const pattern = n.replace(/[.,]/g, '[.,]');
    return !new RegExp(`(?<![0-9])${pattern}(?![0-9])`).test(src);
  });
}

module.exports = { normalize, escapeRegExp, containsTerm, containsSkill, isNameAt, COMMON_WORD_SKILLS, snippetAppearsIn, tokens, hash, numbersNotIn };
