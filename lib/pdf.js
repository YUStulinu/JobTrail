/**
 * pdf.js — a plain, one-column PDF from the same blocks as docx.js, standard library only.
 *
 * It uses the PDF standard fonts (Helvetica), so nothing has to be embedded, with WinAnsi encoding
 * plus the Central European letters (Romanian ș ț ă, Polish, Czech, Hungarian, Turkish...) mapped
 * onto spare codes, and a ToUnicode map, so every word is real text that ATS software extracts
 * exactly as written. A character outside that set is written without its accent and reported in
 * `replaced`, so the caller can tell the user to send the .docx instead.
 */
const zlib = require('zlib');

// Widths of the printable ASCII characters (32..126) in 1/1000 em, from the Adobe font metrics.
const HELV = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,
  278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,
  944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,
  278,556,500,722,500,500,500,334,260,334,584];
const HELV_B = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,
  333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,
  944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,
  333,611,556,778,556,556,500,389,280,389,584];

// Windows-1252 bytes 0x80..0x9F that are not Latin-1.
const CP1252_EXTRA = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86,
  '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97,
  '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
const SPECIAL_W = { 0x95: 350, 0x96: 556, 0x97: 1000, 0x85: 1000, 0x80: 556, 0x91: 222, 0x92: 222, 0x93: 333, 0x94: 333 };

// Letters the standard fonts have (Adobe's 315-glyph Latin set) that WinAnsi has no code for.
const EXTRA_GLYPHS = {
  '\u0102': 'Abreve', '\u0103': 'abreve', '\u0104': 'Aogonek', '\u0105': 'aogonek', '\u0106': 'Cacute', '\u0107': 'cacute',
  '\u010c': 'Ccaron', '\u010d': 'ccaron', '\u010e': 'Dcaron', '\u010f': 'dcaron', '\u0110': 'Dcroat', '\u0111': 'dcroat',
  '\u0118': 'Eogonek', '\u0119': 'eogonek', '\u011a': 'Ecaron', '\u011b': 'ecaron', '\u011e': 'Gbreve', '\u011f': 'gbreve',
  '\u0130': 'Idotaccent', '\u0131': 'dotlessi', '\u0139': 'Lacute', '\u013a': 'lacute', '\u013d': 'Lcaron', '\u013e': 'lcaron',
  '\u0141': 'Lslash', '\u0142': 'lslash', '\u0143': 'Nacute', '\u0144': 'nacute', '\u0147': 'Ncaron', '\u0148': 'ncaron',
  '\u0150': 'Ohungarumlaut', '\u0151': 'ohungarumlaut', '\u0154': 'Racute', '\u0155': 'racute', '\u0158': 'Rcaron',
  '\u0159': 'rcaron', '\u015a': 'Sacute', '\u015b': 'sacute', '\u015e': 'Scedilla', '\u015f': 'scedilla', '\u0162': 'Tcommaaccent',
  '\u0163': 'tcommaaccent', '\u0164': 'Tcaron', '\u0165': 'tcaron', '\u016e': 'Uring', '\u016f': 'uring', '\u0170': 'Uhungarumlaut',
  '\u0171': 'uhungarumlaut', '\u0179': 'Zacute', '\u017a': 'zacute', '\u017b': 'Zdotaccent', '\u017c': 'zdotaccent',
  '\u0218': 'Scommaaccent', '\u0219': 'scommaaccent', '\u021a': 'Tcommaaccent', '\u021b': 'tcommaaccent'
};
// Codes a document gives to those letters: first the ones WinAnsi leaves empty, then rarely used ones.
const SPARE = [0x81, 0x8d, 0x8f, 0x90, 0x9d, 0x88, 0x98, 0x86, 0x87, 0x89, 0x83, 0x8b, 0x9b, 0x99, 0x84, 0x82, 0xa4, 0xa6,
  0xa8, 0xaa, 0xaf, 0xb4, 0xb8, 0xba, 0xbc, 0xbd, 0xbe, 0xb9, 0xb2, 0xb3];

/**
 * The encoding of one document: WinAnsi, plus a spare code for each extra letter its text uses.
 * Returns { code(ch) -> byte|null, differences: [[byte, glyph]], unicode: Map(byte -> char) }.
 */
