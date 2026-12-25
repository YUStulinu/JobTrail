const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { compare, checkLetter, names, findSkills } = require('../lib/ad');

const sample = (f) => fs.readFileSync(path.join(__dirname, '..', 'samples', f), 'utf8');
const list = (r, f) => r.skills.filter(f).map((s) => s.label).sort();

test('sample ad against sample CV', () => {
  const r = compare(sample('job-frontend.txt'), sample('cv-alex-morgan.txt'));
  assert.deepEqual(list(r, (s) => s.must && s.inCv), ['Accessibility', 'Git', 'Jest', 'REST APIs', 'React', 'TypeScript']);
  assert.deepEqual(list(r, (s) => s.must && !s.inCv), ['Code review', 'Cypress', 'GraphQL', 'Next.js']);
  assert.deepEqual(list(r, (s) => !s.must), ['Fintech', 'Mentoring', 'Payments', 'PostgreSQL']);
  assert.equal(r.adYears[0].years, 4);
  assert.equal(r.cvYears[0].years, 3);
});

test('one name does not pass for another', () => {
  assert.equal(names('Skills: Node.js, Next.js', 'JavaScript'), false);
  assert.equal(names('JavaScript developer', 'Java'), false);
  assert.equal(names('Microsoft SQL Server', 'SQL'), true);
  assert.equal(names('Ready to go live. I excel at sales.', 'Go'), false);
  assert.equal(names('I excel at sales.', 'Excel'), false);
  assert.equal(names('Built RESTful services', 'REST APIs'), true);
  assert.equal(names('the rest of the team can polish it', 'REST APIs'), false);
  assert.deepEqual(findSkills('Rest assured, you can lean on us and polish your work.'), []);
});

test('a longer name is one skill, and marks keep their place', () => {
  const ad = 'Știi React Native și ASP.NET?\nC++ and C# too.';
  assert.deepEqual(findSkills(ad).map((s) => [s.label, ad.slice(s.start, s.end)]),
    [['React Native', 'React Native'], ['.NET', 'ASP.NET'], ['C++', 'C++'], ['C#', 'C#']]);
});

test('Romanian ad: sections, endings and diacritics', () => {
  const ad = 'Contabil, Craiova\n\nCerințe:\n- Experiență în contabilitate, minimum 2 ani\n- Excel, SAGA\n- Limba engleză\n- Permis de conducere categoria B constituie avantaj\n\nCe oferim:\n- Cursuri de germană\n- Laptop';
  const r = compare(ad, 'Contabilă cu 3 ani de experiență. Competențe: Excel, Ciel, engleza B2');
  assert.deepEqual(list(r, (s) => s.must), ['Accounting', 'English', 'Excel', 'SAGA']);
  assert.deepEqual(list(r, (s) => !s.inCv), ['Driving licence', 'SAGA']);
  assert.equal(r.adYears[0].years, 2);
});

test('unknown names are a guess; headings in capitals, places and offers are not taken', () => {
  const r = compare('KEY REQUIREMENTS\nKnowledge of ISO 13485, HubSpot and OutSystems in the UK, EU\nWe are ACME SRL', 'OutSystems');
  assert.deepEqual(r.skills.map((s) => [s.label, s.guess, s.inCv]).sort(),
    [['ACME', true, false], ['HubSpot', false, false], ['ISO 13485', true, false], ['OutSystems', true, true]]);
  assert.equal(compare('We use ACME and Docker', '', { ignore: ['ACME'], extra: ['Welding'] }).skills.length, 2);
});

test('letter: numbers and skills the CV does not have', () => {
  const r = checkLetter('With 5 years of React and Kubernetes I cut costs by 35%.', sample('cv-alex-morgan.txt'));
  assert.deepEqual(r, { numbers: ['5'], skills: ['Kubernetes'] });
});

test('an everyday word at the start of a line counts when what follows shows a skill', () => {
  assert.deepEqual(findSkills('- Excel nivel avansat\n- Excel skills needed\n- Go beyond the numbers\n- Excel at what you do').map((s) => s.label), ['Excel', 'Excel']);
});
