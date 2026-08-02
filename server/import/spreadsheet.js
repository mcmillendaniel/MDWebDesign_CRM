// Turn an uploaded .csv/.tsv/.xlsx into { columns, rows }, and guess which
// column feeds which prospect field.
import { parseCsv } from './csv.js';
import { parseXlsx } from './xlsx.js';

// Fields a spreadsheet column can be mapped onto. `required` gates the import.
export const IMPORT_FIELDS = [
  { key: 'businessName', label: 'Prospect Name', required: true },
  { key: 'contactName', label: 'Contact Name', required: false },
  { key: 'phone', label: 'Phone', required: false },
  { key: 'email', label: 'Email', required: false },
  { key: 'url', label: 'Website URL', required: false },
];

// Header synonyms, normalized the same way incoming headers are (alnum only).
const FIELD_SYNONYMS = {
  businessName: [
    'businessname', 'business', 'companyname', 'company', 'practicename', 'practice',
    'prospectname', 'prospect', 'accountname', 'account', 'organization', 'org', 'name',
  ],
  contactName: [
    'contactname', 'contact', 'contactperson', 'ownername', 'owner', 'fullname', 'primarycontact',
  ],
  phone: [
    'phonenumber', 'phone', 'telephone', 'tel', 'mobile', 'cell', 'cellphone',
    'primaryphone', 'phone1', 'businessphone', 'contactnumber',
  ],
  email: ['emailaddress', 'email', 'e-mail', 'emailaddr', 'primaryemail', 'contactemail'],
  url: ['websiteurl', 'website', 'weburl', 'url', 'site', 'domain', 'webaddress', 'homepage', 'web'],
};

const normalizeHeader = (h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Cells wrap in spreadsheets; a name/phone/email/URL never wants that newline.
const cleanCell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

const isXlsx = (buf) =>
  buf.length > 3 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05);

/**
 * Parse an uploaded spreadsheet.
 * @param {Buffer} buf raw file bytes
 * @param {string} filename used only as a hint; content sniffing wins
 * @returns {{ format: string, columns: string[], rows: string[][] }}
 */
export function parseSpreadsheet(buf, filename = '') {
  if (!buf?.length) throw new Error('The uploaded file is empty');

  const lower = filename.toLowerCase();
  if (lower.endsWith('.xls')) {
    throw new Error('Legacy .xls files are not supported — re-save the file as .xlsx or .csv');
  }

  const format = isXlsx(buf) ? 'xlsx' : 'csv';
  const table = format === 'xlsx' ? parseXlsx(buf) : parseCsv(buf.toString('utf8'));

  if (!table.length) throw new Error('No rows found in the file');

  const [header, ...rows] = table;
  const columns = header.map((h, i) => cleanCell(h) || `Column ${i + 1}`);
  // Pad short rows so every row lines up with the header.
  const padded = rows.map((r) => Array.from({ length: columns.length }, (_, i) => cleanCell(r[i])));

  return { format, columns, rows: padded };
}

/**
 * Best-effort column -> field guess. Exact header matches win over partial ones,
 * and each column and field is used at most once.
 * @param {string[]} columns
 * @returns {Record<string, number>} field key -> column index
 */
export function suggestMapping(columns) {
  const normalized = columns.map(normalizeHeader);
  const mapping = {};
  const takenColumns = new Set();

  const claim = (field, index) => {
    mapping[field] = index;
    takenColumns.add(index);
  };

  for (const { key } of IMPORT_FIELDS) {
    const index = normalized.findIndex((h, i) => !takenColumns.has(i) && FIELD_SYNONYMS[key].includes(h));
    if (index >= 0) claim(key, index);
  }

  for (const { key } of IMPORT_FIELDS) {
    if (mapping[key] !== undefined) continue;
    const index = normalized.findIndex(
      (h, i) => !takenColumns.has(i) && h !== '' && FIELD_SYNONYMS[key].some((s) => h.includes(s)),
    );
    if (index >= 0) claim(key, index);
  }

  return mapping;
}

// --- dedupe keys -----------------------------------------------------------
// Two rows are "the same prospect" when either the name or the website matches.

export function normalizeBusinessName(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeUrlKey(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return '';
  return raw
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '');
}
