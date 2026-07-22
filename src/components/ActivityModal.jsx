import { useState } from 'react';
import { ACTIVITY_METHODS, CALL_RESULTS } from '../shared/constants.js';
import Modal, { inputCls, labelCls, btnPrimary, btnSecondary } from './Modal.jsx';
import { toLocalInputValue } from '../utils.js';

const METHOD_LABELS = { call: 'Call', text: 'Text', dm: 'DM', email: 'Email' };

// Used for both "Add Activity" and editing an existing entry.
export default function ActivityModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(() => ({
    method: initial?.method ?? 'call',
    timestamp: initial?.timestamp ? toLocalInputValue(new Date(initial.timestamp)) : toLocalInputValue(),
    result: initial?.result ?? '',
    notes: initial?.notes ?? '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({
        method: form.method,
        timestamp: new Date(form.timestamp).toISOString(),
        result: form.method === 'call' && form.result ? form.result : null,
        notes: form.notes.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit Activity' : 'Add Activity'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className={labelCls}>Method</label>
          <div className="flex gap-2">
            {ACTIVITY_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setForm((f) => ({ ...f, method: m }))}
                className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium ${
                  form.method === m
                    ? 'border-sky-600 bg-sky-50 text-sky-700'
                    : 'border-slate-300 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {METHOD_LABELS[m]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={labelCls}>Timestamp</label>
          <input
            type="datetime-local"
            className={inputCls}
            value={form.timestamp}
            onChange={(e) => setForm((f) => ({ ...f, timestamp: e.target.value }))}
          />
        </div>
        {form.method === 'call' && (
          <div>
            <label className={labelCls}>Result</label>
            <select
              className={inputCls}
              value={form.result}
              onChange={(e) => setForm((f) => ({ ...f, result: e.target.value }))}
            >
              <option value="">—</option>
              {CALL_RESULTS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className={labelCls}>Notes</label>
          <textarea
            rows={4}
            className={inputCls}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
