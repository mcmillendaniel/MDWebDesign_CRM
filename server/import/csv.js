// RFC 4180-style CSV/TSV reader: quoted fields, embedded newlines, "" escapes.

const DELIMITERS = [',', '\t', ';', '|'];

// Pick the delimiter that splits the first (non-quoted) line into the most fields.
function sniffDelimiter(text) {
  const firstLine = text.slice(0, text.search(/\r?\n/) === -1 ? text.length : text.search(/\r?\n/));
  let best = ',';
  let bestCount = 0;
  for (const d of DELIMITERS) {
    let count = 0;
    let quoted = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') quoted = !quoted;
      else if (ch === d && !quoted) count++;
    }
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

/**
 * @param {string} text
 * @param {string} [delimiter] auto-detected when omitted
 * @returns {string[][]} rows of trimmed cell strings
 */
export function parseCsv(text, delimiter) {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // strip BOM
  const d = delimiter ?? sniffDelimiter(body);

  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  const endField = () => {
    row.push(field.trim());
    field = '';
  };
  const endRow = () => {
    endField();
    // Drop rows that are entirely empty (trailing newlines, blank separators).
    if (row.some((c) => c !== '')) rows.push(row);
    row = [];
  };

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];

    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') quoted = true;
    else if (ch === d) endField();
    else if (ch === '\r') {
      if (body[i + 1] === '\n') i++;
      endRow();
    } else if (ch === '\n') endRow();
    else field += ch;
  }
  if (field !== '' || row.length) endRow();

  return rows;
}
