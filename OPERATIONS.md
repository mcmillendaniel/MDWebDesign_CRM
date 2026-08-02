# MD Web Design CRM — Operations Guide

Plain-language reference for running the CRM day to day and troubleshooting it
if something breaks. For a more technical/developer-oriented reference, see
[`README.md`](./README.md).

---

## 1. Activating the CRM

### Every day (after first-time setup is already done)

1. Open **Terminal**.
2. Paste this and press Enter:
   ```bash
   cd ~/MDWebDesign_CRM
   npm run dev
   ```
3. Wait until you see two lines like:
   ```
   [server] API listening on http://localhost:5177
   [web]     Local:   http://localhost:5173/
   ```
4. Open your browser to **http://localhost:5173**

**To stop it:** click into that Terminal window and press `Ctrl+C`. Closing the
Terminal window also stops it.

**Leave the Terminal window open** the whole time you're using the CRM — it's
running the actual program. The browser tab is just the display.

### First-time setup (only needed once, on a new computer)

```bash
git clone https://github.com/mcmillendaniel/MDWebDesign_CRM.git
cd MDWebDesign_CRM
npm install
npx playwright install chromium
npm run dev
```

Optional but recommended — enables full-accuracy staff-name reading on scans:

```bash
cp .env.example .env
open .env
```

Paste your Anthropic API key after `ANTHROPIC_API_KEY=`, save, and restart
`npm run dev`. Without a key the tool still works — staff results are just
labeled "low-confidence."

---

## 2. How It Works

The tool is two things glued together:

### A. The site scanner

On any prospect's page, paste their website URL and click **Run Scan** (or
**Rescan**). It renders the site in a real headless browser and pulls:

| What it finds | Notes |
|---|---|
| **Build type** | Squarespace, Wix, WordPress, GoDaddy, Webflow, Duda, Weebly, Shopify, a booking-widget-only page, or **"Custom / hand-built"** (no template signature found — the strongest signal that a prospect already paid for real work). |
| **SEO Score (0–100)** | Our own scoring rubric — title tag, meta description, single H1, image alt-text coverage, canonical tag, schema/JSON-LD, mobile viewport, HTTPS. Click "Why this score?" on the prospect page to see the breakdown. **This is not a Google PageSpeed/Lighthouse score.** |
| **Site age** | Two estimates: domain registration date and first Wayback Machine snapshot. Either can say "unavailable" if the lookup fails — the rest of the scan still completes. |
| **Staff names + credentials** | Pulled from the About/Team/Providers page. Names only, no bios or photos. |
| **Contact info** | Phones and emails found anywhere on the site, labeled by where they were found (header, footer, contact page, "text line," etc.). |

**A scan never overwrites anything you typed by hand.** New contacts it finds
are added as separate, deletable entries tagged "scan" — your original entry
stays untouched. The business name is only filled in if it was blank; if the
scanned name looks meaningfully different from what you typed, you'll see an
amber warning banner instead of a silent change (you decide what to do — nothing
changes on its own).

### B. The CRM

- **Prospect list** — table or kanban view, with search (business name,
  contact name, phone) and filters (pipeline stage, build type, SEO score
  range, lead score, last activity date). The table shows Build Type as a
  column too, and every column sorts.
