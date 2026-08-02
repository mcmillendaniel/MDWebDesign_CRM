import { Router, raw } from 'express';
import {
  db,
  now,
  normalizeContactValue,
  prospectToJson,
  contactToJson,
  staffToJson,
  activityToJson,
} from './db.js';
import {
  PIPELINE_STAGES,
  ACTIVITY_METHODS,
  CALL_RESULTS,
  CONTACT_TYPES,
  UNSCANNED_BUILD_TYPE,
} from '../src/shared/constants.js';
import { runScan } from './scan/scanner.js';
import { applyScanResult } from './scan/merge.js';
import {
  IMPORT_FIELDS,
  parseSpreadsheet,
  suggestMapping,
  normalizeBusinessName,
  normalizeUrlKey,
} from './import/spreadsheet.js';

export const router = Router();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const badRequest = (res, msg) => res.status(400).json({ error: msg });

const CALL_RESULT_VALUES = CALL_RESULTS.map((r) => r.value);

// ---------------------------------------------------------------------------
// Prospect list — server-side search + filters.
// Filter clauses are declarative so new filter fields slot in cleanly later.
// ---------------------------------------------------------------------------
const LIST_FILTERS = [
  { key: 'stage', clause: 'p.pipeline_stage = ?', value: (v) => v },
  {
    key: 'buildType',
    clause: 'p.build_type = ?',
    value: (v) => v,
    // build_type is NULL until the prospect is scanned; this sentinel finds those.
    sentinel: {
      value: UNSCANNED_BUILD_TYPE,
      clause: "(p.build_type IS NULL OR p.build_type = '')",
    },
  },
  { key: 'seoMin', clause: 'p.seo_score >= ?', value: (v) => Number(v) },
  { key: 'seoMax', clause: 'p.seo_score <= ?', value: (v) => Number(v) },
  { key: 'leadScore', clause: 'p.lead_score = ?', value: (v) => Number(v) },
  {
    key: 'activityFrom',
    clause: "(SELECT MAX(a.timestamp) FROM activities a WHERE a.prospect_id = p.id) >= ?",
    value: (v) => v,
  },
  {
    key: 'activityTo',
    // Compare on the date part so a plain YYYY-MM-DD "to" is inclusive.
    clause: "date((SELECT MAX(a.timestamp) FROM activities a WHERE a.prospect_id = p.id)) <= date(?)",
    value: (v) => v,
  },
];

router.get('/prospects', (req, res) => {
  const where = [];
  const params = [];

  for (const f of LIST_FILTERS) {
    const raw = req.query[f.key];
    if (raw === undefined || raw === '') continue;
    if (f.sentinel && raw === f.sentinel.value) {
      where.push(f.sentinel.clause); // takes no bound parameter
      continue;
    }
    where.push(f.clause);
    params.push(f.value(raw));
  }

  // Search: business name, contact name, and phone number first and foremost.
  const q = String(req.query.q ?? '').trim();
  if (q) {
    const like = `%${q}%`;
    const qDigits = q.replace(/\D+/g, '');
    where.push(`(
      p.business_name LIKE ? COLLATE NOCASE
      OR p.secondary_name LIKE ? COLLATE NOCASE
      OR EXISTS (
        SELECT 1 FROM contacts c WHERE c.prospect_id = p.id AND (
          (c.type = 'name' AND c.value LIKE ? COLLATE NOCASE)
          OR (c.type = 'phone' AND ? != '' AND c.value_norm LIKE ?)
        )
      )
    )`);
    params.push(like, like, like, qDigits, `%${qDigits}%`);
  }

  const sql = `
    SELECT p.*,
      (SELECT c.value FROM contacts c WHERE c.prospect_id = p.id AND c.type = 'name' ORDER BY c.id LIMIT 1) AS contact_name,
      (SELECT MAX(a.timestamp) FROM activities a WHERE a.prospect_id = p.id) AS last_activity_at
    FROM prospects p
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY p.updated_at DESC`;

  res.json(db.prepare(sql).all(...params).map(prospectToJson));
});

// Build-type filter options. Taken from the data rather than the scanner's
// fingerprint table so the dropdown only offers values that can return rows —
// including ones written by older scans.
router.get('/build-types', (req, res) => {
  const values = db
    .prepare("SELECT DISTINCT build_type FROM prospects WHERE build_type IS NOT NULL AND build_type != '' ORDER BY build_type")
    .all()
    .map((r) => r.build_type);
  const unscanned = db
    .prepare("SELECT COUNT(*) AS n FROM prospects WHERE build_type IS NULL OR build_type = ''")
    .get().n;
  res.json({ values, unscanned });
});

