/** The words of the page in each language. {n}, {total}: numbers put in by app.js. */
const agensi = 'https://agensi.io/skills/';
module.exports = {
  en: {
    path: '', other: 'ro/', otherLang: 'ro', otherName: 'Română',
    title: 'CV and job ad checker: which skills your CV leaves out',
    description: 'Paste a job ad and add your CV. The page marks every skill in the ad that your CV names and every one it does not. Free, no account, and your CV stays on your computer.',
    h1: 'Does your CV say what the job ad asks for?',
    lead: 'Paste the ad and add your CV. Skills your CV names turn green in the ad, and the ones it leaves out are underlined. Your CV is read here in the browser and is not sent anywhere.',
    adTitle: 'Job ad', adHint: 'Paste the whole ad, headings included.', edit: 'Edit the ad', marks: 'Show the marks',
    cvTitle: 'Your CV', cvPick: 'Open a PDF, Word or text file', cvHint: 'Or drop the file here, or paste the text.',
    example: 'You are looking at an example.', clear: 'Start with my own',
    footH: 'What this page does not do',
    foot: 'It compares names, not experience: it cannot tell how well you know a skill, and it does not know every skill there is. Real ATS software and recruiters each have their own rules. Add a skill to your CV only if you have it.',
    toolH: 'Need the CV rewritten too?',
    tool: `JobTrail is a skill for Claude Code, Codex, Cursor and other AI agents. It rewrites your CV and writes the cover letter for one ad, then checks the numbers and tools in them against your CV before you get the Word or PDF file. <a href="${agensi}resume-tailor-ats-resume-checker-cover-letter-writer">JobTrail on Agensi, $5</a>, or try the <a href="${agensi}free-cv-match-cover-letter-ats-keywords-from-job-ad">free Lite version</a> first.`,
    faq: [
      ['What is an ATS?', 'Applicant tracking software: the program where a company keeps the applications it gets. It turns your file into plain text, and recruiters often search that text by skill. A name that is not in the text is not found.'],
      ['Should my CV contain every skill in the ad?', 'No. Check the underlined ones: if you have the skill, write it the way the ad does. If you do not, leave it out and, for a required one, say in the letter how you would learn it.'],
      ['Where does my CV go?', 'Nowhere. The file is opened by a script in your browser. The page has no server of its own and no visitor counter, and its security rules block it from sending data to another address. GitHub hosts it and can see only that the page was opened.']
    ],
    source: 'Source code on GitHub', report: 'Report a mistake',
    ui: {
      ofSkills: 'Your CV names {n} of the {total} skills in this ad.', all: 'Your CV names all {total} skills found in this ad.',
      none: 'No skill names were found in this ad. Add the ones you see below.', noCv: 'This ad names {total} skills. Add your CV to see which ones it has.',
      noAd: 'Paste a job ad to start.', missing: 'Not in your CV', required: 'Asked for', nice: 'Nice to have', found: 'In your CV',
      guess: 'maybe a skill', remove: 'Not a skill: remove {name}', add: 'Add a skill the page missed', addButton: 'Add',
      years: 'Years of experience', adSays: 'The ad says', cvSays: 'Your CV says', quote: '“{text}”', cvNoYears: 'Your CV does not give a number of years.',
      problems: 'What can trip up the software that reads your CV', noProblems: 'No reading problems found: contact details, headings and length look fine.',
      seen: 'Above is the text that software reads in {name}. If words are missing or mixed up here, recruiters may not find them either.', letterTitle: 'Check a cover letter',
      letterHint: 'Paste a letter, for example one written by an AI. The page lists numbers and skills in it that your CV does not have.',
      letterOk: 'Every number and skill in the letter is also in your CV.', letterNumbers: 'Numbers not in your CV', letterSkills: 'Skills not in your CV',
      reading: 'Reading {name}…', badFile: 'This file could not be read. Save it as PDF, Word (.docx) or text, or paste the text.',
      oldDoc: 'Old .doc files cannot be read here. Save it as .docx or PDF first.', tooBig: 'This file is over 15 MB. Export a smaller PDF, or paste the text.',
      locked: 'This PDF has a password. Save a copy without it, or paste the text.',
      problem: {
        'little-text': 'Very little text could be read. If the CV is a scan or an image, software cannot read it: export a PDF or Word file with real text.',
        long: 'The CV is long, about 3 pages or more. One or two pages is the norm for most jobs.',
        'no-email': 'No e-mail address was found as plain text.', 'no-phone': 'No phone number was found as plain text.',
        'no-experience': 'No heading such as "Experience" was found.', 'no-education': 'No heading such as "Education" was found.',
        'no-skills': 'No heading such as "Skills" was found.'
      }
    },
    sampleAd: 'job-frontend.txt', sampleCv: 'cv-alex-morgan.txt'
  },
  ro: {
    path: 'ro/', other: '../', otherLang: 'en', otherName: 'English',
    title: 'Verifică CV-ul cu anunțul de angajare: ce competențe lipsesc',
    description: 'Lipești anunțul și adaugi CV-ul. Pagina marchează fiecare competență din anunț pe care o are CV-ul și fiecare care lipsește. Gratuit, fără cont, iar CV-ul rămâne pe calculatorul tău.',
    h1: 'CV-ul tău spune ce cere anunțul?',
    lead: 'Lipește anunțul și adaugă CV-ul. Competențele scrise în CV devin verzi în anunț, iar cele care lipsesc sunt subliniate. CV-ul se citește aici, în browser, și nu se trimite nicăieri.',
    adTitle: 'Anunțul', adHint: 'Lipește tot anunțul, cu titluri cu tot.', edit: 'Modifică anunțul', marks: 'Arată marcajele',
    cvTitle: 'CV-ul tău', cvPick: 'Deschide un fișier PDF, Word sau text', cvHint: 'Sau trage fișierul aici, sau lipește textul.',
    example: 'Acesta este un exemplu.', clear: 'Încep cu ale mele',
    footH: 'Ce nu face pagina',
    foot: 'Compară nume, nu experiență: nu poate spune cât de bine stăpânești ceva și nu cunoaște toate competențele. Fiecare program de recrutare și fiecare recrutor are regulile lui. Adaugă o competență în CV doar dacă o ai.',
    toolH: 'Vrei și CV-ul rescris?',
    tool: `JobTrail este un skill pentru Claude Code, Codex, Cursor și alți agenți AI. Rescrie CV-ul și scrie scrisoarea pentru un anunț, apoi verifică numerele și uneltele din ele cu CV-ul tău, înainte să primești fișierul Word sau PDF. <a href="${agensi}resume-tailor-ats-resume-checker-cover-letter-writer">JobTrail pe Agensi, 5 $</a>, sau încearcă întâi <a href="${agensi}free-cv-match-cover-letter-ats-keywords-from-job-ad">versiunea Lite gratuită</a> (paginile lor sunt în engleză).`,
    faq: [
      ['Ce este un ATS?', 'Programul în care o firmă ține aplicările primite. Transformă fișierul tău în text simplu, iar recrutorii caută des în acel text după competențe. Un nume care nu apare în text nu este găsit.'],
      ['CV-ul trebuie să aibă toate competențele din anunț?', 'Nu. Uită-te la cele subliniate: dacă ai competența, scrie-o ca în anunț. Dacă nu o ai, nu o trece, iar pentru una obligatorie spune în scrisoare cum ai învăța-o.'],
      ['Unde ajunge CV-ul meu?', 'Nicăieri. Fișierul este deschis de un script din browserul tău. Pagina nu are server propriu și nici contor de vizitatori, iar regulile ei de securitate o opresc să trimită date la altă adresă. Stă pe GitHub, care vede doar că pagina a fost deschisă.']
    ],
    source: 'Codul sursă pe GitHub', report: 'Semnalează o greșeală',
    ui: {
      ofSkills: 'CV-ul tău are {n} din cele {total} competențe din anunț.', all: 'CV-ul tău are toate cele {total} competențe găsite în anunț.',
      none: 'Nu am găsit competențe în acest anunț. Adaugă-le mai jos pe cele pe care le vezi.', noCv: 'Anunțul are {total} competențe. Adaugă CV-ul ca să vezi pe care le are.',
      noAd: 'Lipește un anunț ca să începi.', missing: 'Lipsesc din CV', required: 'Cerute', nice: 'Constituie avantaj', found: 'Apar în CV',
      guess: 'poate o competență', remove: 'Nu e o competență: scoate {name}', add: 'Adaugă o competență pe care pagina nu a văzut-o', addButton: 'Adaugă',
      years: 'Ani de experiență', adSays: 'Anunțul spune', cvSays: 'CV-ul spune', quote: '„{text}”', cvNoYears: 'CV-ul nu dă un număr de ani.',
      problems: 'Ce poate încurca programele care citesc CV-ul', noProblems: 'Nicio problemă de citire: datele de contact, titlurile și lungimea sunt în regulă.',
      seen: 'Mai sus e textul pe care îl citesc programele din {name}. Dacă aici lipsesc sau se amestecă cuvinte, s-ar putea să nu le găsească nici recrutorii.', letterTitle: 'Verifică o scrisoare de intenție',
      letterHint: 'Lipește o scrisoare, de exemplu una scrisă de AI. Pagina arată numerele și competențele din ea care nu apar în CV.',
      letterOk: 'Toate numerele și competențele din scrisoare apar și în CV.', letterNumbers: 'Numere care nu apar în CV', letterSkills: 'Competențe care nu apar în CV',
      reading: 'Citesc {name}…', badFile: 'Fișierul nu a putut fi citit. Salvează-l ca PDF, Word (.docx) sau text, sau lipește textul.',
      oldDoc: 'Fișierele .doc vechi nu pot fi citite aici. Salvează-l întâi ca .docx sau PDF.', tooBig: 'Fișierul are peste 15 MB. Exportă un PDF mai mic sau lipește textul.',
      locked: 'PDF-ul are parolă. Salvează o copie fără parolă sau lipește textul.',
      problem: {
        'little-text': 'S-a citit foarte puțin text. Dacă CV-ul e scanat sau e o imagine, programele nu îl pot citi: exportă un PDF sau un fișier Word cu text real.',
        long: 'CV-ul e lung, cam 3 pagini sau mai mult. Pentru majoritatea joburilor, norma e una sau două pagini.',
        'no-email': 'Nu am găsit adresa de e-mail ca text simplu.', 'no-phone': 'Nu am găsit numărul de telefon ca text simplu.',
        'no-experience': 'Nu am găsit un titlu precum „Experiență”.', 'no-education': 'Nu am găsit un titlu precum „Educație”.',
        'no-skills': 'Nu am găsit un titlu precum „Competențe”.'
      }
    },
    sampleAd: 'job-contabil-ro.txt', sampleCv: 'cv-ro.txt'
  }
};
