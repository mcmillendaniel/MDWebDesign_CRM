import { useState } from 'react';
import { CALL_RESULTS } from '../../shared/constants.js';
import ActivityModal from '../ActivityModal.jsx';
import { formatDateTime } from '../../utils.js';

const METHOD_STYLES = {
  call: 'bg-emerald-100 text-emerald-700',
  text: 'bg-sky-100 text-sky-700',
  dm: 'bg-purple-100 text-purple-700',
  email: 'bg-orange-100 text-orange-700',
};

const resultLabel = (value) => CALL_RESULTS.find((r) => r.value === value)?.label ?? value;

// Reverse-chronological, open-ended log. Logging never touches the pipeline stage.
export default function ActivityLog({ activities, onAdd, onUpdate, onDelete }) {
  const [modal, setModal] = useState(null); // 'new' | activity object

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Activity Log</h2>
        <button
          className="rounded-md bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700"
          onClick={() => setModal('new')}
        >
          + Add Activity
        </button>
      </div>

      {!activities.length && <p className="text-sm text-slate-400">No activity logged yet.</p>}

      <ul className="divide-y divide-slate-100">
        {activities.map((a) => (
          <li key={a.id} className="py-2.5">
            <div className="flex items-center gap-2 text-sm">
              <span className={`rounded px-1.5 py-0.5 text-xs font-semibold uppercase ${METHOD_STYLES[a.method]}`}>
                {a.method}
              </span>
              <span className="text-slate-500">{formatDateTime(a.timestamp)}</span>
              {a.result && <span className="text-slate-600">· {resultLabel(a.result)}</span>}
              <span className="ml-auto flex gap-2">
                <button className="text-xs text-slate-400 hover:text-sky-600" onClick={() => setModal(a)}>
                  edit
                </button>
                <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => onDelete(a.id)}>
                  delete
                </button>
              </span>
            </div>
            {a.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{a.notes}</p>}
          </li>
        ))}
      </ul>

      {modal && (
        <ActivityModal
          initial={modal === 'new' ? null : modal}
          onClose={() => setModal(null)}
          onSave={(body) => (modal === 'new' ? onAdd(body) : onUpdate(modal.id, body))}
        />
      )}
    </div>
  );
}
