import { SEO_RUBRIC } from '../config.js';

// Locked heuristic rubric (NOT Lighthouse/PageSpeed). Recomputed fresh on
// every rescan. Returns { score, breakdown } where breakdown keeps enough
// detail for the operator's "why did it score that" pitch ammunition.
export function scoreSeo(dom, isHttps) {
  const checks = {};

  const titleLen = (dom.title ?? '').trim().length;
  checks.title = {
    pass: titleLen >= 30 && titleLen <= 60,
    detail: dom.title ? `${titleLen} chars` : 'missing',
  };

  const descLen = (dom.metaDescription ?? '').trim().length;
  checks.metaDescription = {
    pass: descLen >= 120 && descLen <= 160,
    detail: dom.metaDescription ? `${descLen} chars` : 'missing',
  };

  checks.singleH1 = {
    pass: dom.h1s.length === 1,
    detail: `${dom.h1s.length} found`,
  };

  const coverage = dom.imgCount > 0 ? dom.imgWithAlt / dom.imgCount : 1;
  checks.altCoverage = {
    pass: coverage >= 0.999,
    partial: coverage, // scaled points
    detail: dom.imgCount > 0
      ? `${dom.imgWithAlt}/${dom.imgCount} images (${Math.round(coverage * 100)}%)`
      : 'no images',
  };

  checks.canonical = { pass: !!dom.canonical, detail: dom.canonical || 'missing' };
  checks.schema = {
    pass: dom.schemaTypes.length > 0,
    detail: dom.schemaTypes.length ? dom.schemaTypes.join(', ') : 'none',
  };
  checks.viewport = { pass: !!dom.viewport, detail: dom.viewport || 'missing' };
  checks.https = { pass: !!isHttps, detail: isHttps ? 'yes' : 'no' };

  let score = 0;
  const breakdown = {};
  for (const [key, rubric] of Object.entries(SEO_RUBRIC)) {
    const check = checks[key];
    const earned =
      check.partial !== undefined
        ? Math.round(rubric.points * check.partial)
        : check.pass
          ? rubric.points
          : 0;
    score += earned;
    breakdown[key] = {
      label: rubric.label,
      points: rubric.points,
      earned,
      pass: check.pass,
      detail: check.detail,
    };
  }

  return { score, breakdown };
}
