import { PLATFORM_FINGERPRINTS, BOOKING_EMBED_HOSTS } from '../config.js';

// Detect what the site was built on. Returns a display string.
// "Custom / hand-built" (no builder signature) is the highest-value signal —
// it means the prospect already paid for something real.
export function detectBuildType({ html, generator, networkUrls, bodyTextLength, iframeSrcs }) {
  const gen = generator || '';
  const haystack = html || '';
  const urls = networkUrls || [];

  for (const fp of PLATFORM_FINGERPRINTS) {
    if (fp.generator && fp.generator.test(gen)) return fp.name;
    if (fp.html?.some((sig) => haystack.includes(sig))) return fp.name;
    if (fp.network?.some((sig) => urls.some((u) => u.includes(sig)))) return fp.name;
  }

  // Booking-page-as-site: body dominated by a Vagaro/Boulevard/Mindbody/Square
  // embed with almost no other content.
  const embedSrcs = [...(iframeSrcs || []), ...urls];
  const hasBookingEmbed = BOOKING_EMBED_HOSTS.some((host) =>
    embedSrcs.some((u) => u.includes(host)),
  );
  if (hasBookingEmbed && (bodyTextLength ?? 0) < 800) {
    return 'Booking-page site (no real web presence)';
  }

  return 'Custom / hand-built';
}
