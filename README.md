# JobTrail

> **Use it from your AI agent.** The [Resume Tailor, ATS Resume Checker & Cover Letter Writer](https://agensi.io/skills/resume-tailor-ats-resume-checker-cover-letter-writer) skill on Agensi teaches Claude Code, Codex, Cursor and other agents to run it for you. Also on [Payhip](https://payhip.com/b/GAl5X), [Gumroad](https://iustinprodan.gumroad.com/l/pufwga) and [AgentAlley](https://agentalley.io/item/?slug=jobtrail-cv-match-and-cover-letters-with-checked-claims).

> **Try it free first.** [JobTrail Lite](https://agensi.io/skills/free-cv-match-cover-letter-ats-keywords-from-job-ad) is a free, instructions-only version: paste your input and your agent does the core job, nothing to install. Also on [Payhip](https://payhip.com/b/tGZV9), [Gumroad](https://iustinprodan.gumroad.com/l/jobtrail-lite) and [AgentAlley](https://agentalley.io/item/?slug=jobtrail-lite-free-cv-vs-job-ad-and-cover-letter).

A job application tracker for people actually job hunting. Track every application on a Kanban board, see exactly how your CV matches each job ad — keyword by keyword, the way an applicant tracking system (ATS) reads it — and draft a cover letter built only from your real experience.

## Try it in the browser

**[CV and job ad checker](https://yustulinu.github.io/JobTrail/)** ([în română](https://yustulinu.github.io/JobTrail/ro/)): paste a job ad, open your CV, and the page marks every skill in the ad that your CV names and every one it leaves out. No AI, no account, and the CV is not sent anywhere. It also lists the numbers and skills in a cover letter that your CV does not have.

It compares names only. The app below reads the ad with an AI model, writes the CV and the letter, and checks them.

The page is built from `lib/` and `page/` into `docs/` with `node page/build.js`.

## What it does

**Board** — five columns: Saved, Applied, Interviewing, Offer, Rejected. Drag cards between columns or reorder them. Moving a card to Applied stamps the date and sets a follow-up reminder a week out; overdue follow-ups show up on the card and in the summary line.

**Add a job in seconds** — paste the job ad and the company, role, location, work mode and salary are filled in for you.

**Match analysis** — compares your CV with the ad, requirement by requirement:
- a match score with a breakdown of required vs. nice-to-have requirements
- the keywords missing from your CV, required ones first
- for every requirement, the exact line from your CV that covers it
- honest advice for each gap
- stronger rewrites of your own CV lines, using the ad's terminology
- a profile summary tailored to the job

**Your CV, tailored for the job** — one click gives your whole CV back as a Word (.docx) or PDF file, with the tailored summary and the stronger line rewrites put in where they pass the checks against your CV. A plain one-column layout that ATS software reads: real text, standard headings, no tables or text boxes. Nothing is added that your CV doesn't say.

**Cover letter** — pick tone, length and language, add your own reasons for wanting the job, and get a letter that leans on your verified strengths. Edit it in place, copy it, or download it as .txt, .docx or .pdf.

**CV checks** — upload several CV versions (e.g. frontend and full-stack). Each one is checked for what trips up ATS software: a scanned or image-based file, missing contact details, non-standard section headings. You can see — and fix — the exact text extracted from your file.

## Why you can trust the analysis

AI models sometimes claim things that aren't there. For a tool that shapes your job applications, that's not acceptable, so the AI's output is checked by code before you see it:

- **Every "you have this" claim is verified.** The AI must quote your CV as evidence. If neither the skill nor the quote can be found in your CV text, the requirement is downgraded and flagged — you're never told you have a skill you haven't written down. A quote counts only if every number in it is in your CV: "5 years of React" doesn't pass for "3 years of React".
- **Misses are corrected too.** If the AI says a keyword is missing but it's literally in your CV, it's marked as covered.
- **The score is computed by a fixed formula**, not written by the AI: required items weigh 3×, nice-to-haves 1×, partial coverage counts half. Same CV + same ad → same number.
- **Invented numbers are flagged.** Any figure in the tailored summary or cover letter that doesn't appear in your CV (or your notes) is highlighted for you to check.
- **Rewrites can only rework lines that exist.** A suggested rewrite whose "original" isn't in your CV is discarded.
- **Nothing is final until you approve it.** On the command line the tailored CV and the cover letter are checked first and shown to you with every changed line; the Word and PDF files are written only with the approval code of that exact text, so an edit after your yes needs a new yes.
- **The tailored CV adds nothing.** A rewrite goes into the file only if its numbers are the numbers of the line it rewrites, every tool or acronym it names is in your CV, and it doesn't turn "worked with" into "led" or "managed". The rest stays as you wrote it.
- Matching handles Romanian diacritics (experiență = experienta) and technical names (C++, C#, .NET, Node.js, CI/CD), and won't mistake "Java" for "JavaScript".

The score estimates keyword coverage. Real ATS systems and recruiters each weigh things their own way — use it to spot gaps, not as a verdict.

## From an AI agent, without an API key

An AI agent (Claude Code, Codex, Cursor and others) can compare a CV with a job ad and write a
cover letter itself. What it cannot guarantee is that it didn't overstate something. `jobtrail`
runs the app's checks on the agent's work, with no API key and nothing sent anywhere.

```bash
node bin/jobtrail.js cv my-cv.pdf                    # what an ATS reads from the file, and what trips it up
node bin/jobtrail.js schema                          # the analysis format the agent fills in
node bin/jobtrail.js match --cv my-cv.pdf --analysis analysis.json --job ad.txt
node bin/jobtrail.js letter --cv my-cv.pdf --letter letter.txt --notes notes.txt --analysis analysis.json --out letter.docx
node bin/jobtrail.js resume --cv my-cv.pdf --plan resume.json --analysis analysis.json --job ad.txt \
  --out cv-tailored.docx --pdf cv-tailored.pdf --md cv-tailored.md
# nothing is written yet: show the user approval.text and approval.changedFromCv, then after their yes
node bin/jobtrail.js resume ... --approve <approval.code>
```

**Approve before final.** `resume` and `letter --out` write no file on the first run. A check that
passes answers with `approval`: the full text, the lines that differ from the CV (`changedFromCv`)
and a `code`, the first 10 hex digits of the text's SHA-256. The files are written only when the same
command is run again with `--approve <code>`; if the text changed after the user approved it, the code
no longer matches and nothing is written.

- **`match`** applies the checks above to the agent's analysis:
  - a claim whose quote is not in the CV is downgraded;
  - a "missing" keyword that is in the CV becomes a match;
  - a rewrite of a line that is not there is dropped;
  - the score comes from the fixed formula.

  It also lists, under `checks`, every change it made, and any requirement not worded as in the
  ad, since ATS software matches the ad's literal keywords. `keywordPlan` sorts every keyword
  the CV does not fully show into `rephrase` (a related CV line exists, quoted), `ask` (required,
  not shown: add only if the user confirms it) or `leave_out` (preferred, not shown).
- **`letter`** flags every number in a cover letter that is not in the CV or the candidate's notes.
  Given the analysis, it also flags every requirement the letter names that the CV does not
  show. With `--out`, it writes the letter as .docx or .pdf, only once nothing is flagged.
- **`resume`** checks a complete tailored CV that the agent writes as `resume.json` (reordered,
  shortened, reworded toward the ad) line by line against the original, and writes it as Word,
  PDF and Markdown only when nothing is left to fix:
  - names, employers, titles, dates, schools and contact details must be in the CV as written;
  - every bullet names the CV line it rewrites and may use only that line's numbers;
  - every skill, tool and acronym must be in the CV, and so must a word borrowed from the ad;
  - "led", "managed", "senior" and the like only where the original says so;
  - nothing from the candidate's `neverClaim` list.

  It also reports which of the ad's keywords the CV has but the tailored version dropped, and
  which achievements were left out. The Word file is read back after writing: its text must be
  the text that was checked. The PDF uses real text (standard fonts, with Romanian, Polish,
  Czech, Hungarian and Turkish letters), so ATS software extracts it exactly. Without `--plan`,
  `resume` writes the CV with the analysis's checked rewrites applied, like the app.

A quoted line counts as evidence only if every number in it is in the CV: "5 years of React" is
not a quote of "3 years of React", however many words match.

The [releases](https://github.com/YUStulinu/JobTrail/releases) hold `jobtrail` with its
dependencies for Linux, Windows and macOS, so it needs only Node.js 18+. [samples/](samples/) has a
worked example.

The [skill for AI agents](https://agensi.io/skills/resume-tailor-ats-resume-checker-cover-letter-writer) has its
own copy of the checks (Node.js, no packages), so it also works without this app. It does more than
the commands above:
- it reads a PDF CV itself, and shows the text that a simple parser gets from it;
- it counts your years of experience from the dates in the CV, with overlapping jobs counted once;
- it ranks several job ads for one CV, and shows the missing skills that keep coming back;
- it shows each old line of the CV next to the new one before you approve, and keeps a page limit;
- it writes an interview sheet where each answer names the CV or notes lines it comes from;
- it keeps a log of your applications, with follow-up dates in a calendar file.

## Setup

1. Install [Node.js](https://nodejs.org/) 18 or newer.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create your config file:
   ```bash
   cp .env.example .env
   ```
   (on Windows cmd: `copy .env.example .env`)
4. Put your Anthropic API key in `.env`:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
   Get one at [console.anthropic.com](https://console.anthropic.com/) → API Keys. The board works without a key; only the AI features need it.
5. Start it:
   ```bash
   npm start
   ```
6. Open [http://localhost:3005](http://localhost:3005).

## A typical workflow

1. **CVs & backup** → upload your CV. Look at the checks; if the extracted text looks wrong, click *Check extracted text* and fix it.
2. **Add job** (or press `N`) → paste the ad → *Fill in details from the ad* → *Add to board*.
3. The job opens on **Match analysis** → *Analyze match*. Add the missing keywords that are true for you, and use the rewrites and summary to tailor your CV.
4. **Cover letter** → add a line or two about why you want this job → *Write cover letter* → read, edit, copy.
5. After you apply, drag the card to **Applied**. Follow-ups are tracked from there.

If you edit your CV or the job ad later, the analysis is marked out of date so you know to re-run it.

## Your data stays on your computer

- Everything is stored in `data/db.json` next to the app. Nothing is uploaded anywhere except the text sent to the Anthropic API when you run an AI feature.
- The server only listens on `127.0.0.1`, so other devices on your network can't open it.
- `data/` and `.env` are in `.gitignore`, so your CVs and API key never end up on GitHub.
- Use *Download backup* in the CVs tab now and then. *Restore from backup* merges a backup back in.

## Costs

The AI features call the Anthropic API, which is billed per use: auto-fill is a small call, a match analysis or a cover letter sends your CV plus the job ad. Results are saved, so opening a job again costs nothing — you only pay when you click Analyze or Write. Check current pricing in the Anthropic console, and consider setting a monthly spend limit there.

## Project structure

```
jobtrail/
├── server.js            # Express server and REST API
├── lib/
│   ├── ai.js            # the three Claude calls and their prompts
│   ├── scoring.js       # verifies the AI's claims and computes the score
│   ├── text.js          # diacritics-aware matching, evidence and number checks
│   ├── parse.js         # PDF / DOCX / TXT extraction and ATS file checks
│   ├── check.js         # the command line's match and cover-letter checks
│   ├── resume.js        # the tailored CV: line-by-line checks against the original
│   ├── docx.js          # Word export (standard library only)
│   ├── pdf.js           # PDF export with real, extractable text (standard library only)
│   ├── zip.js           # ZIP writer for the .docx
│   └── store.js         # JSON storage with atomic, serialized writes
├── public/
│   ├── index.html
│   ├── style.css
│   └── js/
│       ├── main.js      # startup, views, stats, add-job dialog
│       ├── board.js     # Kanban board and drag & drop
│       ├── drawer.js    # job panel: details, analysis, cover letter
│       ├── cvs.js       # CV versions and backup
│       ├── state.js     # client-side state with subscriptions
│       ├── api.js       # REST client
│       └── util.js      # helpers
├── bin/
│   └── jobtrail.js      # the checks on the command line, for AI agents
├── samples/             # a CV, a job ad, an agent's analysis and a cover letter, with mistakes
├── test/
│   ├── scoring.test.js  # tests for matching and scoring
│   ├── check.test.js    # tests for the command line's checks, on the samples
│   ├── resume.test.js   # the tailored CV, the Word and PDF files, on the samples
│   ├── approve.test.js  # no file is written before the user approves that exact text
│   └── parse-store.test.js
├── .env.example
└── package.json
```

No front-end framework or build step: plain ES modules, native HTML5 drag and drop, native `<dialog>` elements.

## Tests

```bash
npm test
```

Covers term matching (punctuation, word boundaries, diacritics), evidence verification (a quote with a changed number is rejected), number checks, the AI-correction rules, the scoring formula, the command line's checks on the samples, including reading the PDF CV, and the tailored CV: an honest plan passes and is written, an overstated one is stopped with each claim named, the Word file reads back as checked, and the PDF's text (Romanian letters included) extracts exactly.

The release ([.github/workflows/release.yml](.github/workflows/release.yml)) packs `jobtrail` with its dependencies for Linux, Windows and macOS. It then checks each unpacked archive on the samples, outside the repository.

## Limits

- Drag and drop needs a mouse or trackpad. On a phone, open a card and change its column from the menu at the top of the panel.
- Very designed CVs (multiple columns, text in graphics) may extract in a jumbled order. Check the extracted text — if it's jumbled for this app, it's jumbled for an ATS too.
- Old `.doc` files aren't supported; save as `.docx` or PDF.
- Job links are stored, not fetched: job sites block automated reading, so paste the ad's text.

## License

MIT ([LICENSE](LICENSE)).

---

[Commit history](https://github.com/YUStulinu/JobTrail/commits/main/) · [Contributors](https://github.com/YUStulinu/JobTrail/graphs/contributors)
