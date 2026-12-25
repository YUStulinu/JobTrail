// Made by page/build.js from lib/. Change those files instead.
window.JobTrail = (() => {
const modules = {}, done = {};
function require(name) {
  if (!done[name]) { done[name] = { exports: {} }; modules[name](done[name], require); }
  return done[name].exports;
}
modules['./text'] = (module, require) => {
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
};
modules['./skills'] = (module, require) => {
/**
 * skills.js: the names of skills, tools, certificates and languages that job ads ask for.
 *
 * One skill per line: the name to show, then its other spellings after "|". A "*" at the end takes any
 * ending (Romanian: contabil* = contabil, contabilă, contabilitate). Written without diacritics.
 */
module.exports = `
JavaScript|JS|ECMAScript
TypeScript
Python
Java
Kotlin
Swift
Objective-C
C++
C#
.NET|.NET Core|ASP.NET|dotnet
VB.NET|Visual Basic
PHP
Laravel
Symfony
Ruby
Ruby on Rails|Rails
Go|Golang
Rust
Scala
Perl
MATLAB
Simulink
SQL
T-SQL
PL/SQL
NoSQL
HTML|HTML5
CSS|CSS3
Sass|SCSS
Tailwind|Tailwind CSS|TailwindCSS
Bootstrap
React|React.js|ReactJS
React Native
Redux
Next.js|NextJS
Angular|AngularJS
Vue|Vue.js|VueJS
Nuxt|Nuxt.js
Svelte
jQuery
Node.js|NodeJS|Node
Express|Express.js|ExpressJS
NestJS|Nest.js
Django
Flask
FastAPI
Spring
Spring Boot
Hibernate
Entity Framework
Blazor
WPF
Unity
Unreal Engine|Unreal
Flutter
Android
iOS
Xamarin
WordPress
WooCommerce
Magento|Adobe Commerce
Shopify
PrestaShop
Drupal
Webflow
PostgreSQL|Postgres
MySQL
MariaDB
SQL Server|MSSQL|MS SQL
Oracle|Oracle Database|Oracle DB
SQLite
MongoDB|Mongo
Redis
Cassandra
DynamoDB
Elasticsearch|Elastic Search|OpenSearch
Neo4j
Snowflake
BigQuery
Redshift
Databricks
Spark|Apache Spark|PySpark
Hadoop
Hive
Kafka|Apache Kafka
RabbitMQ
Airflow|Apache Airflow
dbt
ETL|ELT
Data warehouse|data warehousing
Data modelling|data modeling|modelare de date
Data analysis|data analytics|analiza datelor|analiza de date
Business intelligence|BI
Power BI|PowerBI
Tableau
Looker|Looker Studio|Google Data Studio
Qlik|QlikView|Qlik Sense
Statistics|statistica
A/B testing|A/B tests|teste A/B
SPSS
SAS
Stata
Machine learning|ML
Deep learning
NLP|natural language processing
Computer vision
LLM|large language models
Generative AI|GenAI
RAG
Prompt engineering
PyTorch
TensorFlow
Keras
scikit-learn|sklearn
Pandas
NumPy
OpenCV
Hugging Face
LangChain
AWS|Amazon Web Services
EC2
S3
AWS Lambda|Lambda
Azure|Microsoft Azure
Azure DevOps
Google Cloud|GCP|Google Cloud Platform
Docker
Kubernetes|K8s
Helm
OpenShift
Terraform
Ansible
Puppet
Chef
CloudFormation
CI/CD|CI CD|continuous integration|integrare continua
Jenkins
GitHub Actions
GitLab CI|GitLab CI/CD
Git
GitHub
GitLab
Bitbucket
SVN|Subversion
Linux
Ubuntu
Red Hat|RHEL
Unix
Bash|shell scripting
PowerShell
Windows Server
Active Directory
Office 365|Microsoft 365|O365|M365
Exchange|Exchange Server
VMware|vSphere
Hyper-V
Citrix
Networking|computer networks|retele de calculatoare
TCP/IP
DNS
VPN
Firewall
Cisco
CCNA
CCNP
CompTIA
Monitoring|monitorizare
Prometheus
Grafana
Datadog
Splunk
New Relic
Nagios
Zabbix
Cybersecurity|cyber security|information security|securitate cibernetica|securitatea informatiei
Penetration testing|pentesting|pen testing
SIEM
OWASP
ISO 27001
CISSP
GDPR
REST APIs|REST API|RESTful|REST
GraphQL
gRPC
SOAP
API design|API integration|integrare API
Microservices|microservicii
Serverless
Event-driven architecture|event-driven
System design|software architecture|arhitectura software
Design patterns
OOP|object-oriented programming|object oriented programming|programare orientata pe obiecte
Data structures|structuri de date
Algorithms|algoritmi
Clean code
Code review|code reviews
Unit testing|unit tests|teste unitare
Integration testing|integration tests
Test automation|automated testing|automated tests|testare automata|teste automate
Manual testing|testare manuala
Quality assurance|QA
Regression testing
TDD|test-driven development
Selenium
Cypress
Playwright
Jest
Vitest
JUnit
pytest
Postman
JMeter
ISTQB
Agile
Scrum
Kanban
SAFe
Jira
Confluence
Trello
Asana
Monday.com
Notion
ClickUp
Slack
Microsoft Teams|MS Teams
Embedded|embedded systems|embedded software|sisteme embedded
Firmware
RTOS|FreeRTOS
ARM
STM32
Arduino
Raspberry Pi
CAN
AUTOSAR
FPGA
VHDL
Verilog
PLC|automate programabile
SCADA
Robotics|robotica
ROS
IoT
LabVIEW
PCB design|PCB
Altium
KiCad
AutoCAD
SolidWorks
CATIA
Inventor|Autodesk Inventor
Revit
BIM
ArchiCAD
Civil 3D
SketchUp
ANSYS
CNC
CAM
Lean|lean manufacturing
Six Sigma
Kaizen
5S
FMEA
APQP
PPAP
ISO 9001
ISO 14001
IATF 16949
Technical drawings|technical drawing|desen tehnic|desene tehnice
Welding|sudura|sudor
Figma
Sketch
Adobe XD
Photoshop|Adobe Photoshop
Illustrator|Adobe Illustrator
InDesign|Adobe InDesign
After Effects
Premiere|Premiere Pro|Adobe Premiere
Final Cut
DaVinci Resolve
Canva
CorelDRAW|Corel Draw
Blender
Maya
3ds Max
Cinema 4D
UX|user experience|UX design
UI|user interface|UI design
Wireframing|wireframes
Prototyping|prototypes
User research
Usability testing
Design systems|design system
Responsive design|responsive
Accessibility|accessible|WCAG|accesibil*
Excel|Microsoft Excel|MS Excel
Pivot tables|tabele pivot
VLOOKUP
VBA|macros
Word|Microsoft Word|MS Word
PowerPoint|MS PowerPoint
Microsoft Office|MS Office|Office suite|pachetul Office
Outlook
Google Workspace|G Suite
Google Sheets
SAP
SAP S/4HANA|S/4HANA|S4HANA
ABAP
ERP
Dynamics 365|Microsoft Dynamics
Navision|Business Central
Odoo
NetSuite
WMS
CRM
Salesforce
HubSpot
Zoho
Pipedrive
Zendesk
Freshdesk
ServiceNow
ITIL
Helpdesk|help desk|service desk
Technical support|suport tehnic
Troubleshooting|depanare
Customer service|customer support|client service|relatii cu clientii|serviciu clienti|asistenta clienti
Call center|call centre
Sales|vanzari
B2B
B2C
Cold calling|telemarketing
Lead generation
Account management|key account
Business development|dezvoltarea afacerii
Negotiation|negotiating|negociere*
Contract management|gestionarea contractelor
Procurement|purchasing|achizitii
Supply chain|lant de aprovizionare
Logistics|logistica
Inventory management|inventory|gestiunea stocurilor|gestiune stocuri|inventar*
Warehouse|depozit
Forklift|stivuitor*|stivuitorist
Import/export|import-export
Customs|vamal*
Incoterms
Merchandising
Retail
E-commerce|ecommerce|comert electronic|comert online
Marketing
Digital marketing|marketing digital|marketing online
SEO|search engine optimization|search engine optimisation
SEM
PPC
Google Ads|AdWords
Meta Ads|Facebook Ads
Google Analytics|GA4
Google Tag Manager|GTM
Email marketing
Mailchimp
Marketing automation
Content marketing
Copywriting
Social media|retele sociale
Public relations|relatii publice
Market research|studii de piata|cercetare de piata
Event planning|event management|organizare de evenimente|organizare evenimente
Budgeting|budget management|bugetare
Forecasting|financial forecasting|previziuni
Financial analysis|analiza financiara
Financial modelling|financial modeling
Financial reporting|raportare financiara
IFRS
GAAP
RAS
Accounting|bookkeeping|contabil*
Accounts payable|furnizori si plati
Accounts receivable
Invoicing|billing|facturare
Bank reconciliation|reconciliation|reconcilieri bancare|reconciliere bancara|reconcilierea conturilor|reconcilier*
Tax|taxation|fiscalitate|declaratii fiscale
Audit|auditing
Internal control|control intern
Payroll|salarizare
SAGA
Ciel
WinMentor|Win Mentor
QuickBooks
Xero
Revisal|REGES
ACCA
CFA
CECCAR
CPA
Risk management|managementul riscului
Compliance|conformitate
KYC
AML|anti-money laundering
Banking|domeniul bancar|sectorul bancar|servicii bancare
Insurance|asigurari
Fintech
Payments
Recruitment|recruiting|talent acquisition|recrutare
Onboarding|integrarea angajatilor
Labour law|labor law|employment law|legislatia muncii|codul muncii
Performance management|evaluarea performantei
Training|instruire
Project management|managementul proiectelor|management de proiect
PMP
PRINCE2
MS Project|Microsoft Project
Product management|product owner
Stakeholder management
Change management
Process improvement|imbunatatirea proceselor
Leadership|team lead|team leadership|people management|coordonarea echipei|coordonare echipa
Mentoring|mentorat
Presentation skills|presentations|abilitati de prezentare
Technical writing|technical documentation|documentatie tehnica
Data entry|introducere date|introducerea datelor
Filing|arhivare
Reporting|raportare
Translation|traducer*
Teaching|predare
Classroom management
First aid|prim ajutor
CPR
Patient care|ingrijirea pacientilor
Nursing|asistent medical|asistenta medicala
Pharmacy|farmaci*
EHR|electronic health records
HIPAA
Clinical trials|studii clinice
GCP compliance|good clinical practice
GMP|good manufacturing practice
GLP
HPLC
PCR
Laboratory|laborator
HACCP
Food safety|siguranta alimentara
Cooking|gatit
Barista
Bartending|barman
Cash handling|cash register|casa de marcat|operare casa
POS
Hospitality|ospitalitate|HoReCa
Health and safety|occupational health and safety|SSM
NEBOSH
OSHA
Electrical installations|instalatii electrice
Autorizatie ANRE|ANRE
HVAC
Plumbing|instalatii sanitare
Construction|constructii
Quantity surveying|devize|deviz
Driving licence|driving license|driver's license|driver's licence|permis de conducere|permis auto|permis categoria B|permis cat. B
Tachograph|tahograf
ADR
English|engleza
German|germana
French|franceza
Italian|italiana
Spanish|spaniola
Portuguese|portugheza
Dutch|olandeza|neerlandeza
Polish|poloneza
Hungarian|maghiara
Romanian|romana
Russian|rusa
Ukrainian|ucraineana
Turkish|turca
Chinese|Mandarin|chineza
Japanese|japoneza
Arabic|araba
`.trim().split('\n').map((line) => line.split('|'));
};
modules['./ad'] = (module, require) => {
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
};
modules['./health'] = (module, require) => {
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
};
return { ...require('./ad'), ...require('./health') };
})();
