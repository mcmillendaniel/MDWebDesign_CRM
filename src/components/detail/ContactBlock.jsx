import { useState } from 'react';
import { CONTACT_TYPES } from '../../shared/constants.js';
import { inputCls } from '../Modal.jsx';

const TYPE_ICONS = { name: '👤', phone: '📞', email: '✉️' };

// One flat section: all names, all phones, all emails with identifiers.
// Every scan-added row is deletable; values/labels are editable inline.
export default function ContactBlock({ contacts, onAdd, onUpdate, onDelete }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ type: 'name', value: '', label: '' });
  const [editingId, setEditingId] = useState(null);
  const [edit, setEdit] = useState({ value: '', label: '' });

  async function submitAdd(e) {
    e.preventDefault();
    if (!form.value.trim()) return;
    await onAdd({ type: form.type, value: form.value.trim(), label: form.label.trim() || null });
    setForm({ type: 'name', value: '', label: '' });
    setAdding(false);
  }

  async function submitEdit(id) {
    await onUpdate(id, { value: edit.value, label: edit.label || null });
    setEditingId(null);
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Contact Info</h2>
        <button className="text-xs font-medium text-sky-600 hover:underline" onClick={() => setAdding((a) => !a)}>
          {adding ? 'Cancel' : '+ Add contact'}
        </button>
      </div>

      {adding && (
        <form onSubmit={submitAdd} className="mb-3 flex flex-wrap items-center gap-2">
          <select
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm"
            value={form.type}
            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
          >
            {CONTACT_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            className={`${inputCls} w-56`}
            placeholder={form.type === 'phone' ? '(919) 555-1234' : form.type === 'email' ? 'owner@spa.com' : 'Jane Smith'}
            value={form.value}
            onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
            autoFocus
          />
          <input
            className={`${inputCls} w-40`}
            placeholder="Label (e.g. Owner)"
            value={form.label}
            onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
          />
          <button className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700">
            Add
          </button>
        </form>
      )}

      {!contacts.length && <p className="text-sm text-slate-400">No contact info yet.</p>}

      <ul className="divide-y divide-slate-100">
        {contacts.map((c) => (
          <li key={c.id} className="flex items-center gap-2 py-2 text-sm">
            <span title={c.type}>{TYPE_ICONS[c.type]}</span>
            {editingId === c.id ? (
              <>
                <input className={`${inputCls} w-52`} value={edit.value} onChange={(e) => setEdit((s) => ({ ...s, value: e.target.value }))} />
                <input className={`${inputCls} w-36`} value={edit.label} placeholder="Label" onChange={(e) => setEdit((s) => ({ ...s, label: e.target.value }))} />
                <button className="text-xs font-medium text-sky-600" onClick={() => submitEdit(c.id)}>Save</button>
                <button className="text-xs text-slate-400" onClick={() => setEditingId(null)}>Cancel</button>
              </>
            ) : (
              <>
                {c.type === 'phone' ? (
                  <a href={`tel:${c.value}`} className="font-medium text-slate-800 hover:text-sky-600">{c.value}</a>
                ) : c.type === 'email' ? (
                  <a href={`mailto:${c.value}`} className="font-medium text-slate-800 hover:text-sky-600">{c.value}</a>
                ) : (
                  <span className="font-medium text-slate-800">{c.value}</span>
                )}
                {c.label && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">{c.label}</span>}
                {c.source === 'scan' && (
                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] text-sky-600" title="Found by the site scan">
                    scan
                  </span>
                )}
                <span className="ml-auto flex gap-2">
                  <button
                    className="text-xs text-slate-400 hover:text-sky-600"
                    onClick={() => {
                      setEditingId(c.id);
                      setEdit({ value: c.value, label: c.label ?? '' });
                    }}
                  >
                    edit
                  </button>
                  <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => onDelete(c.id)}>
                    delete
                  </button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
