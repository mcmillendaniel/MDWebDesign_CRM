import { useState, useRef } from 'react';
import { api } from '../api.js';
import Modal, { inputCls, labelCls, btnPrimary, btnSecondary } from './Modal.jsx';

const PREVIEW_ROWS = 5;
const NONE = ''; // "don't map this field" sentinel for the column <select>

// Pull one field's value out of a raw spreadsheet row using the current mapping.
function cellFor(row, mapping, fieldKey) {
  const col = mapping[fieldKey];
  return col === undefined || col === NONE ? '' : (row[col] ?? '');
}

export default function ImportSpreadsheetModal({ onClose, onImported }) {
  const [parsed, setParsed] = useState(null); // { columns, rows, fields, format }
  const [mapping, setMapping] = useState({});
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const fileRef = useRef(null);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api.previewSpreadsheet(file);
      setParsed(data);
      setMapping(data.mapping);
      setFileName(file.name);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function handleImport() {
    setBusy(true);
    setError(null);
    try {
      const rows = parsed.rows.map((row) =>
        Object.fromEntries(parsed.fields.map((f) => [f.key, cellFor(row, mapping, f.key)])),
      );
      setResult(await api.importProspectRows(rows));
      onImported();
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const nameColumn = parsed && mapping.businessName;
  const canImport = parsed && nameColumn !== undefined && nameColumn !== NONE;

  // --- done ----------------------------------------------------------------
  if (result) {
    return (
      <Modal title="Import complete" onClose={onClose} width="max-w-lg">
        <div className="space-y-3 text-sm">
          <p>
            Added <strong>{result.imported}</strong>{' '}
            {result.imported === 1 ? 'prospect' : 'prospects'} from {fileName}.
          </p>
          {(result.skippedDuplicates > 0 || result.skippedInvalid > 0) && (
            <p className="text-slate-600">
              Skipped {result.skippedDuplicates} duplicate
              {result.skippedDuplicates === 1 ? '' : 's'}
              {result.skippedInvalid > 0 && ` and ${result.skippedInvalid} row${
                result.skippedInvalid === 1 ? '' : 's'
              } with no prospect name`}
              .
            </p>
          )}
          {result.skipped?.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-md border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-2 py-1 text-left font-medium">Row</th>
                    <th className="px-2 py-1 text-left font-medium">Prospect Name</th>
                    <th className="px-2 py-1 text-left font-medium">Skipped because</th>
                  </tr>
                </thead>
                <tbody>
                  {result.skipped.map((s) => (
                    <tr key={s.index} className="border-t border-slate-100">
                      {/* +2: the spreadsheet's header row plus 1-based numbering */}
                      <td className="px-2 py-1 text-slate-500">{s.index + 2}</td>
                      <td className="px-2 py-1">{s.businessName || <em className="text-slate-400">blank</em>}</td>
                      <td className="px-2 py-1 text-slate-600">{s.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="flex justify-end pt-1">
            <button className={btnPrimary} onClick={onClose}>Done</button>
          </div>
        </div>
      </Modal>
    );
  }

  // --- pick a file ---------------------------------------------------------
  if (!parsed) {
    return (
      <Modal title="Import CSV / Excel" onClose={onClose}>
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Adds prospects from a <strong>.csv</strong>, <strong>.tsv</strong>, or <strong>.xlsx</strong> file.
            Existing prospects are left alone — rows that match one already in the CRM are skipped.
          </p>
          <p className="text-xs text-slate-500">
            The first row should be your column headers. You'll map the columns on the next step.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.xlsx,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={handleFile}
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button className={btnSecondary} onClick={onClose}>Cancel</button>
            <button className={btnPrimary} disabled={busy} onClick={() => fileRef.current?.click()}>
              {busy ? 'Reading…' : 'Choose file'}
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  // --- map columns ---------------------------------------------------------
  return (
    <Modal title="Import CSV / Excel" onClose={onClose} width="max-w-3xl">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          <strong>{fileName}</strong> — {parsed.rows.length} {parsed.rows.length === 1 ? 'row' : 'rows'},{' '}
          {parsed.columns.length} {parsed.columns.length === 1 ? 'column' : 'columns'}. Check the column
          mapping below.
        </p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {parsed.fields.map((field) => (
            <div key={field.key}>
              <label className={labelCls}>
                {field.label}
                {field.required && <span className="text-red-500"> *</span>}
              </label>
              <select
                className={inputCls}
                value={mapping[field.key] ?? NONE}
                onChange={(e) =>
                  setMapping((m) => ({
                    ...m,
                    [field.key]: e.target.value === NONE ? NONE : Number(e.target.value),
                  }))
                }
              >
                <option value={NONE}>— not imported —</option>
                {parsed.columns.map((col, i) => (
                  <option key={i} value={i}>{col}</option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div>
          <p className={labelCls}>Preview (first {Math.min(PREVIEW_ROWS, parsed.rows.length)} rows)</p>
          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  {parsed.fields.map((f) => (
                    <th key={f.key} className="whitespace-nowrap px-2 py-1 text-left font-medium">{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {parsed.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    {parsed.fields.map((f) => (
                      <td key={f.key} className="max-w-48 truncate px-2 py-1">
                        {cellFor(row, mapping, f.key) || <span className="text-slate-300">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {!canImport && (
          <p className="text-sm text-amber-700">Pick the column that holds the prospect name to continue.</p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2">
          <button className={btnSecondary} onClick={() => { setParsed(null); setError(null); }}>
            Back
          </button>
          <button className={btnPrimary} disabled={busy || !canImport} onClick={handleImport}>
            {busy ? 'Importing…' : `Import ${parsed.rows.length} ${parsed.rows.length === 1 ? 'row' : 'rows'}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