- **Build type filter** — narrow the list to one platform ("show me everyone
  on Wix"), or pick **Not scanned yet** to find prospects still waiting on a
  scan. The dropdown only lists build types that actually exist in your data,
  so an option is never a dead end. Build type is filled in by the scan, so a
  prospect stays under "Not scanned yet" until you run one.
- **Prospect detail page** — everything about one prospect: scan results,
  contacts, staff, lead score, pipeline stage, and activity history.
- **Two separate scores, shown side by side:**
  - **Lead Score (1–5, manual)** — how good a prospect this is, your judgment.
  - **SEO Score (0–100, from the scan)** — how weak their current site is.
- **Pipeline stage (manual dropdown, 10 stages, in order):**
  1. Outreach in progress
  2. Meeting scheduled
  3. Awaiting contract
  4. Building site
  5. Review 1
  6. Fine tuning
  7. Review 2
  8. Final build
  9. Final review
  10. Contract paid / site live

  Changing this is always manual — logging a call or email never moves it
  for you.
- **Activity log** — open-ended history per prospect. Each entry is a Call,
  Text, DM, or Email, with a timestamp and notes. Calls also get a result
  (Left voicemail / Spoke to front desk / Spoke to DM / No answer).
- **Bulk import (CSV / Excel)** — **Import CSV / Excel** on the prospect list
  loads a `.csv`, `.tsv`, or `.xlsx` list of prospects. It **adds** to what's
  already there and skips any row that matches an existing prospect on name or
  website, so re-importing an updated sheet only brings in the new rows. You
  confirm the column mapping and see a preview before anything is saved.
  Imported prospects are not scanned automatically — run scans yourself.
  (Not to be confused with **Import JSON**, which is a full backup restore and
  replaces everything.)

---

## 3. If Something Breaks — Reference Info

### The essentials

| Item | Value |
|---|---|
| Project folder | `~/MDWebDesign_CRM` |
| Source code (GitHub) | https://github.com/mcmillendaniel/MDWebDesign_CRM |
| App in browser | http://localhost:5173 |
| Backend API (rarely needed directly) | http://localhost:5177 |
| Database file | `~/MDWebDesign_CRM/crm.db` (all prospect data lives here) |
| Settings / API key file | `~/MDWebDesign_CRM/.env` |
| Tech stack | Node.js + Express backend, SQLite database, React frontend, Playwright for site scanning, Anthropic API for staff-name reading |

### Your data is yours — back it up

The database is a single file (`crm.db`) on your computer only. There is no
cloud copy, so:

- Regularly click **Export JSON** on the prospect list page — it downloads a
  full backup file. Keep a few of these somewhere safe (cloud drive, external
  disk).
- **Import JSON replaces everything currently in the app** with the backup
  file's contents — only use it to restore from a backup or move to a new
  computer, and expect a confirmation prompt first.

### Common issues and fixes

**"npm: command not found" in Terminal**
Node.js isn't installed, or a Terminal window opened before it finished
installing. Download and fully run the installer from https://nodejs.org
(the LTS `.pkg`, double-click it and click through Continue → Agree →
Install), then **restart your computer**, then try again.

**Scan fails with "Executable doesn't exist" / browser-related error**
The headless browser Playwright needs got removed or never fully downloaded.
Run:
```bash
cd ~/MDWebDesign_CRM
npx playwright install chromium
```

**"Domain registration lookup unavailable" / "Wayback lookup unavailable"**
Those are third-party lookups (not ours) that occasionally fail or rate-limit.
The rest of the scan still works — just rescan later if you need those two
fields.

**Page won't load / "This site can't be reached" in the browser**
The Terminal window running `npm run dev` was closed, or the app was never
started. Reopen Terminal, run `cd ~/MDWebDesign_CRM && npm run dev`, wait for
both `[server]` and `[web]` lines, then reload the browser tab.

**"Port already in use" error on startup**
Another copy is already running somewhere (maybe an old Terminal window you
forgot about). Close other Terminal windows, or just restart your computer,
then try `npm run dev` again.

**Staff names are missing or labeled "low-confidence"**
No `ANTHROPIC_API_KEY` is set in `.env` (see First-time setup above), so it
fell back to a simpler detection method. Add a key and rescan for
better accuracy.

**A scanned business name doesn't match what's on the prospect page**
That's the intentional name-mismatch warning, not a bug — it's flagging that
the URL might be wrong, or that the site changed brands. Check the URL, fix
if needed, and dismiss the banner once resolved.

### Before asking for help, have ready

1. A screenshot of the error — both in the browser and in the Terminal
   window (Terminal errors are often the more useful ones).
2. What you were doing right before it happened.
3. Output of these two commands, run in `~/MDWebDesign_CRM`:
   ```bash
   node -v
   npm -v
   ```
4. Whether restarting the computer and retrying `npm run dev` fixes it (this
   resolves the majority of issues).

---

*Last reviewed: August 2026.*
