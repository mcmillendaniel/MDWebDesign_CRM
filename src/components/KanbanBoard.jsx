import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PIPELINE_STAGES } from '../shared/constants.js';
import { formatDate, seoScoreClasses } from '../utils.js';

// Drag a card between columns to change its pipeline stage (native HTML5 DnD).
export default function KanbanBoard({ prospects, onStageChange }) {
  const navigate = useNavigate();
  const [dragOver, setDragOver] = useState(null);

  const byStage = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, []]));
  for (const p of prospects) {
    (byStage[p.pipelineStage] ?? byStage[PIPELINE_STAGES[0]]).push(p);
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {PIPELINE_STAGES.map((stage) => (
        <div
          key={stage}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(stage);
          }}
          onDragLeave={() => setDragOver((s) => (s === stage ? null : s))}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(null);
            const id = Number(e.dataTransfer.getData('text/prospect-id'));
            if (id) onStageChange(id, stage);
          }}
          className={`flex w-60 flex-none flex-col rounded-lg border p-2 ${
            dragOver === stage ? 'border-sky-400 bg-sky-50' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{stage}</h3>
            <span className="text-xs text-slate-400">{byStage[stage].length}</span>
          </div>
          <div className="flex flex-col gap-2">
            {byStage[stage].map((p) => (
              <div
                key={p.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/prospect-id', String(p.id))}
                onClick={() => navigate(`/prospect/${p.id}`)}
                className="cursor-pointer rounded-md border border-slate-200 bg-white p-2.5 shadow-sm hover:border-sky-300"
              >
                <div className="text-sm font-medium text-slate-800">{p.businessName}</div>
                {p.contactName && <div className="text-xs text-slate-500">{p.contactName}</div>}
                <div className="mt-1.5 flex items-center gap-2 text-xs">
                  {p.seoScore != null && (
                    <span className={`rounded-full px-1.5 py-0.5 font-semibold ${seoScoreClasses(p.seoScore)}`}>
                      SEO {p.seoScore}
                    </span>
                  )}
                  {p.leadScore != null && <span className="text-amber-500">{'★'.repeat(p.leadScore)}</span>}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Last activity: {formatDate(p.lastActivityAt)}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
