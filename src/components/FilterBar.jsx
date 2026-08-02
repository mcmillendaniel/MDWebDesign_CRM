import { PIPELINE_STAGES, UNSCANNED_BUILD_TYPE } from '../shared/constants.js';

const field = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-sky-500 focus:outline-none';

// Filter set: Pipeline Stage, Build Type, SEO Score range, Lead Score,
// Last Activity Date. Add new fields here + in server LIST_FILTERS.
// `buildTypes` is { values, unscanned } from the API — only the build types
// actually present in the database are offered.
export default function FilterBar({ filters, onChange, buildTypes }) {
  const set = (key) => (e) => onChange({ ...filters, [key]: e.target.value });
  const active = Object.values(filters).some((v) => v !== '');

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-3">
      <label className="text-xs text-slate-500">
        Stage
        <select className={`${field} mt-1 block`} value={filters.stage} onChange={set('stage')}>
          <option value="">All stages</option>
          {PIPELINE_STAGES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="text-xs text-slate-500">
        Build type
        {/* Capped so the longest platform name doesn't stretch the filter bar. */}
        <select
          className={`${field} mt-1 block max-w-[14rem]`}
          value={filters.buildType}
          onChange={set('buildType')}
        >
          <option value="">All build types</option>
          {(buildTypes?.values ?? []).map((b) => (
            <option key={b}>{b}</option>
          ))}
          {buildTypes?.unscanned > 0 && (
            <option value={UNSCANNED_BUILD_TYPE}>Not scanned yet ({buildTypes.unscanned})</option>
          )}
        </select>
      </label>
      <label className="text-xs text-slate-500">
        SEO score
        <div className="mt-1 flex items-center gap-1">
          <input type="number" min="0" max="100" placeholder="min" className={`${field} w-20`} value={filters.seoMin} onChange={set('seoMin')} />
          <span>–</span>
          <input type="number" min="0" max="100" placeholder="max" className={`${field} w-20`} value={filters.seoMax} onChange={set('seoMax')} />
        </div>
      </label>
      <label className="text-xs text-slate-500">
        Lead score
        <select className={`${field} mt-1 block`} value={filters.leadScore} onChange={set('leadScore')}>
          <option value="">Any</option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs text-slate-500">
        Last activity
        <div className="mt-1 flex items-center gap-1">
          <input type="date" className={field} value={filters.activityFrom} onChange={set('activityFrom')} />
          <span>–</span>
          <input type="date" className={field} value={filters.activityTo} onChange={set('activityTo')} />
        </div>
      </label>
      {active && (
        <button
          className="mb-0.5 text-xs font-medium text-sky-600 hover:underline"
          // Derived from the current keys so a new filter can't be missed here.
          onClick={() => onChange(Object.fromEntries(Object.keys(filters).map((k) => [k, ''])))}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
