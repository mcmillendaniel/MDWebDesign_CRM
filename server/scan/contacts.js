// Contact extraction from a rendered page. Capture everything, label
// best-effort, dedupe — the operator curates afterwards. No smart
// owner-vs-frontdesk detection by design.

const PHONE_RE = /(?:\+?1[\s.\-]?)?\(?\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4}/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

const phoneDigits = (s) => String(s).replace(/\D+/g, '');

function formatPhone(raw) {
  let d = phoneDigits(raw);
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return raw.trim();
}

function isPlausiblePhone(raw) {
  const d = phoneDigits(raw);
  return d.length === 10 || (d.length === 11 && d.startsWith('1'));
}

// pageLabel is e.g. "Homepage" / "Contact page" / "Team page".
export function extractContacts(dom, pageLabel) {
  const found = [];

  for (const link of dom.telLinks) {
    const raw = decodeURIComponent(link.href.replace(/^tel:/i, ''));
    if (!isPlausiblePhone(raw)) continue;
    const label = link.inHeader ? 'Main / header' : link.inFooter ? 'Footer' : pageLabel;
    found.push({ type: 'phone', value: formatPhone(raw), label });
  }

  for (const link of dom.mailtoLinks) {
    const raw = decodeURIComponent(link.href.replace(/^mailto:/i, '')).split('?')[0].trim();
    if (!EMAIL_RE.test(raw)) continue;
    EMAIL_RE.lastIndex = 0;
    const label = link.inFooter ? 'Footer' : link.inHeader ? 'Main / header' : pageLabel;
    found.push({ type: 'email', value: raw, label });
  }

  const text = dom.bodyText || '';
  for (const match of text.matchAll(PHONE_RE)) {
    if (!isPlausiblePhone(match[0])) continue;
    // "Text line" label when the word "text" appears shortly before the number.
    const before = text.slice(Math.max(0, match.index - 40), match.index);
    const label = /\btext(?:ing)?\b/i.test(before) ? 'Text line' : pageLabel;
    found.push({ type: 'phone', value: formatPhone(match[0]), label });
  }

  for (const match of text.matchAll(EMAIL_RE)) {
    const value = match[0];
    // Skip asset filenames that look like emails (logo@2x.png etc.)
    if (/\.(png|jpe?g|gif|webp|svg|css|js)$/i.test(value)) continue;
    found.push({ type: 'email', value, label: pageLabel });
  }

  // Dedupe within this page; prefer the more specific label (first wins —
  // tel:/mailto: links were pushed before regex hits).
  const seen = new Set();
  return found.filter((c) => {
    const key = `${c.type}:${c.type === 'phone' ? phoneDigits(c.value) : c.value.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

import { namesMatch } from './nameMatch.js';

// Business name from og:site_name, schema name, or <title>.
// If two CLEARLY different names appear, the second becomes secondaryName —
// "Radiance Med Spa" vs "Radiance Med Spa LLC" is the same name, not a DBA.
export function extractBusinessNames(dom) {
  const candidates = [];
  if (dom.og['og:site_name']) candidates.push(dom.og['og:site_name'].trim());
  for (const name of dom.schemaNames) {
    if (name) candidates.push(String(name).trim());
  }
  if (dom.title) {
    // "Radiance Med Spa | Botox in Raleigh" -> "Radiance Med Spa"
    const first = dom.title.split(/\s*[|–—·:]\s*/)[0].trim();
    if (first && first.length <= 60) candidates.push(first);
  }

  const unique = [];
  for (const c of candidates) {
    if (!c || !c.replace(/[^a-zA-Z0-9]+/g, '')) continue;
    if (!unique.some((u) => namesMatch(u, c))) unique.push(c);
  }

  return {
    businessName: unique[0] ?? null,
    secondaryName: unique[1] ?? null,
  };
}
