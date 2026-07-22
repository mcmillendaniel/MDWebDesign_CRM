// All scanner tunables in one place: vision model, SEO rubric weights,
// platform fingerprint table, nav/credential keywords.

export const SERVER_PORT = 5177;

// Swappable vision model for staff extraction. Haiku is cheap and usually
// enough; bump to 'claude-sonnet-5' if staff accuracy comes up short.
export const VISION_MODEL = 'claude-haiku-4-5';

// SEO rubric (locked). Total = 100. altCoverage is scaled by the % of <img>
// tags with non-empty alt text; every other check is all-or-nothing.
export const SEO_RUBRIC = {
  title: { points: 15, label: 'Title tag present and 30–60 chars' },
  metaDescription: { points: 15, label: 'Meta description present and 120–160 chars' },
  singleH1: { points: 10, label: 'Exactly one <h1>' },
  altCoverage: { points: 15, label: 'Image alt-text coverage' },
  canonical: { points: 10, label: 'Canonical tag present' },
  schema: { points: 15, label: 'Schema / JSON-LD present' },
  viewport: { points: 10, label: 'Viewport meta present (mobile-ready)' },
  https: { points: 10, label: 'Served over HTTPS' },
};

// Builder fingerprints, checked in order. `generator` is matched against the
// <meta name="generator"> content; `html` substrings against the rendered
// HTML; `network` substrings against every request URL the page made.
// One hit on any signal counts as a match.
export const PLATFORM_FINGERPRINTS = [
  {
    name: 'Squarespace',
    generator: /squarespace/i,
    html: ['static1.squarespace.com', 'class="sqs-', "class='sqs-"],
    network: ['squarespace.com', 'squarespace-cdn.com'],
  },
  {
    name: 'Wix',
    generator: /wix\.com/i,
    html: ['static.wixstatic.com', 'wix-code', 'wixui-'],
    network: ['wixstatic.com', 'parastorage.com', 'wixsite.com'],
  },
  {
    name: 'WordPress',
    generator: /^wordpress/i,
    html: ['wp-content', 'wp-includes'],
    network: ['/wp-content/', '/wp-includes/'],
  },
  {
    name: 'GoDaddy (Websites + Marketing)',
    generator: /godaddy/i,
    html: ['img1.wsimg.com'],
    network: ['wsimg.com', 'godaddysites.com'],
  },
  {
    name: 'Webflow',
    generator: /webflow/i,
    html: ['assets.website-files.com', '.webflow.io', 'data-wf-page', 'data-wf-site'],
    network: ['website-files.com'],
  },
  {
    name: 'Duda',
    generator: /duda/i,
    html: ['irp.cdn-website.com', 'dudamobile'],
    network: ['cdn-website.com', 'dudaone.com'],
  },
  {
    name: 'Weebly',
    generator: /weebly/i,
    html: ['.weebly.com'],
    network: ['weebly.com', 'editmysite.com'],
  },
  {
    name: 'Shopify',
    generator: /shopify/i,
    html: ['cdn.shopify.com', 'Shopify.theme'],
    network: ['cdn.shopify.com', 'myshopify.com'],
  },
];

// Booking-widget providers. A page dominated by one of these embeds with
// little other content gets flagged "Booking-page site (no real web presence)".
export const BOOKING_EMBED_HOSTS = [
  'vagaro.com',
  'joinblvd.com',
  'boulevard.io',
  'blvd.co',
  'mindbodyonline.com',
  'healcode.com',
  'squareup.com',
  'square.site',
];

// Nav-link text that likely leads to a staff / team page (checked in priority
// order — more specific first, generic "about" last).
export const STAFF_NAV_KEYWORDS = [
  'meet the doctors',
  'meet the team',
  'meet our team',
  'our providers',
  'providers',
  'our team',
  'team',
  'our staff',
  'staff',
  'about us',
  'about',
];

export const CONTACT_NAV_KEYWORDS = ['contact us', 'contact', 'locations', 'location'];

// Credential tokens used by the no-API-key heuristic and dropdown-name test.
export const CREDENTIAL_RE =
  /\b(M\.?D\.?|D\.?O\.?|N\.?P\.?|PA-?C|R\.?N\.?|B\.?S\.?N\.?|FNP(?:-[BC])?|AGNP|APRN|CRNA|DNP|CANS|CME|L\.?M\.?E\.?|L\.?E\.?|esthetician|aesthetician|master injector|injector|nurse practitioner|physician assistant|registered nurse|medical director)\b/i;
