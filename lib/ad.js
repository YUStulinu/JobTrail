/**
 * ad.js: compares a job ad with a CV without any AI, by the names of skills written in both.
 *
 * It knows the names in skills.js, and takes other names written like one (SAP, ISO 13485, CamelCase)
 * as a guess. It says which names of the ad are in the CV text and which are not, and nothing about how
 * good the experience is.
 */

const { normalize, escapeRegExp, COMMON_WORD_SKILLS, isNameAt, numbersNotIn } = require('./text');
const SKILLS = require('./skills');

/** Lower case without diacritics, one character for each character, so that positions stay valid. */
function fold(raw) {
  return Array.from(String(raw), (c) => {
    const f = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\u2010-\u2015]/, '-').replace(/[\u2018\u2019]/, "'");
    return f.length === c.length ? f : c;
  }).join('');
}

/** "React.js" also sits in "React.js apps", "JS" does not sit in "Node.js", "REST API" also takes "REST APIs". */
function pattern(name) {
  const stem = name.endsWith('*');
  const n = normalize(stem ? name.slice(0, -1) : name);
  const words = n.split(' ').map(escapeRegExp).join('\\s+');
  const lead = /^[a-z0-9]/.test(n) ? '(?<![a-z0-9]|[a-z0-9]\\.)' : '';
  const tail = stem ? '[a-z]*' : /[a-z]$/.test(n) && n.length > 2 ? 's?(?![a-z0-9])' : /[a-z0-9]$/.test(n) ? '(?![a-z0-9])' : '';
  return lead + words + tail;
}

// Everyday words too: these count only in capitals as written here ("REST", not "the rest"), or with a capital ("Lean").
const CAPITALS = new Set(['REST', 'CAN', 'ARM', 'CAM', 'ROS', 'RAG', 'SAFe', 'POS', 'RAS', 'SAS', 'SOAP']);
const CAPITAL = new Set(['lean', 'saga', 'ciel', 'maya', 'blender', 'inventor', 'exchange', 'lambda', 'node', 'rails', 'premiere', 'unity',
  'unreal', 'bootstrap', 'polish', 'express', 'illustrator', 'networking']);

/** Whether the match at this place is the skill and not the everyday word written the same way. */
function isSkillAt(raw, start, end, name) {
  if (CAPITALS.has(name)) return raw.slice(start, end).startsWith(name);
  const word = normalize(name);
  if (!COMMON_WORD_SKILLS.has(word) && !CAPITAL.has(word)) return true;
  if (/[(,/]\s*$/.test(raw.slice(0, start)) && /^\s*[),/]/.test(raw.slice(end))) return true; // "Python (pandas)"
  if (raw[start] !== raw[start].toLowerCase() && /^ (?:skills?|knowledge|experience|proficiency|certification|developer|engineer|advanced|level|nivel|avansat|and|or|si|și|sau)(?!\p{L})/iu.test(raw.slice(end))) return true;
  return isNameAt(raw, start, end - start);
}

const NAMES = SKILLS.flatMap(([label, ...others]) => [label, ...others].map((name) => ({
  label, name, re: new RegExp(pattern(name), 'g')
}))).sort((a, b) => b.name.length - a.name.length);

