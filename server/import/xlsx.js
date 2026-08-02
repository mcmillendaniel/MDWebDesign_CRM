// Read the first worksheet of an .xlsx into rows of plain strings.
// Deliberately narrow: prospect imports are text columns (name, phone, email,
// URL), so cell styling, dates, and multi-sheet workbooks aren't interpreted.
import { readZipEntries } from './zip.js';

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(s) {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X'
        ? parseInt(code.slice(2), 16)
        : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return XML_ENTITIES[code] ?? match;
  });
}

// "BC12" -> 54 (zero-based column index); the row number is ignored.
function columnIndex(ref) {
  let n = 0;
  for (const ch of ref) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) break; // hit the row digits
    n = n * 26 + (code - 64);
  }
  return n - 1;
}

// Concatenate every <t> in a fragment — rich-text runs split a single string
// across multiple <r><t> children.
function textOf(xml) {
  let out = '';
  for (const m of xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) out += decodeXml(m[1]);
  return out;
}

function readSharedStrings(entries) {
  const part = entries.get('xl/sharedStrings.xml');
  if (!part) return [];
  const xml = part.toString('utf8');
  // Attributes are matched lazily so a self-closing <si/> takes the /> branch
  // instead of running on to the *next* element's closing tag.
  return [...xml.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) =>
    m[1] ? textOf(m[1]) : '',
  );
}

// Follow workbook.xml -> rels to find the *first* sheet as ordered in the file,
// which is not reliably xl/worksheets/sheet1.xml.
function firstSheetPath(entries) {
  const workbook = entries.get('xl/workbook.xml')?.toString('utf8');
  const rels = entries.get('xl/_rels/workbook.xml.rels')?.toString('utf8');

  if (workbook && rels) {
    const sheet = workbook.match(/<sheet\b[^>]*\/?>/);
    const rid = sheet?.[0].match(/r:id="([^"]+)"/)?.[1];
    if (rid) {
      const rel = rels.match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*>`))?.[0];
      const target = rel?.match(/Target="([^"]+)"/)?.[1];
      if (target) {
        const normalized = decodeXml(target).replace(/^\/?(xl\/)?/, '');
        if (entries.has(`xl/${normalized}`)) return `xl/${normalized}`;
      }
    }
  }

  const fallback = [...entries.keys()]
    .filter((k) => k.startsWith('xl/worksheets/') && k.endsWith('.xml'))
    .sort();
  return fallback[0];
}

/**
 * @param {Buffer} buf raw .xlsx bytes
 * @returns {string[][]} rows of trimmed cell strings, blank rows removed
 */
export function parseXlsx(buf) {
  const entries = readZipEntries(buf);
  const sheetPath = firstSheetPath(entries);
  if (!sheetPath) throw new Error('No worksheet found in the .xlsx file');

  const shared = readSharedStrings(entries);
  const xml = entries.get(sheetPath).toString('utf8');
  const rows = [];

  for (const rowMatch of xml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    if (rowMatch[1] === undefined) continue; // <row r="7"/> — an empty row
    const cells = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] ?? '';
      const ref = attrs.match(/r="([A-Z]+)/)?.[1];
      const type = attrs.match(/t="([^"]+)"/)?.[1];

      let value = '';
      if (type === 's') {
        const idx = Number(body.match(/<v>([\s\S]*?)<\/v>/)?.[1]);
        value = shared[idx] ?? '';
      } else if (type === 'inlineStr') {
        value = textOf(body);
      } else if (type === 'e') {
        value = ''; // #N/A, #REF! etc. — treat as blank rather than importing the error text
      } else {
        // Numbers, booleans, and cached formula results all live in <v>.
        const raw = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        if (raw != null) {
          const text = decodeXml(raw);
          if (type === 'b') value = text === '1' ? 'TRUE' : 'FALSE';
          else value = text;
        }
      }

      // Place by column reference so blank cells don't shift later columns left.
      const at = ref ? columnIndex(ref) : cells.length;
      while (cells.length < at) cells.push('');
      cells[at] = value.trim();
    }
    if (cells.some((c) => c !== '')) rows.push(cells);
  }

  return rows;
}
