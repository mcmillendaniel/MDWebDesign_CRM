import { useState, useEffect } from 'react';
import { btnPrimary } from '../Modal.jsx';
import { formatDateTime } from '../../utils.js';

// URL + scan control at the top of the prospect page. Prominent when the
// prospect has never been scanned; compact "Rescan" once it has.
export default function ScanBox({ prospect, scanning, scanInfo, onScan }) {
  const [url, setUrl] = useState(prospect.url ?? '');
  useEffect(() => setUrl(prospect.url ?? ''), [prospect.url]);

  const neverScanned = prospect.seoScore == null;

  return (
    <div
      className={`rounded-lg border p-4 ${
        neverScanned ? 'border-sky-300 bg-sky-50' : 'border-slate-200 bg-white'
      }`}
    >
      {neverScanned && (
        <p className="mb-2 text-sm font-medium text-sky-800">
          This prospect hasn’t been scanned yet — paste their website URL and run a scan to auto-populate
          platform, SEO score, staff, and contact info.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://prospect-website.com"
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
          disabled={scanning}
        />
        <button className={btnPrimary} disabled={scanning || !url.trim()} onClick={() => onScan(url.trim())}>
          {scanning ? 'Scanning…' : neverScanned ? 'Run Scan' : 'Rescan'}
        </button>
      </div>
      {scanning && (
        <p className="mt-2 animate-pulse text-sm text-slate-500">
          Rendering site, fingerprinting platform, scoring SEO, extracting staff &amp; contacts… this can take
          30–60 seconds.
        </p>
      )}
      {!scanning && scanInfo && (
        <div className="mt-2 space-y-1 text-xs text-slate-500">
          <p>
            Scan finished {formatDateTime(scanInfo.scannedAt)} — added {scanInfo.addedContacts} contact
            {scanInfo.addedContacts === 1 ? '' : 's'}, {scanInfo.addedStaff} staff member
            {scanInfo.addedStaff === 1 ? '' : 's'}.
          </p>
          {scanInfo.warnings?.map((w, i) => (
            <p key={i} className="text-amber-600">⚠ {w}</p>
          ))}
        </div>
      )}
    </div>
  );
}
