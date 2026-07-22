export function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

// Local datetime string for <input type="datetime-local"> defaulting to now.
export function toLocalInputValue(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Low SEO score = weak site = good prospect, so low scores show "hot" colors.
export function seoScoreClasses(score) {
  if (score == null) return 'bg-slate-200 text-slate-500';
  if (score < 40) return 'bg-red-100 text-red-700';
  if (score < 70) return 'bg-amber-100 text-amber-700';
  return 'bg-emerald-100 text-emerald-700';
}
