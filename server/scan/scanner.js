import { chromium } from 'playwright';
import { CONTACT_NAV_KEYWORDS } from '../config.js';
import { detectBuildType } from './fingerprint.js';
import { scoreSeo } from './seo.js';
import { lookupSiteAge } from './siteAge.js';
import { extractContacts, extractBusinessNames } from './contacts.js';
import { extractStaff } from './staff.js';

export function normalizeUrl(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) throw new Error('No URL provided');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

// One evaluate call gathers everything SEO/contact/nav related from the
// rendered DOM (template sites often build all of this client-side).
async function extractDom(page) {
  return page.evaluate(() => {
    const meta = (name) =>
      document.querySelector(`meta[name="${name}" i]`)?.getAttribute('content') ?? null;

    const schemaTypes = [];
    const schemaNames = [];
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const data = JSON.parse(script.textContent);
        const nodes = Array.isArray(data) ? data : data['@graph'] ? data['@graph'] : [data];
        for (const node of nodes) {
          if (node && node['@type']) {
            schemaTypes.push(...[].concat(node['@type']));
          }
          if (node && node.name) schemaNames.push(node.name);
        }
      } catch {
        schemaTypes.push('(unparseable JSON-LD)');
      }
    }

    const og = {};
    for (const m of document.querySelectorAll('meta[property^="og:"]')) {
      og[m.getAttribute('property')] = m.getAttribute('content');
    }

    const linkInfo = (a) => ({
      href: a.getAttribute('href') || '',
      text: (a.textContent || '').trim(),
      inHeader: !!a.closest('header, nav'),
      inFooter: !!a.closest('footer'),
    });

    const imgs = Array.from(document.images);

    // Nav dropdowns: an anchor whose <li> contains a nested list of sub-links
    // (how template sites usually render "Meet the Team" menus).
    const navDropdowns = [];
    for (const a of document.querySelectorAll('nav a, header a')) {
      const li = a.closest('li');
      const submenu = li?.querySelector('ul, ol');
      if (!submenu) continue;
      const subLinks = Array.from(submenu.querySelectorAll('a'))
        .map((s) => ({ text: (s.textContent || '').trim(), href: s.href }))
        .filter((s) => s.text);
      if (subLinks.length) {
        navDropdowns.push({ text: (a.childNodes[0]?.textContent || a.textContent || '').trim(), href: a.href, subLinks });
      }
    }

    return {
      title: document.title || null,
      metaDescription: meta('description'),
      generator: Array.from(document.querySelectorAll('meta[name="generator" i]'))
        .map((m) => m.getAttribute('content'))
        .filter(Boolean)
        .join(' | ') || null,
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
      h1s: Array.from(document.querySelectorAll('h1'))
        .map((h) => h.textContent.trim())
        .filter(Boolean),
      viewport: meta('viewport'),
      schemaTypes,
      schemaNames,
      og,
      imgCount: imgs.length,
      imgWithAlt: imgs.filter((i) => (i.getAttribute('alt') || '').trim()).length,
      telLinks: Array.from(document.querySelectorAll('a[href^="tel:"]')).map(linkInfo),
      mailtoLinks: Array.from(document.querySelectorAll('a[href^="mailto:"]')).map(linkInfo),
      links: Array.from(document.querySelectorAll('a[href]')).map((a) => ({
        text: (a.textContent || '').trim(),
        href: a.href,
      })),
      navDropdowns,
      iframeSrcs: Array.from(document.querySelectorAll('iframe[src]')).map((f) => f.src),
      bodyText: document.body?.innerText ?? '',
    };
  });
}

function findContactLink(links) {
  for (const keyword of CONTACT_NAV_KEYWORDS) {
    const hit = links.find((l) => l.text.toLowerCase().trim() === keyword)
      || links.find((l) => l.text.toLowerCase().includes(keyword));
    if (hit && /^https?:/i.test(hit.href)) return hit;
  }
  return null;
}

// Full scan of one prospect URL. Every sub-step degrades gracefully —
// warnings are collected instead of failing the whole scan.
export async function runScan(inputUrl) {
  const url = normalizeUrl(inputUrl);
  const warnings = [];

  const browser = await chromium.launch({
    headless: true,
    // Optional override for machines where Playwright's managed browser
    // download isn't available.
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const networkUrls = new Set();
    page.on('request', (req) => networkUrls.add(req.url()));

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    // Give client-side builders (Wix/Squarespace) a moment to render content.
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});

    const finalUrl = page.url();
    const html = await page.content();
    const dom = await extractDom(page);

    const buildType = detectBuildType({
      html,
      generator: dom.generator,
      networkUrls: [...networkUrls],
      bodyTextLength: dom.bodyText.replace(/\s+/g, ' ').length,
      iframeSrcs: dom.iframeSrcs,
    });

    const isHttps = finalUrl.startsWith('https:');
    const seo = scoreSeo(dom, isHttps);

    const viewSourceMeta = {
      title: dom.title,
      metaDescription: dom.metaDescription,
      canonical: dom.canonical,
      h1s: dom.h1s,
      h1Count: dom.h1s.length,
      viewport: dom.viewport,
      schemaPresent: dom.schemaTypes.length > 0,
      schemaTypes: dom.schemaTypes,
      https: isHttps,
      altCoverage: dom.imgCount > 0 ? Math.round((dom.imgWithAlt / dom.imgCount) * 100) : null,
      ogTags: dom.og,
      generator: dom.generator,
    };

    const names = extractBusinessNames(dom);
    let contacts = extractContacts(dom, 'Homepage');

    // Contact page — visited before the staff page since staff extraction
    // may leave the browser on a different URL.
    const contactLink = findContactLink(dom.links);
    if (contactLink && contactLink.href !== finalUrl) {
      try {
        await page.goto(contactLink.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
        const contactDom = await extractDom(page);
        contacts = contacts.concat(extractContacts(contactDom, 'Contact page'));
      } catch (err) {
        warnings.push(`Could not open contact page: ${err.message}`);
      }
    }

    const staffResult = await extractStaff(page, dom, warnings);

    // Staff page can also expose contact info (direct lines, booking emails).
    if (staffResult.pageUrl) {
      try {
        const staffDom = await extractDom(page);
        contacts = contacts.concat(extractContacts(staffDom, 'Team page'));
      } catch {
        /* non-fatal */
      }
    }

    // Dedupe across pages (first occurrence keeps its label).
    const seen = new Set();
    contacts = contacts.filter((c) => {
      const key = `${c.type}:${c.type === 'phone' ? c.value.replace(/\D+/g, '') : c.value.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const siteAge = await lookupSiteAge(finalUrl);
    if (!siteAge.domainRegistered) warnings.push('Domain registration lookup unavailable.');
    if (!siteAge.firstWaybackSnapshot) warnings.push('Wayback Machine lookup unavailable.');

    return {
      url,
      finalUrl,
      scannedAt: new Date().toISOString(),
      buildType,
      seoScore: seo.score,
      seoBreakdown: seo.breakdown,
      viewSourceMeta,
      siteAge,
      businessName: names.businessName,
      secondaryName: names.secondaryName,
      contacts,
      staff: staffResult.staff,
      staffMethod: staffResult.method,
      staffConfidence: staffResult.confidence,
      warnings,
    };
  } finally {
    await browser.close();
  }
}
