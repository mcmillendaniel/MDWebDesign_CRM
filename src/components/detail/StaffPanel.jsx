import { useState } from 'react';
import { inputCls } from '../Modal.jsx';

// Names + credentials only — no bios, no photos, no per-person contact info.
export default function StaffPanel({ staff, onAdd, onDelete }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', credential: '' });

  const lowConfidence = staff.find((s) => s.confidence)?.confidence;

  async function submit(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    await onAdd({ name: form.name.trim(), credential: form.credential.trim() || null });
    setForm({ name: '', credential: '' });
    setAdding(false);
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Staff</h2>
        <button className="text-xs font-medium text-sky-600 hover:underline" onClick={() => setAdding((a) => !a)}>
          {adding ? 'Cancel' : '+ Add staff'}
        </button>
      </div>

      {lowConfidence && (
        <p className="mb-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-700">
          Some entries are {lowConfidence} — verify before pitching.
        </p>
      )}

      {adding && (
        <form onSubmit={submit} className="mb-3 flex flex-wrap gap-2">
          <input className={`${inputCls} w-52`} placeholder="Dr. Jane Smith" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} autoFocus />
          <input className={`${inputCls} w-32`} placeholder="NP" value={form.credential} onChange={(e) => setForm((f) => ({ ...f, credential: e.target.value }))} />
          <button className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700">Add</button>
        </form>
      )}

      {!staff.length && <p className="text-sm text-slate-400">No staff captured yet — run a scan.</p>}

      <ul className="divide-y divide-slate-100">
        {staff.map((s) => (
          <li key={s.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="font-medium text-slate-800">{s.name}</span>
            {s.credential && <span className="text-slate-500">— {s.credential}</span>}
            {s.source === 'scan' && (
              <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] text-sky-600">scan</span>
            )}
            <button className="ml-auto text-xs text-slate-400 hover:text-red-600" onClick={() => onDelete(s.id)}>
              delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
