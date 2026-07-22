// Both values are approximations and the UI labels them "estimate".
// Either lookup failing must never block the rest of the scan — each one
// resolves to null on failure and the UI shows "unavailable".

const TIMEOUT_MS = 12000;

async function fetchJson(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

// Domain registration date via RDAP — the modern WHOIS replacement, works
// over plain HTTPS (port-43 WHOIS is often blocked/rate-limited).
async function domainRegistered(domain) {
  const data = await fetchJson(`https://rdap.org/domain/${domain}`);
  const event = (data.events || []).find((e) => e.eventAction === 'registration');
  return event?.eventDate ?? null;
}

// First Wayback Machine snapshot via the CDX API.
async function firstWaybackSnapshot(domain) {
  const data = await fetchJson(
    `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}&output=json&limit=1&fl=timestamp`,
  );
  const ts = data?.[1]?.[0]; // row 0 is the header
  if (!ts || ts.length < 8) return null;
  return `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
}

export async function lookupSiteAge(pageUrl) {
  let domain;
  try {
    domain = new URL(pageUrl).hostname.replace(/^www\./, '');
  } catch {
    return { domainRegistered: null, firstWaybackSnapshot: null };
  }
  const [registered, wayback] = await Promise.all([
    domainRegistered(domain).catch(() => null),
    firstWaybackSnapshot(domain).catch(() => null),
  ]);
  return { domainRegistered: registered, firstWaybackSnapshot: wayback };
}