/** Every known skill in the text: [{label, start, end}], longest names first, none inside another. */
function findSkills(raw) {
  const text = fold(raw);
  const taken = new Uint8Array(text.length);
  const found = [];
  for (const { label, name, re } of NAMES) {
    re.lastIndex = 0;
    for (let m; (m = re.exec(text));) {
      const start = m.index, end = start + m[0].length;
      if (taken.subarray(start, end).includes(1)) continue;
      if (!isSkillAt(raw, start, end, name)) continue;
      taken.fill(1, start, end);
      found.push({ label, start, end });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** True when the text names the skill under any of its spellings, also inside a longer name ("SQL" in "SQL Server"). */
function names(raw, label) {
  const text = fold(raw);
  const known = NAMES.filter((n) => n.label === label);
  const list = known.length ? known : [{ name: label, re: new RegExp(pattern(label), 'g') }];
  return list.some(({ name, re }) => {
    re.lastIndex = 0;
    for (let m; (m = re.exec(text));) if (isSkillAt(raw, m.index, m.index + m[0].length, name)) return true;
    return false;
  });
}

// Capitals that are not skills.
const NOT_SKILLS = new Set(('a i ai am an and as at be by cv do eu for fte gmt cet eet est pst hq hr id ii iii iv if in inc ip is it ltd llc llp ' +
  'me my no of ok on or our ph phd bsc msc ba ma mba pm rsvp sa srl so tbd to uk un us usa usd eur gbp ron vat we wfh ' +
  'ceo cto cfo coo vp ote pto pdf doc faq kpi kpis okr okrs roi sla slas sme smes nda diy covid covid-19 dei eeo ' +
  'si sau de la cu din nr str tva cim cui anaf pfa ue sua pret adresa nou').split(' '));
const NAME_SHAPE = /(?<![\p{L}\p{N}.@/_-])(?:ISO(?:\/IEC)? ?\d{4,5}|[A-Z][A-Z0-9]*(?:[/&+-][A-Z0-9]+)*|[A-Z][a-z]+(?:[A-Z][a-z0-9]*)+|[a-z]+[A-Z]{2,}[a-z]*)(?![\p{L}\p{N}@_]|\.\p{L})/gu;

/** Names that look like a tool, a standard or a certificate but are not in the list. */
function guessSkills(raw, known) {
  const out = [];
  let at = 0;
  for (const line of raw.split('\n')) {
    const letters = line.replace(/[^\p{L}]/gu, '');
    const shouted = letters.length > 3 && letters === letters.toUpperCase();
    if (!shouted) {
      for (const m of line.matchAll(NAME_SHAPE)) {
        const start = at + m.index, end = start + m[0].length;
        if (m[0].length < 2 || m[0].length > 20 || NOT_SKILLS.has(m[0].toLowerCase())) continue;
        if (known.some((k) => k.start < end && start < k.end)) continue;
        out.push({ label: m[0], start, end, guess: true });
      }
    }
    at += line.length + 1;
  }
  return out;
}

const NICE = /\b(nice[ -]to[ -]haves?|nice if|bonus|(?:is|are|would be|as) an? (?:big |strong |real )?(?:plus|advantage|asset)|a plus|desirable|preferred|preferably|ideally|not required|good to have|(?:constituie|reprezinta|este|sunt|ar fi) (?:un )?(?:avantaj|plus)|avantaj|de preferat|preferabil|optional)\b/;
const OFFER = /^(what we offer|we offer|our offer|benefits|perks|what you.ll get|what you get|why join|ce oferim|ce iti oferim|oferim|oferta noastra|beneficii|avantaje|ce primesti)\b/;
const MUST = /^(requirements?|required|must[ -]haves?|what you.ll need|what we.re looking for|what you bring|about you|your profile|qualifications|skills|responsibilities|what you.ll do|your role|the role|tasks|cerinte|cerintele|responsabilitati|candidatul ideal|profilul|calificari|ce cautam|ce vei face|atributii|descriere)\b/;

function parts(raw) {
  return [...raw.matchAll(/[^\n;.]+(?:\.(?!\s)[^\n;.]*)*[;.]*/g)].map((m) => ({ start: m.index, text: m[0] }));
}

/**
 * For each part of the ad (a line, or what stands between ";" or ". " in it): 'must', 'nice' or 'offer',
 * from the headings and the wording. The first line is the title.
 */
function lineKinds(raw) {
  let section = 'must';
  return parts(raw).map(({ text: line }, i) => {
    const t = fold(line).replace(/^[\s•·▪●◦*#\-]+/, '').trim();
    const heading = t.length > 0 && t.length <= 60 && (/:$/.test(t) || !/[.;,]$/.test(t)) && t.split(/\s+/).length <= 7 && !/^[\s]*[•·▪●◦*-]/.test(line);
    if (i === 0 && t.length <= 90) return 'title';
    if (heading && OFFER.test(t)) section = 'offer';
    else if (heading && t.search(NICE) === 0) section = 'nice';
    else if (heading && MUST.test(t)) section = 'must';
    return section === 'must' && NICE.test(t) ? 'nice' : section;
  });
}

const YEARS = /(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|to|or|la|sau)\s*(\d{1,2})\s*\+?\s*)?(?:de\s+)?(?:years?|yrs?|ani)\b/g;

/** The phrases with a number of years, as written: [{years, text}]. */
function yearPhrases(raw) {
  return raw.split('\n').flatMap((line) => [...fold(line).matchAll(YEARS)].map((m) => ({
    years: Number(m[1]), text: line.trim().replace(/^[•·▪●◦*\-\s]+/, '')
  }))).filter((x) => x.years > 0 && x.years < 41);
}

/**
 * Compares the ad with the CV. `ignore` holds names the reader removed, `extra` names they added.
 * Returns { skills: [{label, must, inCv, guess}], marks: [{start, end, label, inCv}], adYears, cvYears }.
 */
function compare(ad, cv, { ignore = [], extra = [] } = {}) {
  const kinds = lineKinds(ad);
  const starts = parts(ad).map((x) => x.start);
  const kindAt = (pos) => { let i = starts.length - 1; while (i > 0 && starts[i] > pos) i--; return kinds[i]; };

  const known = findSkills(ad);
  const all = [...known, ...guessSkills(ad, known)].filter((s) => !ignore.includes(s.label) && kindAt(s.start) !== 'offer');
  const skills = new Map();
  for (const s of all.sort((a, b) => a.start - b.start)) {
    const old = skills.get(s.label);
    const kind = kindAt(s.start);
    if (!old) skills.set(s.label, { label: s.label, kinds: [kind], inCv: names(cv, s.label), guess: Boolean(s.guess) });
    else old.kinds.push(kind);
  }
  // A name in the title is a must only when the text below does not say otherwise.
  for (const s of skills.values()) {
    s.must = s.kinds.includes('must') || !s.kinds.includes('nice');
    delete s.kinds;
  }
  for (const label of extra) if (!skills.has(label)) skills.set(label, { label, must: true, inCv: names(cv, label), guess: false, added: true });
  return {
    skills: [...skills.values()],
    marks: all.map((s) => ({ start: s.start, end: s.end, label: s.label, inCv: skills.get(s.label).inCv })),
    adYears: yearPhrases(ad),
    cvYears: yearPhrases(cv)
  };
}

/** What a cover letter says that the CV does not: numbers, and skills by name. */
function checkLetter(letter, cv) {
  return {
    numbers: numbersNotIn(letter, cv),
    skills: [...new Set(findSkills(letter).map((s) => s.label))].filter((label) => !names(cv, label))
  };
}

module.exports = { compare, checkLetter, findSkills, names, yearPhrases };
