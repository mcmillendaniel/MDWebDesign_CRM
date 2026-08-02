import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDate, seoScoreClasses } from '../utils.js';

const COLUMNS = [
  { key: 'businessName', label: 'Business Name' },
  { key: 'contactName', label: 'Contact Name' },
  { key: 'buildType', label: 'Build Type' },
  { key: 'seoScore', label: 'SEO Score' },
  { key: 'leadScore', label: 'Lead Score' },
  { key: 'pipelineStage', label: 'Pipeline Stage' },
  { key: 'lastActivityAt', label: 'Last Activity' },
];

export default function ProspectTable({ prospects }) {
  const navigate = useNavigate();
  const [sort, setSort] = useState({ key: 'businessName', dir: 1 });

  const sorted = useMemo(() => {
    const rows = [...prospects];
    rows.sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      if (av == null && bv == null) return 0;
      if (av == null) return 1; // nulls last regardless of direction
      if (bv == null) return -1;
      const cmp = typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv));
      return cmp * sort.dir;
    });
    return rows;
  }, [prospects, sort]);

  const toggleSort = (key) =>
    setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: 1 }));

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.key} className="px-4 py-3">
                <button className="flex items-center gap-1 hover:text-slate-800" onClick={() => toggleSort(c.key)}>
                  {c.label}
                  {sort.key === c.key && <span>{sort.dir === 1 ? '▲' : '▼'}</span>}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((p) => (
            <tr
              key={p.id}
              onClick={() => navigate(`/prospect/${p.id}`)}
              className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-sky-50"
            >
              <td className="px-4 py-3 font-medium text-slate-800">
                {p.businessName}
                {p.nameAlert && <span title={p.nameAlert.message} className="ml-1 text-amber-500">⚠</span>}
              </td>
              <td className="px-4 py-3 text-slate-600">{p.contactName || '—'}</td>
              <td className="px-4 py-3">
                {p.buildType ? (
                  // "Custom / hand-built" is the high-value signal — same violet
                  // highlight the prospect detail page uses.
                  <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${
                    p.buildType === 'Custom / hand-built'
                      ? 'bg-violet-100 text-violet-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {p.buildType}
                  </span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="px-4 py-3">
                {p.seoScore != null ? (
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${seoScoreClasses(p.seoScore)}`}>
                    {p.seoScore}
                  </span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="px-4 py-3">
                {p.leadScore != null ? (
                  <span className="text-amber-500">{'★'.repeat(p.leadScore)}<span className="text-slate-300">{'★'.repeat(5 - p.leadScore)}</span></span>
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="px-4 py-3 text-slate-600">{p.pipelineStage}</td>
              <td className="px-4 py-3 text-slate-600">{formatDate(p.lastActivityAt)}</td>
            </tr>
          ))}
          {!sorted.length && (
            <tr>
              <td colSpan={COLUMNS.length} className="px-4 py-10 text-center text-slate-400">
                No prospects yet — click “Add Prospect” to get started.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
