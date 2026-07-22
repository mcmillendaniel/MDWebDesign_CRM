import { useState } from 'react';
import { seoScoreClasses } from '../../utils.js';

// Lead Score (manual, business potential) and SEO Score (scan, how weak the
// current site is) side by side — they measure different things.
export default function ScorePanel({ prospect, onLeadScoreChange }) {
  const [showBreakdown, setShowBreakdown] = useState(false);
  const breakdown = prospect.seoBreakdown;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lead Score</div>
        <div className="mt-1 text-[11px] text-slate-400">Manual — business potential (1–5)</div>
        <div className="mt-2 flex items-center gap-1 text-2xl">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              title={`Set lead score to ${n}`}
              onClick={() => onLeadScoreChange(prospect.leadScore === n ? null : n)}
              className={n <= (prospect.leadScore ?? 0) ? 'text-amber-400' : 'text-slate-200 hover:text-amber-200'}
            >
              ★
            </button>
          ))}
          {prospect.leadScore == null && <span className="ml-2 text-xs text-slate-400">not set</span>}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">SEO Score</div>
        <div className="mt-1 text-[11px] text-slate-400">Scan — how weak their current site is (0–100)</div>
        <div className="mt-2 flex items-center gap-3">
          <span className={`rounded-lg px-3 py-1 text-2xl font-bold ${seoScoreClasses(prospect.seoScore)}`}>
            {prospect.seoScore ?? '—'}
          </span>
          {breakdown && (
            <button className="text-xs font-medium text-sky-600 hover:underline" onClick={() => setShowBreakdown((s) => !s)}>
              {showBreakdown ? 'Hide breakdown' : 'Why this score?'}
            </button>
          )}
        </div>
        {showBreakdown && breakdown && (
          <table className="mt-3 w-full text-xs">
            <tbody>
              {Object.entries(breakdown).map(([key, check]) => (
                <tr key={key} className="border-t border-slate-100">
                  <td className="py-1.5 pr-2">
                    <span className={check.earned === check.points ? 'text-emerald-600' : check.earned > 0 ? 'text-amber-600' : 'text-red-500'}>
                      {check.earned === check.points ? '✓' : check.earned > 0 ? '◐' : '✗'}
                    </span>{' '}
                    {check.label}
                  </td>
                  <td className="py-1.5 pr-2 text-right font-mono">{check.earned}/{check.points}</td>
                  <td className="py-1.5 text-slate-400">{check.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