// ---------------------------------------------------------------------------
// Prospect CRUD
// ---------------------------------------------------------------------------
function getProspectDetail(id) {
  const row = db.prepare('SELECT * FROM prospects WHERE id = ?').get(id);
  if (!row) return null;
  return {
    prospect: prospectToJson(row),
    contacts: db.prepare('SELECT * FROM contacts WHERE prospect_id = ? ORDER BY id').all(id).map(contactToJson),
    staff: db.prepare('SELECT * FROM staff WHERE prospect_id = ? ORDER BY id').all(id).map(staffToJson),
    activities: db
      .prepare('SELECT * FROM activities WHERE prospect_id = ? ORDER BY timestamp DESC, id DESC')
      .all(id)
      .map(activityToJson),
  };
}

router.post('/prospects', (req, res) => {
  const { businessName, phone, email, url } = req.body ?? {};
  if (!businessName || !String(businessName).trim()) {
    return badRequest(res, 'businessName is required');
  }
  const ts = now();
  const info = db
    .prepare(
      `INSERT INTO prospects (business_name, url, pipeline_stage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(String(businessName).trim(), url ? String(url).trim() : null, PIPELINE_STAGES[0], ts, ts);
  const id = info.lastInsertRowid;

  const insertContact = db.prepare(
    `INSERT INTO contacts (prospect_id, type, value, value_norm, label, source, created_at)
     VALUES (?, ?, ?, ?, ?, 'manual', ?)`,
  );
  if (phone && String(phone).trim()) {
    insertContact.run(id, 'phone', String(phone).trim(), normalizeContactValue('phone', phone), 'Main', ts);
  }
  if (email && String(email).trim()) {
    insertContact.run(id, 'email', String(email).trim(), normalizeContactValue('email', email), 'Main', ts);
  }

  res.status(201).json(getProspectDetail(id));
});

router.get('/prospects/:id', (req, res) => {
  const detail = getProspectDetail(req.params.id);
  if (!detail) return res.status(404).json({ error: 'Not found' });
  res.json(detail);
});

// Manual-field updates only; scan fields are written exclusively by the merge.
router.patch('/prospects/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM prospects WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const body = req.body ?? {};

  const updates = {};
  if (body.businessName !== undefined) {
    if (!String(body.businessName).trim()) return badRequest(res, 'businessName cannot be empty');
    updates.business_name = String(body.businessName).trim();
  }
  if (body.secondaryName !== undefined) {
    updates.secondary_name = body.secondaryName ? String(body.secondaryName).trim() : null;
  }
  if (body.url !== undefined) updates.url = body.url ? String(body.url).trim() : null;
  if (body.leadScore !== undefined) {
    if (body.leadScore !== null && !(Number.isInteger(body.leadScore) && body.leadScore >= 1 && body.leadScore <= 5)) {
      return badRequest(res, 'leadScore must be 1–5 or null');
    }
    updates.lead_score = body.leadScore;
  }
  if (body.pipelineStage !== undefined) {
    if (!PIPELINE_STAGES.includes(body.pipelineStage)) return badRequest(res, 'Unknown pipeline stage');
    updates.pipeline_stage = body.pipelineStage;
  }
  if (body.nameAlert === null) updates.name_alert = null; // operator dismissed the alert

  if (!Object.keys(updates).length) return badRequest(res, 'No editable fields in request');
  updates.updated_at = now();

  const setSql = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
  db.prepare(`UPDATE prospects SET ${setSql} WHERE id = ?`).run(...Object.values(updates), row.id);
  res.json(getProspectDetail(row.id));
});

router.delete('/prospects/:id', (req, res) => {
  const info = db.prepare('DELETE FROM prospects WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Scan
// ---------------------------------------------------------------------------
router.post('/prospects/:id/scan', wrap(async (req, res) => {
  const row = db.prepare('SELECT * FROM prospects WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });

  // URL typed into the scan box is manual data — save it before scanning.
  let url = row.url;
  if (req.body?.url && String(req.body.url).trim()) {
    url = String(req.body.url).trim();
    db.prepare('UPDATE prospects SET url = ?, updated_at = ? WHERE id = ?').run(url, now(), row.id);
  }
  if (!url) return badRequest(res, 'Prospect has no URL to scan');

  const scan = await runScan(url);
  const summary = applyScanResult(row.id, scan);

  res.json({
    ...getProspectDetail(row.id),
    scan: {
      scannedAt: scan.scannedAt,
      finalUrl: scan.finalUrl,
      staffMethod: scan.staffMethod,
      warnings: scan.warnings,
      ...summary,
    },
  });
}));

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------
router.post('/prospects/:id/contacts', (req, res) => {
  const prospect = db.prepare('SELECT id FROM prospects WHERE id = ?').get(req.params.id);
  if (!prospect) return res.status(404).json({ error: 'Not found' });
  const { type, value, label } = req.body ?? {};
  if (!CONTACT_TYPES.includes(type)) return badRequest(res, `type must be one of ${CONTACT_TYPES.join(', ')}`);
  if (!value || !String(value).trim()) return badRequest(res, 'value is required');
  const v = String(value).trim();
  db.prepare(
    `INSERT INTO contacts (prospect_id, type, value, value_norm, label, source, created_at)
     VALUES (?, ?, ?, ?, ?, 'manual', ?)`,
  ).run(prospect.id, type, v, normalizeContactValue(type, v), label ? String(label).trim() : null, now());
  res.status(201).json(getProspectDetail(prospect.id));
});

router.patch('/contacts/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const body = req.body ?? {};
  const value = body.value !== undefined ? String(body.value).trim() : row.value;
  if (!value) return badRequest(res, 'value cannot be empty');
  const label = body.label !== undefined ? (body.label ? String(body.label).trim() : null) : row.label;
  db.prepare('UPDATE contacts SET value = ?, value_norm = ?, label = ? WHERE id = ?').run(
    value,
    normalizeContactValue(row.type, value),
    label,
    row.id,
  );
  res.json(getProspectDetail(row.prospect_id));
});

router.delete('/contacts/:id', (req, res) => {
  const row = db.prepare('SELECT prospect_id FROM contacts WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM contacts WHERE id = ?').run(req.params.id);
  res.json(getProspectDetail(row.prospect_id));
});

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------
router.post('/prospects/:id/staff', (req, res) => {
  const prospect = db.prepare('SELECT id FROM prospects WHERE id = ?').get(req.params.id);
  if (!prospect) return res.status(404).json({ error: 'Not found' });
  const { name, credential } = req.body ?? {};
  if (!name || !String(name).trim()) return badRequest(res, 'name is required');
  db.prepare(
    `INSERT INTO staff (prospect_id, name, credential, source, created_at)
     VALUES (?, ?, ?, 'manual', ?)`,
  ).run(prospect.id, String(name).trim(), credential ? String(credential).trim() : null, now());
  res.status(201).json(getProspectDetail(prospect.id));
});

router.delete('/staff/:id', (req, res) => {
  const row = db.prepare('SELECT prospect_id FROM staff WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM staff WHERE id = ?').run(req.params.id);
  res.json(getProspectDetail(row.prospect_id));
});

// ---------------------------------------------------------------------------
// Activities — logging never auto-advances the pipeline stage.
// ---------------------------------------------------------------------------
function validateActivity(body, res) {
  const method = body.method;
  if (!ACTIVITY_METHODS.includes(method)) {
    badRequest(res, `method must be one of ${ACTIVITY_METHODS.join(', ')}`);
    return null;
  }
  let result = null;
  if (method === 'call' && body.result) {
    if (!CALL_RESULT_VALUES.includes(body.result)) {
      badRequest(res, `result must be one of ${CALL_RESULT_VALUES.join(', ')}`);
      return null;
    }
    result = body.result;
  }
  const timestamp = body.timestamp ? new Date(body.timestamp) : new Date();
  if (Number.isNaN(timestamp.getTime())) {
    badRequest(res, 'Invalid timestamp');
    return null;
  }
  return {
    method,
    result,
    timestamp: timestamp.toISOString(),
    notes: body.notes ? String(body.notes) : null,
  };
}

router.post('/prospects/:id/activities', (req, res) => {
  const prospect = db.prepare('SELECT id FROM prospects WHERE id = ?').get(req.params.id);
  if (!prospect) return res.status(404).json({ error: 'Not found' });
  const activity = validateActivity(req.body ?? {}, res);
  if (!activity) return;
  db.prepare(
    `INSERT INTO activities (prospect_id, method, timestamp, result, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(prospect.id, activity.method, activity.timestamp, activity.result, activity.notes, now());
  res.status(201).json(getProspectDetail(prospect.id));
});

router.patch('/activities/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM activities WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  const merged = {
    method: req.body?.method ?? row.method,
    result: req.body?.result !== undefined ? req.body.result : row.result,
    timestamp: req.body?.timestamp ?? row.timestamp,
    notes: req.body?.notes !== undefined ? req.body.notes : row.notes,
  };
  const activity = validateActivity(merged, res);
  if (!activity) return;
  db.prepare('UPDATE activities SET method = ?, timestamp = ?, result = ?, notes = ? WHERE id = ?').run(
    activity.method,
    activity.timestamp,
    activity.result,
    activity.notes,
    row.id,
  );
  res.json(getProspectDetail(row.prospect_id));
});

