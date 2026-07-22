import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import Modal, { inputCls, labelCls, btnPrimary, btnSecondary } from './Modal.jsx';

export default function AddProspectModal({ onClose }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ businessName: '', phone: '', email: '', url: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (!form.businessName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const detail = await api.createProspect(form);
      // A URL entered here means: run the scan immediately on create.
      navigate(`/prospect/${detail.prospect.id}`, {
        state: { autoScan: !!form.url.trim() },
      });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="Add Prospect" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className={labelCls}>
            Prospect Name <span className="text-red-500">*</span>
          </label>
          <input className={inputCls} value={form.businessName} onChange={set('businessName')} autoFocus required />
        </div>
        <div>
          <label className={labelCls}>Phone (optional)</label>
          <input className={inputCls} value={form.phone} onChange={set('phone')} placeholder="(919) 555-1234" />
        </div>
        <div>
          <label className={labelCls}>Email (optional)</label>
          <input className={inputCls} type="email" value={form.email} onChange={set('email')} />
        </div>
        <div>
          <label className={labelCls}>Website URL (optional — scans immediately if provided)</label>
          <input className={inputCls} value={form.url} onChange={set('url')} placeholder="radiancemedspa.com" />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={btnSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={btnPrimary} disabled={saving || !form.businessName.trim()}>
            {saving ? 'Creating…' : form.url.trim() ? 'Create & Scan' : 'Create'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
