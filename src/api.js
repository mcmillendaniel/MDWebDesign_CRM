async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    method: options.method ?? 'GET',
    headers: options.body ? { 'content-type': 'application/json' } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed (HTTP ${res.status})`);
  }
  return res.json();
}

export const api = {
  listProspects: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v != null),
    );
    return request(`/prospects?${qs}`);
  },
  createProspect: (body) => request('/prospects', { method: 'POST', body }),
  getProspect: (id) => request(`/prospects/${id}`),
  updateProspect: (id, body) => request(`/prospects/${id}`, { method: 'PATCH', body }),
  deleteProspect: (id) => request(`/prospects/${id}`, { method: 'DELETE' }),
  scanProspect: (id, body = {}) => request(`/prospects/${id}/scan`, { method: 'POST', body }),

  addContact: (prospectId, body) => request(`/prospects/${prospectId}/contacts`, { method: 'POST', body }),
  updateContact: (id, body) => request(`/contacts/${id}`, { method: 'PATCH', body }),
  deleteContact: (id) => request(`/contacts/${id}`, { method: 'DELETE' }),

  addStaff: (prospectId, body) => request(`/prospects/${prospectId}/staff`, { method: 'POST', body }),
  deleteStaff: (id) => request(`/staff/${id}`, { method: 'DELETE' }),

  addActivity: (prospectId, body) => request(`/prospects/${prospectId}/activities`, { method: 'POST', body }),
  updateActivity: (id, body) => request(`/activities/${id}`, { method: 'PATCH', body }),
  deleteActivity: (id) => request(`/activities/${id}`, { method: 'DELETE' }),

  exportData: () => request('/export'),
  importData: (body) => request('/import', { method: 'POST', body }),
};
