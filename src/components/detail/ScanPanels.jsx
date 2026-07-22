import { useState } from 'react';
import { formatDate } from '../../utils.js';

// Scan output: build type, site age (both estimates), view-source metadata.
export default function ScanPanels({ prospect }) {
  const [showMeta, setShowMeta] = useState(false);
  const meta = prospect.viewSourceMeta;
  const age = prospect.siteAge;

  if (!prospect.buildType && !age && !meta) return null;

  const isCustom = prospect.buildType === 'Custom / hand-built';

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Build Type</div>
          <div className={`mt-2 inline-block rounded-md px-2.5 py-1 text-sm font-semibold ${
            isCustom ? 'bg-violet-100 text-violet-700' : 'bg-slate-100 text-slate-700'
          }`}>
            {prospect.buildType ?? '—'}
          </div>
          {isCustom && (
            <p className="mt-2 text-xs text-slate-500">
              No builder fingerprint found — this prospect likely paid for a real build.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Site Age <span className="font-normal normal-case text-slate-400">(both are estimates)</span>
          </div>
          <dl className="mt-2 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Domain registered</dt>
              <dd className="font-medium">{age?.domainRegistered ? formatDate(age.domainRegistered) : 'unavailable'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">First Wayback snapshot</dt>
              <dd className="font-medium">{age?.firstWaybackSnapshot ? formatDate(age.firstWaybackSnapshot) : 'unavailable'}</dd>
            </div>
          </dl>
        </div>
      </div>

      {meta && (
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <button
            className="flex w-full items-center justify-between text-left"
            onClick={() => setShowMeta((s) => !s)}
          >
            <span className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              View Source / Metadata
            </span>
            <span className="text-slate-400">{showMeta ? '▲' : '▼'}</span>
          </button>
          {showMeta && (
            <dl className="mt-3 space-y-2 text-sm">
              <MetaRow label="Title" value={meta.title} />
              <MetaRow label="Meta description" value={meta.metaDescription} />
              <MetaRow label="Canonical" value={meta.canonical} />
              <MetaRow label={`H1 (${meta.h1Count})`} value={meta.h1s?.join(' · ')} />
              <MetaRow label="Viewport" value={meta.viewport} />
              <MetaRow
                label="Schema / JSON-LD"
                value={meta.schemaPresent ? meta.schemaTypes.join(', ') : 'none'}
              />
              <MetaRow label="HTTPS" value={meta.https ? 'yes' : 'no'} />
              <MetaRow
                label="Alt-text coverage"
                value={meta.altCoverage != null ? `${meta.altCoverage}%` : 'no images'}
              />
              <MetaRow label="Generator" value={meta.generator} />
              {Object.entries(meta.ogTags ?? {}).map(([k, v]) => (
                <MetaRow key={k} label={k} value={v} />
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

function MetaRow({ label, value }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-2 border-b border-slate-100 pb-1.5 last:border-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="break-words font-mono text-xs text-slate-700">{value || <span className="text-slate-300">missing</span>}</dd>
    </div>
  );
}
