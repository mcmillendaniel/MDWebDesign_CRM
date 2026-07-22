// Business-name comparison for the §4 name-difference alert.
// "Radiance Med Spa" vs "Radiance Med Spa LLC" → same core, no alert.
// "Radiance Med Spa" vs "Glow Aesthetics" → alert.

const SUFFIX_WORDS = new Set([
  'llc', 'inc', 'pllc', 'pc', 'pa', 'co', 'company', 'corp', 'corporation',
  'the', 'a', 'of', 'and', '&', 'at',
  'med', 'spa', 'medspa', 'medical', 'medicine',
  'aesthetics', 'aesthetic', 'esthetics', 'esthetic',
  'wellness', 'clinic', 'clinics', 'center', 'centre', 'institute', 'studio',
  'skin', 'skincare', 'laser', 'rejuvenation', 'dermatology', 'health',
]);

export function normalizeBusinessName(name) {
  const words = String(name ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const core = words.filter((w) => !SUFFIX_WORDS.has(w));
  // A name made entirely of generic words ("The Med Spa") would normalize to
  // nothing — fall back to the full cleaned name in that case.
  return (core.length ? core : words).join(' ');
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n];
}

export function namesMatch(typedName, scannedName) {
  const a = normalizeBusinessName(typedName);
  const b = normalizeBusinessName(scannedName);
  if (!a || !b) return true; // nothing meaningful to compare — don't alert
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const distance = levenshtein(a, b);
  const similarity = 1 - distance / Math.max(a.length, b.length);
  return similarity >= 0.8;
}
