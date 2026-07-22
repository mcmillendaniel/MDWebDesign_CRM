import { PIPELINE_STAGES } from '../shared/constants.js';

const field = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-sky-500 focus:outline-none';

// v1 filter set (locked): Pipeline Stage, SEO Score range, Lead Score,
// Last Activity Date. Add new fields here + in server LIST_FILTERS.
export default function FilterBar({ filters, onChange }) {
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
          onClick={() => onChange({ stage: '', seoMin: '', seoMax: '', leadScore: '', activityFrom: '', activityTo: '' })}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
