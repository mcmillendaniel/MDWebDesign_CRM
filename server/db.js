import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Single-file datastore at repo root. Gitignored — holds real prospect data.
export const DB_PATH = path.join(__dirname, '..', 'crm.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS prospects (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  business_name    TEXT NOT NULL,
  secondary_name   TEXT,
  url              TEXT,
  lead_score       INTEGER,          -- manual, 1–5
  seo_score        INTEGER,          -- scan, 0–100
  seo_breakdown    TEXT,             -- JSON: per-check results
  pipeline_stage   TEXT NOT NULL DEFAULT 'Outreach in progress',
  build_type       TEXT,             -- scan
  site_age         TEXT,             -- JSON: { domainRegistered, firstWaybackSnapshot }
  view_source_meta TEXT,             -- JSON: title, metaDescription, canonical, ...
  name_alert       TEXT,             -- JSON: { message } when scanned vs typed name differ
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('name','phone','email')),
  value       TEXT NOT NULL,
  value_norm  TEXT NOT NULL,         -- digits-only for phones, lowercase otherwise (dedupe/search)
  label       TEXT,                  -- e.g. "Main / header", "Footer", "Owner email", "Text line"
  source      TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','scan')),
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staff (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  credential  TEXT,
  source      TEXT NOT NULL DEFAULT 'scan' CHECK (source IN ('manual','scan')),
  confidence  TEXT,                  -- e.g. "low-confidence (no API key)"
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activities (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
  method      TEXT NOT NULL CHECK (method IN ('call','text','dm','email')),
  timestamp   TEXT NOT NULL,
  result      TEXT,                  -- only meaningful when method = 'call'
  notes       TEXT,
  created_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contacts_prospect   ON contacts(prospect_id);
CREATE INDEX IF NOT EXISTS idx_staff_prospect      ON staff(prospect_id);
CREATE INDEX IF NOT EXISTS idx_activities_prospect ON activities(prospect_id);
CREATE INDEX IF NOT EXISTS idx_activities_ts       ON activities(prospect_id, timestamp);
`);

export const now = () => new Date().toISOString();

export function normalizeContactValue(type, value) {
  const v = String(value ?? '').trim();
  return type === 'phone' ? v.replace(/\D+/g, '') : v.toLowerCase();
}

const parse = (s) => (s == null ? null : JSON.parse(s));

// snake_case row -> camelCase API object, JSON columns parsed.
export function prospectToJson(row) {
  if (!row) return null;
  return {
    id: row.id,
    businessName: row.business_name,
    secondaryName: row.secondary_name,
    url: row.url,
    leadScore: row.lead_score,
    seoScore: row.seo_score,
    seoBreakdown: parse(row.seo_breakdown),
    pipelineStage: row.pipeline_stage,
    buildType: row.build_type,
    siteAge: parse(row.site_age),
    viewSourceMeta: parse(row.view_source_meta),
    nameAlert: parse(row.name_alert),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // present on list queries only
    contactName: row.contact_name !== undefined ? row.contact_name : undefined,
    lastActivityAt: row.last_activity_at !== undefined ? row.last_activity_at : undefined,
  };
}

export function contactToJson(row) {
  return {
    id: row.id,
    prospectId: row.prospect_id,
    type: row.type,
    value: row.value,
    label: row.label,
    source: row.source,
    createdAt: row.created_at,
  };
}

export function staffToJson(row) {
  return {
    id: row.id,
    prospectId: row.prospect_id,
    name: row.name,
    credential: row.credential,
    source: row.source,
    confidence: row.confidence,
    createdAt: row.created_at,
  };
}

export function activityToJson(row) {
  return {
    id: row.id,
    prospectId: row.prospect_id,
    method: row.method,
    timestamp: row.timestamp,
    result: row.result,
    notes: row.notes,
    createdAt: row.created_at,
  };
}