router.delete('/activities/:id', (req, res) => {
  const row = db.prepare('SELECT prospect_id FROM activities WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  db.prepare('DELETE FROM activities WHERE id = ?').run(req.params.id);
  res.json(getProspectDetail(row.prospect_id));
});

// ---------------------------------------------------------------------------
// JSON export / import (backup + portability to a new machine)
// ---------------------------------------------------------------------------
router.get('/export', (req, res) => {
  const payload = {
    exportedAt: now(),
    version: 1,
    prospects: db.prepare('SELECT * FROM prospects ORDER BY id').all().map(prospectToJson),
    contacts: db.prepare('SELECT * FROM contacts ORDER BY id').all().map(contactToJson),
    staff: db.prepare('SELECT * FROM staff ORDER BY id').all().map(staffToJson),
    activities: db.prepare('SELECT * FROM activities ORDER BY id').all().map(activityToJson),
  };
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="mdwebdesign-crm-backup-${payload.exportedAt.slice(0, 10)}.json"`,
  );
  res.json(payload);
});

// Import REPLACES the current database contents (the UI confirms first).
const importAll = db.transaction((data) => {
  db.prepare('DELETE FROM activities').run();
  db.prepare('DELETE FROM staff').run();
  db.prepare('DELETE FROM contacts').run();
  db.prepare('DELETE FROM prospects').run();

  const insProspect = db.prepare(
    `INSERT INTO prospects (id, business_name, secondary_name, url, lead_score, seo_score, seo_breakdown,
       pipeline_stage, build_type, site_age, view_source_meta, name_alert, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const p of data.prospects) {
    insProspect.run(
      p.id,
      p.businessName,
      p.secondaryName ?? null,
      p.url ?? null,
      p.leadScore ?? null,
      p.seoScore ?? null,
      p.seoBreakdown ? JSON.stringify(p.seoBreakdown) : null,
      p.pipelineStage ?? PIPELINE_STAGES[0],
      p.buildType ?? null,
      p.siteAge ? JSON.stringify(p.siteAge) : null,
      p.viewSourceMeta ? JSON.stringify(p.viewSourceMeta) : null,
      p.nameAlert ? JSON.stringify(p.nameAlert) : null,
      p.createdAt ?? now(),
      p.updatedAt ?? now(),
    );
  }

  const insContact = db.prepare(
    `INSERT INTO contacts (id, prospect_id, type, value, value_norm, label, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const c of data.contacts ?? []) {
    insContact.run(
      c.id, c.prospectId, c.type, c.value,
      normalizeContactValue(c.type, c.value),
      c.label ?? null, c.source ?? 'manual', c.createdAt ?? now(),
    );
  }

  const insStaff = db.prepare(
    `INSERT INTO staff (id, prospect_id, name, credential, source, confidence, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const s of data.staff ?? []) {
    insStaff.run(
      s.id, s.prospectId, s.name, s.credential ?? null,
      s.source ?? 'scan', s.confidence ?? null, s.createdAt ?? now(),
    );
  }

  const insActivity = db.prepare(
    `INSERT INTO activities (id, prospect_id, method, timestamp, result, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const a of data.activities ?? []) {
    insActivity.run(
      a.id, a.prospectId, a.method, a.timestamp,
      a.result ?? null, a.notes ?? null, a.createdAt ?? now(),
    );
  }
});

router.post('/import', (req, res) => {
  const data = req.body;
  if (!data || !Array.isArray(data.prospects)) {
    return badRequest(res, 'Invalid backup file: missing "prospects" array');
  }
  importAll(data);
  res.json({
    ok: true,
    imported: {
      prospects: data.prospects.length,
      contacts: (data.contacts ?? []).length,
      staff: (data.staff ?? []).length,
      activities: (data.activities ?? []).length,
    },
  });
});

// ---------------------------------------------------------------------------
// Spreadsheet import (CSV / XLSX)
//
// Unlike the JSON backup restore above, this ADDS prospects to the existing
// database. Two steps: upload the file to get its columns back, then post the
// mapped rows once the operator has confirmed the column mapping.
// ---------------------------------------------------------------------------
const MAX_IMPORT_ROWS = 20000;

router.post('/import/spreadsheet/preview', raw({ type: '*/*', limit: '25mb' }), (req, res) => {
  let parsed;
  try {
    parsed = parseSpreadsheet(req.body, String(req.query.filename ?? ''));
  } catch (err) {
    return badRequest(res, err.message);
  }
  if (parsed.rows.length > MAX_IMPORT_ROWS) {
    return badRequest(res, `File has ${parsed.rows.length} rows; the limit is ${MAX_IMPORT_ROWS}`);
  }
  res.json({
    format: parsed.format,
    columns: parsed.columns,
    rows: parsed.rows,
    fields: IMPORT_FIELDS,
    mapping: suggestMapping(parsed.columns),
  });
});

// Existing prospects, keyed for duplicate detection.
function existingProspectKeys() {
  const names = new Set();
  const urls = new Set();
  for (const row of db.prepare('SELECT business_name, url FROM prospects').all()) {
    const nameKey = normalizeBusinessName(row.business_name);
    const urlKey = normalizeUrlKey(row.url);
    if (nameKey) names.add(nameKey);
    if (urlKey) urls.add(urlKey);
  }
  return { names, urls };
}

// Appends; never deletes. Rows that match an existing prospect — or an earlier
// row in the same file — on either name or website are skipped.
const importProspectRows = db.transaction((rows) => {
  const { names, urls } = existingProspectKeys();
  const ts = now();

  const insertProspect = db.prepare(
    `INSERT INTO prospects (business_name, url, pipeline_stage, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
  );
  const insertContact = db.prepare(
    `INSERT INTO contacts (prospect_id, type, value, value_norm, label, source, created_at)
     VALUES (?, ?, ?, ?, ?, 'manual', ?)`,
  );

  let imported = 0;
  const skipped = [];

  rows.forEach((row, index) => {
    const businessName = String(row?.businessName ?? '').trim();
    if (!businessName) {
      skipped.push({ index, businessName: '', reason: 'no prospect name' });
      return;
    }

    const url = String(row?.url ?? '').trim();
    const nameKey = normalizeBusinessName(businessName);
    const urlKey = normalizeUrlKey(url);

    if ((nameKey && names.has(nameKey)) || (urlKey && urls.has(urlKey))) {
      skipped.push({ index, businessName, reason: 'duplicate' });
      return;
    }
    if (nameKey) names.add(nameKey);
    if (urlKey) urls.add(urlKey);

    const id = insertProspect.run(businessName, url || null, PIPELINE_STAGES[0], ts, ts).lastInsertRowid;
    for (const type of CONTACT_TYPES) {
      const value = String(row?.[type === 'name' ? 'contactName' : type] ?? '').trim();
      if (value) {
        insertContact.run(id, type, value, normalizeContactValue(type, value), 'Imported', ts);
      }
    }
    imported++;
  });

  return { imported, skipped };
});

router.post('/import/prospects', (req, res) => {
  const rows = req.body?.rows;
  if (!Array.isArray(rows)) return badRequest(res, 'Expected a "rows" array');
  if (!rows.length) return badRequest(res, 'No rows to import');
  if (rows.length > MAX_IMPORT_ROWS) {
    return badRequest(res, `Too many rows (${rows.length}); the limit is ${MAX_IMPORT_ROWS}`);
  }

  const { imported, skipped } = importProspectRows(rows);
  res.json({
    ok: true,
    imported,
    skippedDuplicates: skipped.filter((s) => s.reason === 'duplicate').length,
    skippedInvalid: skipped.filter((s) => s.reason !== 'duplicate').length,
    skipped: skipped.slice(0, 100), // enough to review; keeps the response small
  });
});
