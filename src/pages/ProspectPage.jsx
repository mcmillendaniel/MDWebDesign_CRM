import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { api } from '../api.js';
import { PIPELINE_STAGES } from '../shared/constants.js';
import ScanBox from '../components/detail/ScanBox.jsx';
import ScorePanel from '../components/detail/ScorePanel.jsx';
import ContactBlock from '../components/detail/ContactBlock.jsx';
import StaffPanel from '../components/detail/StaffPanel.jsx';
import ActivityLog from '../components/detail/ActivityLog.jsx';
import ScanPanels from '../components/detail/ScanPanels.jsx';

export default function ProspectPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [detail, setDetail] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanInfo, setScanInfo] = useState(null);
  const [error, setError] = useState(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const autoScanStarted = useRef(false);

  const load = useCallback(async () => {
    try {
      setDetail(await api.getProspect(id));
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleScan = useCallback(
    async (url) => {
      setScanning(true);
      setError(null);
      try {
        const result = await api.scanProspect(id, url ? { url } : {});
        setDetail(result);
        setScanInfo(result.scan);
      } catch (err) {
        setError(`Scan failed: ${err.message}`);
      } finally {
        setScanning(false);
      }
    },
    [id],
  );

  // "Create & Scan" from the Add Prospect modal lands here with autoScan set.
  useEffect(() => {
    if (location.state?.autoScan && detail && !autoScanStarted.current) {
      autoScanStarted.current = true;
      handleScan();
    }
  }, [location.state, detail, handleScan]);

  if (!detail) {
    return (
      <div className="py-10 text-center text-slate-400">
        {error ? <p className="text-red-600">{error}</p> : 'Loading…'}
      </div>
    );
  }

  const { prospect, contacts, staff, activities } = detail;

  // All mutations funnel through this: run the API call, refresh the page data.
  const mutate = (fn) => async (...args) => {
    try {
      setError(null);
      const result = await fn(...args);
      if (result?.prospect) setDetail(result);
      else await load();
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  async function handleDeleteProspect() {
    if (!window.confirm(`Delete "${prospect.businessName}" and all its contacts, staff, and activity history?`)) return;
    await api.deleteProspect(prospect.id);
    navigate('/');
  }

  async function saveName() {
    if (nameDraft.trim() && nameDraft.trim() !== prospect.businessName) {
      await mutate(api.updateProspect)(prospect.id, { businessName: nameDraft.trim() });
    }
    setEditingName(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link to="/" className="text-sm text-sky-600 hover:underline">← All prospects</Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {editingName ? (
          <span className="flex items-center gap-2">
            <input
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xl font-semibold"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && saveName()}
              autoFocus
            />
            <button className="text-sm font-medium text-sky-600" onClick={saveName}>Save</button>
            <button className="text-sm text-slate-400" onClick={() => setEditingName(false)}>Cancel</button>
          </span>
        ) : (
          <h1
            className="cursor-pointer text-2xl font-semibold hover:text-sky-700"
            title="Click to edit name"
            onClick={() => {
              setNameDraft(prospect.businessName);
              setEditingName(true);
            }}
          >
            {prospect.businessName}
          </h1>
        )}
        {prospect.secondaryName && (
          <span className="text-sm text-slate-500">a.k.a. {prospect.secondaryName}</span>
        )}
        {prospect.url && (
          <a href={prospect.url} target="_blank" rel="noreferrer" className="text-sm text-sky-600 hover:underline">
            {prospect.url.replace(/^https?:\/\//, '')} ↗
          </a>
        )}
        <div className="ml-auto flex items-center gap-3">
          <label className="text-xs text-slate-500">
            Stage{' '}
            <select
              className="ml-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm font-medium"
              value={prospect.pipelineStage}
              onChange={(e) => mutate(api.updateProspect)(prospect.id, { pipelineStage: e.target.value })}
            >
              {PIPELINE_STAGES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <button className="text-xs text-slate-400 hover:text-red-600" onClick={handleDeleteProspect}>
            Delete prospect
          </button>
        </div>
      </div>

      {prospect.nameAlert && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p>⚠ {prospect.nameAlert.message}</p>
          <button
            className="whitespace-nowrap text-xs font-medium text-amber-700 underline"
            onClick={() => mutate(api.updateProspect)(prospect.id, { nameAlert: null })}
          >
            Dismiss
          </button>
        </div>
      )}

      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <ScanBox prospect={prospect} scanning={scanning} scanInfo={scanInfo} onScan={handleScan} />

      <ScorePanel
        prospect={prospect}
        onLeadScoreChange={(score) => mutate(api.updateProspect)(prospect.id, { leadScore: score })}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <ContactBlock
          contacts={contacts}
          onAdd={mutate((body) => api.addContact(prospect.id, body))}
          onUpdate={mutate(api.updateContact)}
          onDelete={mutate(api.deleteContact)}
        />
        <StaffPanel
          staff={staff}
          onAdd={mutate((body) => api.addStaff(prospect.id, body))}
          onDelete={mutate(api.deleteStaff)}
        />
      </div>

      <ScanPanels prospect={prospect} />

      <ActivityLog
        activities={activities}
        onAdd={mutate((body) => api.addActivity(prospect.id, body))}
        onUpdate={mutate(api.updateActivity)}
        onDelete={mutate(api.deleteActivity)}
      />
    </div>
  );
}