function makeEncoding(allText) {
  const used = new Set();
  const extra = [];
  for (const ch of new Set(String(allText))) {
    const b = winAnsi(ch);
    if (b !== null) used.add(b);
    else if (EXTRA_GLYPHS[ch]) extra.push(ch);
  }
  const assigned = new Map();
  const pool = SPARE.filter((b) => !used.has(b));
  for (const ch of extra) if (pool.length) assigned.set(ch, pool.shift());
  const unicode = new Map();
  for (let b = 0x20; b <= 0xff; b++) {
    if (b === 0x7f) continue;
    const ch = b >= 0x80 && b <= 0x9f ? Object.keys(CP1252_EXTRA).find((k) => CP1252_EXTRA[k] === b) : String.fromCharCode(b);
    if (ch) unicode.set(b, ch);
  }
  for (const [ch, b] of assigned) unicode.set(b, ch);
  return {
    code: (ch) => (assigned.has(ch) ? assigned.get(ch) : winAnsi(ch)),
    differences: [...assigned].map(([ch, b]) => [b, EXTRA_GLYPHS[ch]]).sort((x, y) => x[0] - y[0]),
    unicode,
    widthBase: new Map([...assigned].map(([ch, b]) => [b, ch.normalize('NFD')[0]]))
  };
}

/** One character -> its WinAnsi byte, or null when the font cannot show it. */
function winAnsi(ch) {
  const c = ch.codePointAt(0);
  if (c >= 0x20 && c <= 0x7e) return c;
  if (c >= 0xa0 && c <= 0xff) return c;
  if (CP1252_EXTRA[ch] !== undefined) return CP1252_EXTRA[ch];
  return null;
}

let ENC = null; // the encoding of the document being written

/** Text -> bytes in the document's encoding, with the characters that had to be replaced. */
function encode(text, replaced) {
  const out = [];
  for (const ch of String(text).replace(/\s+/g, ' ')) {
    let b = ENC ? ENC.code(ch) : winAnsi(ch);
    if (b === null) {
      const base = ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
      b = base.length === 1 ? winAnsi(base) : null;
      if (b === null) b = 0x3f; // '?'
      replaced.add(ch);
    }
    out.push(b);
  }
  return out;
}

function byteWidth(b, bold) {
  if (ENC && ENC.widthBase.has(b)) {
    const base = ENC.widthBase.get(b).charCodeAt(0);
    if (base >= 32 && base <= 126) return (bold ? HELV_B : HELV)[base - 32];
    return 556;
  }
  if (b >= 32 && b <= 126) return (bold ? HELV_B : HELV)[b - 32];
  if (SPECIAL_W[b]) return SPECIAL_W[b];
  if (b >= 0xc0) {
    // Accented letters are as wide as their base letter.
    const base = String.fromCharCode(b).normalize('NFD')[0].charCodeAt(0);
    if (base >= 32 && base <= 126) return (bold ? HELV_B : HELV)[base - 32];
  }
  return 556;
}

const widthOf = (bytes, size, bold) => bytes.reduce((s, b) => s + byteWidth(b, bold), 0) * size / 1000;

function pdfString(bytes) {
  let s = '(';
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) s += '\\' + String.fromCharCode(b);
    else if (b < 32 || b > 126) s += '\\' + b.toString(8).padStart(3, '0');
    else s += String.fromCharCode(b);
  }
  return s + ')';
}

