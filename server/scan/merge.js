import { db, now, normalizeContactValue } from '../db.js';
import { namesMatch } from './nameMatch.js';

// §4 field merge rules — typed data is sacred. The scan ADDS, it never
// overwrites:
//   - Manually typed fields are never overwritten. Ever.
//   - Contacts: new values become new (deletable) rows; existing rows untouched.
//   - Business name: blank-fill only; mismatch raises a non-blocking alert.
//   - SEO score / breakdown / build type / site age / view-source: always
//     refreshed — they describe the site's current state, not operator input.

export const applyScanResult = db.transaction((prospectId, scan) => {
  const prospect = db.prepare('SELECT * FROM prospects WHERE id = ?').get(prospectId);
  if (!prospect) throw new Error(`Prospect ${prospectId} not found`);

  // --- Business name: blank-fill only, alert on mismatch -------------------
  let businessName = prospect.business_name;
  let nameAlert = null;
  if (scan.businessName) {
    if (!businessName || !businessName.trim()) {
      businessName = scan.businessName;
    } else if (!namesMatch(businessName, scan.businessName)) {
      nameAlert = JSON.stringify({
        scannedName: scan.businessName,
        message: `Scanned name "${scan.businessName}" differs from entered name "${businessName}" — wrong URL or a rebrand?`,
      });
    }
    // Names match again (typo fixed, alert resolved) -> nameAlert stays null,
    // clearing any previous alert.
  } else {
    nameAlert = prospect.name_alert; // scan found no name: keep whatever we had
  }

  // Secondary / DBA name: blank-fill only.
  // TODO: confirm with operator whether a rescan should refresh this field.
  const secondaryName = prospect.secondary_name || scan.secondaryName || null;

  db.prepare(
    `UPDATE prospects SET
       business_name = ?, secondary_name = ?, name_alert = ?,
       seo_score = ?, seo_breakdown = ?, build_type = ?,
       site_age = ?, view_source_meta = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    businessName,
    secondaryName,
    nameAlert,
    scan.seoScore,
    JSON.stringify(scan.seoBreakdown),
    scan.buildType,
    JSON.stringify(scan.siteAge),
    JSON.stringify(scan.viewSourceMeta),
    now(),
    prospectId,
  );

  // --- Contacts: add-only, deduped against existing values -----------------
  const existing = new Set(
    db
      .prepare('SELECT type, value_norm FROM contacts WHERE prospect_id = ?')
      .all(prospectId)
      .map((r) => `${r.type}:${r.value_norm}`),
  );
  const insertContact = db.prepare(
    `INSERT INTO contacts (prospect_id, type, value, value_norm, label, source, created_at)
     VALUES (?, ?, ?, ?, ?, 'scan', ?)`,
  );
  let addedContacts = 0;
  for (const c of scan.contacts) {
    const norm = normalizeContactValue(c.type, c.value);
    if (!norm || existing.has(`${c.type}:${norm}`)) continue;
    existing.add(`${c.type}:${norm}`);
    insertContact.run(prospectId, c.type, c.value, norm, c.label ?? null, now());
    addedContacts++;
  }

  // --- Staff: add-only, deduped by name ------------------------------------
  const existingStaff = new Set(
    db
      .prepare('SELECT name FROM staff WHERE prospect_id = ?')
      .all(prospectId)
      .map((r) => r.name.trim().toLowerCase()),
  );
  const insertStaff = db.prepare(
    `INSERT INTO staff (prospect_id, name, credential, source, confidence, created_at)
     VALUES (?, ?, ?, 'scan', ?, ?)`,
  );
  let addedStaff = 0;
  for (const s of scan.staff) {
    const key = s.name.trim().toLowerCase();
    if (!key || existingStaff.has(key)) continue;
    existingStaff.add(key);
    insertStaff.run(prospectId, s.name.trim(), s.credential?.trim() || null, scan.staffConfidence, now());
    addedStaff++;
  }

  return { addedContacts, addedStaff, nameAlert: nameAlert ? JSON.parse(nameAlert) : null };
});
