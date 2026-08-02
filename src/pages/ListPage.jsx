import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../api.js';
import ProspectTable from '../components/ProspectTable.jsx';
import KanbanBoard from '../components/KanbanBoard.jsx';
import FilterBar from '../components/FilterBar.jsx';
import AddProspectModal from '../components/AddProspectModal.jsx';
import ImportSpreadsheetModal from '../components/ImportSpreadsheetModal.jsx';
import { btnPrimary, btnSecondary } from '../components/Modal.jsx';

const EMPTY_FILTERS = {
  stage: '',
  buildType: '',
  seoMin: '',
  seoMax: '',
  leadScore: '',
  activityFrom: '',
  activityTo: '',
};

export default function ListPage() {
  const [prospects, setProspects] = useState([]);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [view, setView] = useState('table');
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [buildTypes, setBuildTypes] = useState({ values: [], unscanned: 0 });
  const [error, setError] = useState(null);
  const fileRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setProspects(await api.listProspects({ q, ...filters }));
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [q, filters]);

  // Debounce so typing in search doesn't hammer the server.
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  // Filter options come from the whole table, so they're loaded separately from
  // the (filtered) list. Scans run on the detail page, which remounts this one
  // on the way back — imports refresh it explicitly.
  const loadBuildTypes = useCallback(async () => {
    try {
      setBuildTypes(await api.listBuildTypes());
    } catch {
      // A filter-options hiccup shouldn't blank the list; leave the last set.
    }
  }, []);

  useEffect(() => {
    loadBuildTypes();
  }, [loadBuildTypes]);

  async function handleStageChange(id, stage) {
    // Optimistic update so the card lands instantly.
    setProspects((rows) => rows.map((p) => (p.id === id ? { ...p, pipelineStage: stage } : p)));
    try {
      await api.updateProspect(id, { pipelineStage: stage });
    } catch (err) {
      setError(err.message);
    }
    load();
  }

  async function handleExport() {
    const data = await api.exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mdwebdesign-crm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function handleImportFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const counts = `${(data.prospects ?? []).length} prospects, ${(data.contacts ?? []).length} contacts, ${(data.activities ?? []).length} activities`;
      if (!window.confirm(`Import will REPLACE all current data with this backup (${counts}). Continue?`)) return;
      await api.importData(data);
      load();
      loadBuildTypes();
    } catch (err) {
      setError(`Import failed: ${err.message}`);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Prospects</h1>
        <span className="text-sm text-slate-400">{prospects.length}</span>
        <div className="ml-auto flex items-center gap-2">
          <button className={btnSecondary} onClick={handleExport}>Export JSON</button>
          <button className={btnSecondary} onClick={() => fileRef.current?.click()}>Import JSON</button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
          <button className={btnSecondary} onClick={() => setShowImport(true)}>Import CSV / Excel</button>
          <button className={btnPrimary} onClick={() => setShowAdd(true)}>+ Add Prospect</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search business name, contact name, phone…"
          className="w-80 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
        />
        <div className="ml-auto flex rounded-md border border-slate-300 bg-white p-0.5 text-sm">
          {['table', 'kanban'].map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded px-3 py-1 font-medium capitalize ${
                view === v ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <FilterBar filters={filters} onChange={setFilters} buildTypes={buildTypes} />

      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {view === 'table' ? (
        <ProspectTable prospects={prospects} />
      ) : (
        <KanbanBoard prospects={prospects} onStageChange={handleStageChange} />
      )}

      {showAdd && <AddProspectModal onClose={() => setShowAdd(false)} />}
      {showImport && (
        <ImportSpreadsheetModal
          onClose={() => setShowImport(false)}
          onImported={() => { load(); loadBuildTypes(); }}
        />
      )}
    </div>
  );
}
