/** The CV and job ad page. All the work happens here in the browser; nothing is sent. */
(() => {
  const { compare, checkLetter, cleanText, checkCvHealth } = window.JobTrail;
  const words = JSON.parse(document.getElementById('words').textContent);
  const ui = words.ui;
  const root = new URL('.', document.currentScript.src).href;
  const $ = (id) => document.getElementById(id);
  const say = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);

  /** el('li', {class: 'x'}, 'text', child): text always goes in as text, never as HTML. */
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) k === 'onclick' ? node.addEventListener('click', v) : node.setAttribute(k, v);
    node.append(...children);
    return node;
  }

  let ignore = [], extra = [], marksOn = true;

  function showMarks(ad, marks, hasCv) {
    const box = $('marked');
    box.replaceChildren();
    let at = 0;
    for (const m of marks) {
      box.append(ad.slice(at, m.start), el('mark', hasCv ? { class: m.inCv ? 'yes' : 'no' } : {}, ad.slice(m.start, m.end)));
      at = m.end;
    }
    box.append(ad.slice(at));
  }

  function nameList(title, skills, spelling) {
    const items = skills.map((s) => {
      const name = spelling.get(s.label) || s.label;
      const li = el('li', {}, el('span', { class: s.inCv ? 'yes' : 'no' }, name));
      if (s.guess) li.append(el('span', { class: 'guess' }, ui.guess));
      const text = say(ui.remove, { name });
      li.append(el('button', { type: 'button', 'aria-label': text, title: text, onclick: () => {
        if (s.added) extra = extra.filter((x) => x !== s.label); else ignore.push(s.label);
        update();
        $('verdict').scrollIntoView({ block: 'nearest' });
      } }, '×'));
      return li;
    });
    return el('section', {}, el('h3', {}, title), el('ul', { class: 'names' }, ...items));
  }

  function bullets(title, items, key) {
    return el('section', {}, el('h3', {}, title), el('ul', {}, ...items.map((x) => el('li', {}, key ? key[x] : x))));
  }

  function update() {
    const ad = $('ad').value, cv = $('cv').value;
    const hasAd = ad.trim() !== '', hasCv = cv.trim() !== '';
    const r = compare(ad, cv, { ignore, extra });
    const spelling = new Map();
    for (const m of r.marks) if (!spelling.has(m.label)) spelling.set(m.label, ad.slice(m.start, m.end).replace(/\s+/g, ' '));

    const marked = hasAd && marksOn;
    $('marked').hidden = !marked;
    $('ad').hidden = marked;
    $('ad-hint').hidden = marked;
    $('toggle').hidden = !hasAd;
    $('toggle').textContent = marked ? words.edit : words.marks;
    if (marked) showMarks(ad, r.marks, hasCv);

    const have = r.skills.filter((s) => s.inCv), miss = r.skills.filter((s) => !s.inCv);
    const n = have.length, total = r.skills.length;
    $('verdict').textContent = !hasAd ? ui.noAd : !total ? ui.none : !hasCv ? say(ui.noCv, { total }) : say(miss.length ? ui.ofSkills : ui.all, { n, total });
    $('add').hidden = !hasAd;
    const lists = [];
    if (hasAd && hasCv) {
      const must = miss.filter((s) => s.must), nice = miss.filter((s) => !s.must);
      if (must.length) lists.push(nameList(`${ui.missing}: ${ui.required.toLowerCase()}`, must, spelling));
      if (nice.length) lists.push(nameList(`${ui.missing}: ${ui.nice.toLowerCase()}`, nice, spelling));
      if (have.length) lists.push(nameList(ui.found, have, spelling));
    } else if (total) {
      lists.push(nameList(words.adTitle, r.skills, spelling));
    }
    $('details').replaceChildren(...lists);

    const checks = [];
    if (hasCv) {
      if (hasAd && r.adYears.length) {
        const own = r.cvYears.length ? r.cvYears.map((y) => `${ui.cvSays}: ${say(ui.quote, y)}`) : [ui.cvNoYears];
        checks.push(bullets(ui.years, [...r.adYears.map((y) => `${ui.adSays}: ${say(ui.quote, y)}`), ...own]));
      }
      const { problems } = checkCvHealth(cv);
      checks.push(problems.length ? bullets(ui.problems, problems, ui.problem) : el('p', {}, ui.noProblems));
    }
    $('checks').replaceChildren(...checks);
    updateLetter();
  }

  function updateLetter() {
    const letter = $('letter').value, cv = $('cv').value;
    const out = [];
    if (letter.trim() && cv.trim()) {
      const r = checkLetter(letter, cv);
      if (r.numbers.length) out.push(bullets(ui.letterNumbers, r.numbers));
      if (r.skills.length) out.push(bullets(ui.letterSkills, r.skills));
      if (!out.length) out.push(el('p', {}, ui.letterOk));
    }
    $('letter-result').replaceChildren(...out);
  }

  // Reading files

  async function pdfText(data) {
    const pdfjs = await import(`${root}vendor/pdf.min.js`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${root}vendor/pdf.worker.min.js`;
    const doc = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const { items } = await (await doc.getPage(i)).getTextContent();
      pages.push(items.map((x) => x.str + (x.hasEOL ? '\n' : '')).join(''));
    }
    await doc.destroy();
    return pages.join('\n');
  }

  let mammothLoaded;
  function loadMammoth() {
    mammothLoaded ??= new Promise((done, fail) => {
      const s = el('script', { src: `${root}vendor/mammoth.browser.min.js` });
      s.onload = done;
      s.onerror = fail;
      document.head.append(s);
    });
    return mammothLoaded;
  }

  function status(text, bad) {
    $('status').textContent = text;
    $('status').classList.toggle('bad', Boolean(bad));
  }

  let readNumber = 0;
  async function openFile(file) {
    if (!file) return;
    const mine = ++readNumber; // when a second file is picked while the first is still read, the second wins
    const ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
    if (ext === '.doc') return status(ui.oldDoc, true);
    if (file.size > 15 * 1024 * 1024) return status(ui.tooBig, true);
    status(say(ui.reading, { name: file.name }));
    try {
      const data = await file.arrayBuffer();
      let text;
      if (ext === '.pdf') text = await pdfText(data);
      else if (ext === '.docx') { await loadMammoth(); text = (await window.mammoth.extractRawText({ arrayBuffer: data })).value; }
      else if (ext === '.txt' || ext === '.md') text = new TextDecoder().decode(data);
      else throw new Error('unsupported');
      if (mine !== readNumber) return;
      own();
      $('cv').value = cleanText(text);
      status(say(ui.seen, { name: file.name }));
      update();
    } catch (e) {
      if (mine === readNumber) status(e && e.name === 'PasswordException' ? ui.locked : ui.badFile, true);
    }
  }

  // The example goes away as soon as the reader brings something of their own.
  let isExample = true;
  function own() {
    if (!isExample) return;
    isExample = false;
    $('example').hidden = true;
    for (const id of ['ad', 'cv', 'letter']) if ($(id).value === words.sample[id]) $(id).value = '';
    ignore = [];
    extra = [];
    update();
  }

  $('clear').addEventListener('click', () => { own(); $('ad').focus(); });
  $('toggle').addEventListener('click', () => { marksOn = !marksOn; update(); if (!marksOn) $('ad').focus(); });
  let timer;
  for (const id of ['ad', 'cv']) {
    $(id).addEventListener('input', () => {
      if (isExample) { isExample = false; $('example').hidden = true; }
      if (id === 'ad') marksOn = false; // typing in the ad keeps the text box; a paste shows the marks
      clearTimeout(timer);
      timer = setTimeout(update, 250);
    });
  }
  $('ad').addEventListener('paste', () => setTimeout(() => { marksOn = true; clearTimeout(timer); update(); }));
  $('ad').addEventListener('blur', () => { if ($('ad').value.trim()) { marksOn = true; update(); } });
  $('letter').addEventListener('input', updateLetter);
  $('file').addEventListener('change', (e) => { openFile(e.target.files[0]); e.target.value = ''; });
  $('add').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('term').value.trim();
    if (name.length > 1 && !extra.includes(name)) extra.push(name);
    $('term').value = '';
    update();
  });
  const drop = $('drop');
  for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => e.preventDefault()); // a miss must not open the file
  drop.addEventListener('dragover', () => drop.classList.add('over'));
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { drop.classList.remove('over'); openFile(e.dataTransfer.files[0]); });

  for (const id of ['ad', 'cv', 'letter']) $(id).value = words.sample[id];
  update();
})();
