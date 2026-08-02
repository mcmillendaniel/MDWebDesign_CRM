# MD Web Design — Prospect CRM & Site-Scan Tool

Local-first internal sales tool for MD Web Design LLC. Two things fused into one app:

1. **Prospect research scanner** — paste a med spa's URL and it auto-populates: platform
   (Squarespace/Wix/WordPress/… or *Custom / hand-built*), approximate site age, a 0–100 SEO
   score with per-check breakdown, staff names + credentials, and any contact info found on
   the site.
2. **Salesforce-style CRM** — prospect list (table + kanban), detail page per prospect, a
   10-stage pipeline, an open-ended activity log, and search/filter.

Single user, runs entirely on this machine. Works fully offline **except during a scan**
(the scan needs internet to reach the target site, plus the Anthropic API for staff
extraction).

## First-time setup

```bash
npm install
npx playwright install chromium   # headless browser used by the scanner
cp .env.example .env              # then paste your Anthropic API key into .env
```

The `ANTHROPIC_API_KEY` is optional — without it the tool still works, but staff extraction
falls back to a DOM heuristic and results are labeled "low-confidence (no API key)".

## Starting the app (one command)

```bash
npm run dev
```

That boots both the API server (port **5177**) and the frontend (port **5173**) via
`concurrently`. Open **http://localhost:5173**.

`./start.sh` does the same and opens the browser for you (make it double-clickable once
with `chmod +x start.sh`).

## Backup / restore

All data lives in a single SQLite file, `crm.db`, at the repo root (gitignored — never
commit it).

- **Backup:** click **Export JSON** on the prospect list — it downloads a full snapshot of
  every prospect, contact, staff member, and activity. Copying `crm.db` itself also works
  (close the app first).
- **Restore / move to a new machine:** set up the app as above, then click **Import JSON**
  and pick a backup file. **Import replaces everything currently in the database** (the app
  asks for confirmation first).

## Importing a prospect list (CSV / Excel)

**Import CSV / Excel** on the prospect list bulk-adds prospects from a `.csv`, `.tsv`, or
`.xlsx` file. Unlike Import JSON, this **adds to** your existing prospects — it never
deletes anything.

- Put your column headers in the first row. The app guesses which column is which
  (`Business Name`, `Company`, `Phone`, `Website`, …) and shows you the mapping plus a
  preview before anything is written — change any of it from the dropdowns.
- Columns you can map: **Prospect Name** (required), Contact Name, Phone, Email, and
  Website URL. Other columns are ignored.
- **Duplicates are skipped.** A row is a duplicate when its name or its website matches a
  prospect already in the CRM, or an earlier row in the same file — so re-importing an
  updated version of the same sheet only adds what's new. Punctuation, capitalization,
  `www.`, and `https://` are ignored when comparing.
- Imported prospects start in **Outreach in progress** and are **not scanned
  automatically** — a big import would otherwise kick off hundreds of scans at once. Open
  a prospect and click **Run Scan** when you're ready.
- Rows with no prospect name are skipped. You get a per-row report of everything skipped
  when the import finishes.

## How the scan treats your data

Typed data is sacred — the scan **adds**, it never **overwrites**:

- Manually typed fields are never overwritten by scan data.
- Newly found phones/emails become **new, deletable contact rows** (tagged `scan`) next to
  your existing ones. Rescans never duplicate them.
- Business name is blank-filled only. If the scanned name clearly differs from what you
  typed, a non-blocking amber alert appears ("wrong URL or a rebrand?") — you decide;
  nothing is auto-changed. Suffix differences like "LLC" don't trigger the alert.
- The SEO score, its breakdown, build type, site age, and the metadata panel always refresh
  on rescan — they describe the site's current state, not your input.
- Logging an activity never auto-advances the pipeline stage; the stage dropdown is fully
  manual.

## Tuning the scanner

Everything tunable lives in **`server/config.js`**:

- `VISION_MODEL` — the Anthropic model used to read staff pages from a screenshot
  (`claude-haiku-4-5` by default; bump to `claude-sonnet-5` if accuracy is short).
- `SEO_RUBRIC` — the point weights behind the 0–100 score.
- `PLATFORM_FINGERPRINTS` / `BOOKING_EMBED_HOSTS` — builder detection signatures.
- `STAFF_NAV_KEYWORDS` / `CONTACT_NAV_KEYWORDS` — which nav links the scanner follows.

The SEO score is our own heuristic (title/meta/H1/alt-text/canonical/schema/viewport/HTTPS)
— it is **not** a Google Lighthouse/PageSpeed score.

## Project layout

```
server/            Express API + scanner (Node)
  config.js        all scanner tunables in one place
  db.js            better-sqlite3 schema (crm.db)
  routes.js        REST endpoints (/api/...)
  scan/            scanner pipeline: render → fingerprint → SEO → age → contacts → staff → merge
src/               React 18 + Vite + Tailwind frontend
  shared/          constants shared by server + frontend (pipeline stages, etc.)
  pages/           list view (table/kanban) and prospect detail page
  components/      modals, table, kanban board, detail panels
crm.db             SQLite datastore (created on first run, gitignored)
```

## Troubleshooting

- **Scan fails with "Executable doesn't exist":** run `npx playwright install chromium`
  again (Playwright updates sometimes need a matching browser download). As an escape
  hatch, set `CHROMIUM_PATH=/path/to/chrome` in `.env` to point at any Chromium/Chrome
  binary.
- **"Domain registration / Wayback lookup unavailable":** those third-party lookups
  sometimes fail or rate-limit; the rest of the scan is unaffected. Rescan later.
- **Port already in use:** ports are set in `server/config.js` (API, 5177) and
  `vite.config.js` (frontend, 5173 + proxy target).
