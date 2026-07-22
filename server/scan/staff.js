import Anthropic from '@anthropic-ai/sdk';
import { VISION_MODEL, STAFF_NAV_KEYWORDS, CREDENTIAL_RE } from '../config.js';

// Staff extraction: names + credentials only, never individual bio pages.
//
// 1. If the About/Team nav item is a dropdown whose sub-links are people
//    ("Dr. Jane Smith", "Jane Smith, PA-C"), capture those directly.
// 2. Otherwise render the team-grid page and send a screenshot to the
//    Anthropic vision API (reads photo-card grids far better than tag parsing).
// 3. No ANTHROPIC_API_KEY -> rendered-DOM heuristic, labeled low-confidence.

const STAFF_JSON_SCHEMA = {
  type: 'object',
  properties: {
    staff: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          credential: {
            type: 'string',
            description: 'Professional credential (MD, NP, PA-C, RN, esthetician, ...). Empty string if none shown.',
          },
        },
        required: ['name', 'credential'],
        additionalProperties: false,
      },
    },
  },
  required: ['staff'],
  additionalProperties: false,
};

const VISION_PROMPT =
  "List every staff member's name and professional credential (Dr., MD, NP, PA-C, RN, esthetician, etc.) visible on this page. " +
  'Include people shown in photo cards, grids, and "Meet the Team" style layouts. ' +
  'Use an empty string for credential when none is shown. Do not invent names — if no staff members are visible, return an empty list.';

function looksLikePersonName(text) {
  const t = text.trim();
  if (!t || t.length > 50) return false;
  if (/^dr\.?\s+\S/i.test(t)) return true;
  if (/,\s*\S/.test(t) && CREDENTIAL_RE.test(t)) return true;
  // Two-to-four capitalized words, none of them nav-ish
  if (/\b(team|about|staff|provider|service|gallery|contact|location|book|shop|blog|faq|price|special|member)/i.test(t)) return false;
  return /^[A-Z][\w'’.\-]+(\s+[A-Z][\w'’.\-]+){1,3}$/.test(t);
}

function parseNameCredential(text) {
  const t = text.trim().replace(/\s+/g, ' ');
  const commaIdx = t.indexOf(',');
  if (commaIdx > 0) {
    return { name: t.slice(0, commaIdx).trim(), credential: t.slice(commaIdx + 1).trim() };
  }
  return { name: t, credential: '' };
}

// Find the most promising staff-page nav link; returns { link, subPeople }.
export function findStaffNav(links, navDropdowns) {
  for (const keyword of STAFF_NAV_KEYWORDS) {
    // Dropdowns first — their sub-links are often the people themselves.
    const dd = navDropdowns.find((d) => d.text.toLowerCase().includes(keyword));
    if (dd) {
      const people = dd.subLinks.filter((s) => looksLikePersonName(s.text));
      // "usually the person" — require the submenu to be mostly people before
      // trusting it, otherwise fall through to visiting the page itself.
      if (people.length >= 2 && people.length >= dd.subLinks.length / 2) {
        return { link: dd, subPeople: people };
      }
      return { link: dd, subPeople: null };
    }
    const plain = links.find((l) => l.text.toLowerCase().trim() === keyword)
      || links.find((l) => l.text.toLowerCase().includes(keyword));
    if (plain) return { link: plain, subPeople: null };
  }
  return null;
}

export function staffFromDropdown(subPeople) {
  return {
    staff: subPeople.map((s) => parseNameCredential(s.text)),
    method: 'nav-dropdown',
    confidence: null,
  };
}

async function screenshotPage(page) {
  const bodyHeight = await page.evaluate(() => document.body?.scrollHeight ?? 0);
  const options = { type: 'jpeg', quality: 65 };
  if (bodyHeight > 6000) {
    // Cap very tall pages so the image stays within API limits.
    options.clip = { x: 0, y: 0, width: 1280, height: 6000 };
  } else {
    options.fullPage = true;
  }
  const buf = await page.screenshot(options);
  return buf.toString('base64');
}

async function staffViaVision(page) {
  const client = new Anthropic();
  const imageData = await screenshotPage(page);
  const res = await client.messages.create({
    model: VISION_MODEL,
    max_tokens: 2000,
    output_config: { format: { type: 'json_schema', schema: STAFF_JSON_SCHEMA } },
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageData } },
          { type: 'text', text: VISION_PROMPT },
        ],
      },
    ],
  });
  const text = res.content.find((b) => b.type === 'text')?.text ?? '{"staff":[]}';
  const parsed = JSON.parse(text);
  const staff = (parsed.staff || [])
    .map((s) => ({ name: String(s.name || '').trim(), credential: String(s.credential || '').trim() }))
    .filter((s) => s.name);
  return { staff, method: 'vision', confidence: null };
}

// Fallback when no API key is set: title-case lines near credential keywords.
export async function staffViaHeuristic(page) {
  const lines = await page.evaluate(() =>
    (document.body?.innerText ?? '').split('\n').map((l) => l.trim()).filter(Boolean),
  );
  const staff = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 60) continue;
    const { name, credential } = parseNameCredential(line);
    if (!looksLikePersonName(name)) continue;
    let cred = credential;
    // Credential often sits on the next line of the card ("Jane Smith" / "PA-C").
    if (!cred && lines[i + 1] && lines[i + 1].length <= 60 && CREDENTIAL_RE.test(lines[i + 1])) {
      cred = lines[i + 1];
    }
    if (!cred && !/^dr\.?\s/i.test(name)) continue; // require some credential signal
    if (!staff.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      staff.push({ name, credential: cred });
    }
  }
  return { staff, method: 'heuristic', confidence: 'low-confidence (no API key)' };
}

// Main entry. `page` is already on the homepage; may navigate away.
export async function extractStaff(page, dom, warnings) {
  const nav = findStaffNav(dom.links, dom.navDropdowns);
  if (!nav) return { staff: [], method: 'none', confidence: null, pageUrl: null };

  if (nav.subPeople) {
    return { ...staffFromDropdown(nav.subPeople), pageUrl: null };
  }

  const href = nav.link.href;
  if (!href) return { staff: [], method: 'none', confidence: null, pageUrl: null };

  try {
    await page.goto(href, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  } catch (err) {
    warnings.push(`Could not open staff page ${href}: ${err.message}`);
    return { staff: [], method: 'none', confidence: null, pageUrl: href };
  }

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      return { ...(await staffViaVision(page)), pageUrl: href };
    } catch (err) {
      warnings.push(`Vision staff extraction failed (${err.message}); used DOM heuristic instead.`);
    }
  } else {
    warnings.push('No ANTHROPIC_API_KEY set — staff list extracted with the low-confidence DOM heuristic.');
  }
  const heuristic = await staffViaHeuristic(page);
  if (!heuristic.confidence) heuristic.confidence = 'low-confidence (heuristic)';
  return { ...heuristic, pageUrl: href };
}
