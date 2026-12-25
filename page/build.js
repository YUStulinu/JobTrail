/**
 * Builds the CV and job ad page into docs/, which GitHub Pages serves: node page/build.js
 * The page uses the same matching code as the app (lib/), so docs/ is made from it and committed.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://yustulinu.github.io/JobTrail/';
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');
const strings = require('./strings');

const LETTER = {
  en: 'I have 5 years of experience with React and TypeScript, and I cut page load time by 35%. I would enjoy bringing my GraphQL work to your team.',
  ro: 'Am 7 ani de experiență în contabilitate și lucrez zilnic în SAGA și Excel. Am redus închiderea lunii la 5 zile și cunosc WinMentor.'
};

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page(lang) {
  const s = strings[lang];
  const words = { adTitle: s.adTitle, edit: s.edit, marks: s.marks, ui: s.ui, sample: { ad: read('samples', s.sampleAd).trim(), cv: read('samples', s.sampleCv).trim(), letter: LETTER[lang] } };
  const values = {
    ...s, lang, site: SITE, root: s.path ? '../' : '', otherPath: strings[s.otherLang].path,
    faq: s.faq.map(([q, a]) => `<div><h2>${escape(q)}</h2><p>${escape(a)}</p></div>`).join('\n    '),
    words: JSON.stringify(words).replace(/</g, '\\u003c')
  };
  return read('page', 'template.html').replace(/\{\{([\w.]+)\}\}/g, (_, key) => {
    const v = key.split('.').reduce((o, k) => o[k], values);
    if (v === undefined) throw new Error(`No text for ${key} (${lang})`);
    return ['faq', 'words', 'tool'].includes(key) ? v : escape(v); // these three hold markup of our own
  });
}

/** lib/*.js are CommonJS modules: each goes in as a function, with a small require. */
function matchCode() {
  const modules = ['text', 'skills', 'ad', 'health'].map((n) => `modules['./${n}'] = (module, require) => {\n${read('lib', `${n}.js`)}};\n`);
  return `// Made by page/build.js from lib/. Change those files instead.\nwindow.JobTrail = (() => {\nconst modules = {}, done = {};\nfunction require(name) {\n  if (!done[name]) { done[name] = { exports: {} }; modules[name](done[name], require); }\n  return done[name].exports;\n}\n${modules.join('')}return { ...require('./ad'), ...require('./health') };\n})();\n`;
}

function files() {
  const out = { 'match.js': matchCode(), '.nojekyll': '' };
  for (const f of ['app.js', 'style.css', 'icon.svg']) out[f] = read('page', f);
  for (const lang of Object.keys(strings)) out[`${strings[lang].path}index.html`] = page(lang);
  const urls = Object.values(strings).map((s) => `  <url><loc>${SITE}${s.path}</loc></url>`).join('\n');
  out['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return out;
}

module.exports = { files };

if (require.main === module) {
  for (const [name, text] of Object.entries(files())) {
    const to = path.join(ROOT, 'docs', name);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
  }
  const vendor = path.join(ROOT, 'docs', 'vendor');
  fs.mkdirSync(vendor, { recursive: true });
  for (const [from, to] of [
    ['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdf.min.js'], ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdf.worker.min.js'], ['pdfjs-dist/LICENSE', 'pdfjs-LICENSE'],
    ['mammoth/mammoth.browser.min.js', 'mammoth.browser.min.js'], ['mammoth/LICENSE', 'mammoth-LICENSE']
  ]) fs.copyFileSync(path.join(ROOT, 'node_modules', from), path.join(vendor, to));
  console.log('docs/ is ready');
}