/** Splits encoded text into lines no wider than `max` points. */
function wrap(bytes, size, bold, max) {
  const words = [];
  let cur = [];
  for (const b of bytes) {
    if (b === 0x20) { if (cur.length) words.push(cur); cur = []; } else cur.push(b);
  }
  if (cur.length) words.push(cur);
  const space = byteWidth(0x20, bold) * size / 1000;
  const lines = [];
  let line = [];
  let w = 0;
  for (const word of words) {
    const ww = widthOf(word, size, bold);
    if (line.length && w + space + ww > max) { lines.push(line); line = []; w = 0; }
    if (line.length) { line.push(0x20); w += space; }
    line.push(...word);
    w += ww;
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

const STYLE = {
  name: { size: 20, font: 'F2', before: 0, after: 2 },
  headline: { size: 12, font: 'F1', before: 0, after: 2 },
  contact: { size: 9.5, font: 'F1', before: 0, after: 6 },
  heading: { size: 11.5, font: 'F2', before: 12, after: 5, rule: true, caps: true },
  entry: { size: 10.5, font: 'F2', before: 6, after: 1 },
  sub: { size: 10, font: 'F3', before: 0, after: 2 },
  para: { size: 10.5, font: 'F1', before: 0, after: 3 },
  bullet: { size: 10.5, font: 'F1', before: 0, after: 2, indent: 14 }
};

/** blocks -> { pdf: Buffer, pages, replaced: [characters written without their accent] } */
function pdfFromBlocks(blocks, options = {}) {
  const [pw, ph] = options.paper === 'letter' ? [612, 792] : [595.28, 841.89];
  const margin = 50;
  const maxW = pw - 2 * margin;
  const replaced = new Set();
  ENC = makeEncoding(blocks.map((b) => `${b.text || ''} ${b.right || ''} ${(b.text || '').toUpperCase()}`).join(' '));
  const pages = [];
  let ops = [];
  let y = ph - margin;
  const newPage = () => { pages.push(ops); ops = []; y = ph - margin; };
  const text = (x, yy, font, size, bytes) => ops.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td ${pdfString(bytes)} Tj ET`);

  blocks.forEach((b, i) => {
    const st = STYLE[b.type] || STYLE.para;
    const bold = st.font === 'F2';
    const lead = st.size * 1.25;
    const raw = st.caps ? String(b.text || '').toUpperCase() : String(b.text || '');
    const indent = st.indent || 0;
    const rightBytes = b.type === 'entry' && b.right ? encode(b.right, replaced) : null;
    const rightW = rightBytes ? widthOf(rightBytes, st.size, false) + 12 : 0;
    const lines = wrap(encode(raw, replaced), st.size, bold, maxW - indent - rightW);
    // Keep a heading or an entry with at least one following line.
    const keep = (b.type === 'heading' || b.type === 'entry' || b.type === 'sub') && i < blocks.length - 1 ? 2 * lead : 0;
    if (y - st.before - lines.length * lead - keep < margin) newPage();
    if (y < ph - margin) y -= st.before;
    lines.forEach((line, k) => {
      if (y - lead < margin) newPage();
      y -= lead;
      if (b.type === 'bullet' && k === 0) text(margin + 3, y, 'F1', st.size, [0x95]);
      text(margin + indent, y, st.font, st.size, line);
      if (k === 0 && rightBytes) text(pw - margin - widthOf(rightBytes, st.size, false), y, 'F1', st.size, rightBytes);
    });
    if (st.rule) ops.push(`0.5 0.5 0.5 RG 0.6 w ${margin} ${(y - 3).toFixed(2)} m ${pw - margin} ${(y - 3).toFixed(2)} l S 0 0 0 RG`);
    y -= st.after + (st.rule ? 3 : 0);
  });
  pages.push(ops);

  // Objects: 1 catalog, 2 pages, 3-5 fonts, 6 info, 7 ToUnicode map, then a page + content stream per page.
  const objs = [];
  const FIRST = 8;
  const kids = pages.map((_, i) => `${FIRST + 2 * i} 0 R`).join(' ');
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  const encoding = ENC.differences.length
    ? `<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [${ENC.differences.map(([b, g]) => `${b} /${g}`).join(' ')}] >>`
    : '/WinAnsiEncoding';
  const font = (name) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding ${encoding} /ToUnicode 7 0 R >>`;
  objs[3] = font('Helvetica');
  objs[4] = font('Helvetica-Bold');
  objs[5] = font('Helvetica-Oblique');
  // The document title in UTF-16, so any name shows correctly in the viewer's title bar.
  const title = Buffer.from(String(options.title || ''), 'utf16le').swap16();
  objs[6] = `<< /Title <FEFF${title.toString('hex').toUpperCase()}> /Producer (JobTrail) >>`;
  const streams = {};
  const hex = (n, w) => n.toString(16).toUpperCase().padStart(w, '0');
  const pairs = [...ENC.unicode].map(([b, ch]) => `<${hex(b, 2)}> <${Buffer.from(ch, 'utf16le').swap16().toString('hex').toUpperCase()}>`);
  let cmap = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n' +
    '/CMapName /JobTrail-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n';
  for (let i = 0; i < pairs.length; i += 100) {
    const chunk = pairs.slice(i, i + 100);
    cmap += `${chunk.length} beginbfchar\n${chunk.join('\n')}\nendbfchar\n`;
  }
  cmap += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
  streams[7] = zlib.deflateSync(Buffer.from(cmap, 'latin1'));
  pages.forEach((p, i) => {
    const pageId = FIRST + 2 * i;
    objs[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    streams[pageId + 1] = zlib.deflateSync(Buffer.from(p.join('\n'), 'latin1'));
  });
  const chunks = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
  const offsets = [];
  let pos = chunks[0].length;
  const last = FIRST - 1 + 2 * pages.length;
  for (let id = 1; id <= last; id++) {
    offsets[id] = pos;
    let buf;
    if (streams[id]) {
      buf = Buffer.concat([
        Buffer.from(`${id} 0 obj\n<< /Length ${streams[id].length} /Filter /FlateDecode >>\nstream\n`, 'latin1'),
        streams[id], Buffer.from('\nendstream\nendobj\n', 'latin1')]);
    } else {
      buf = Buffer.from(`${id} 0 obj\n${objs[id]}\nendobj\n`, 'latin1');
    }
    chunks.push(buf);
    pos += buf.length;
  }
  let xref = `xref\n0 ${last + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= last; id++) xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  xref += `trailer\n<< /Size ${last + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, 'latin1'));
  ENC = null;
  return { pdf: Buffer.concat(chunks), pages: pages.length, replaced: [...replaced] };
}

module.exports = { pdfFromBlocks };
