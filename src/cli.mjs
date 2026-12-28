// Agent-friendly LiveFrame CLI runtime.
// Zero runtime dependencies; Node 20+ ESM.
// Exported runCli(argv, io) supports full dependency injection for deterministic testing.

import { writeFile as fsWriteFile } from 'node:fs/promises';
import {
  COUNTRY_CODES,
  DEFAULT_BASE_URL,
  EXIT_CODES,
  PKG_NAME,
  PKG_VERSION,
  PLATFORMS,
  buildCapabilities,
} from './constants.mjs';
import { buildBrandBriefLink, buildCreatorDraftLink } from './links.mjs';
import { calculatePricing, parsePositiveInt } from './pricing.mjs';

const BOOLEAN_FLAGS = new Set(['json', 'human', 'dry-run', 'help', 'version', 'refresh']);
const VALUE_FLAGS = new Set([
  'fields',
  'limit',
  'out',
  'base-url',
  'search',
  'platform',
  'category',
  'handle',
  'yes',
  'no',
  'from',
  'price',
  'videos',
  'rate',
  'creators',
  'plan',
  'to',
  'what',
  'pay',
  'due',
  'posts',
  'ads',
  'paid',
  'niche',
  'country',
  'side',
  'ref',
  'token',
  'kind',
  'title',
  'hook',
  'headline',
  'body',
  'cta',
  'deliverables',
  'forbidden',
]);
const FORBIDDEN_SECRET_FLAGS = new Set([
  'email',
  'password',
  'passwd',
  'pass',
  'code',
  'otp',
  'bank',
  'card',
  'ssn',
  'secret',
]);

const LOCAL_GUARANTEE_PATTERNS = [
  { label: 'guaranteed multiplier claim', re: /\bguaranteed\s+\d+\s*x\b/i },
  { label: '100% risk free claim', re: /\b100%\s*risk[\s-]*free\b/i },
  { label: 'guaranteed outcome claim', re: /\bguaranteed\s+(results|returns|income|profit|views|sales|growth|money)\b/i },
  { label: 'medical cure claim', re: /\b(cures?|cured|curing)\b/i },
  { label: 'get rich overnight claim', re: /\bget\s+rich\s+(overnight|fast|quick)\b/i },
  { label: 'zero risk claim', re: /\b(zero|no)\s+risk\s+at\s+all\b/i },
  { label: 'instant miracle claim', re: /\binstant\s+miracle\b/i },
];

const LOCAL_VAGUE_HOOK_PATTERNS = [
  /\bcheck\s+this\s+out\b/i,
  /\bamazing\s+product\b/i,
  /\bbest\s+ever\b/i,
  /\bgame\s+changer\b/i,
  /\bclick\s+here\b/i,
  /\bnew\s+post\b/i,
  /\bawesome\s+(brand|app|product|tool)\b/i,
];

const LOCAL_CTA_VERBS_RE = /\b(try|start|shop|get|claim|download|sign\s+up|join|book|learn|visit|watch|comment|dm|save|share|grab|test|explore|see|compare|switch|click|tap|link\s+in\s+bio|use\s+code|order|subscribe|follow|configure|buy|apply|register)\b/i;
const LOCAL_SPECIFIC_HOOK_RE = /\b(how|why|stop|instead|before|after|under|without|tested|built|saved|switched|compare|real|mistake|secret|step|minutes|seconds|days|hours|cost|price|free)\b/i;
const LOCAL_PLATFORM_DISPLAY_NAMES = Object.freeze({
  tiktok: 'TikTok',
  youtube: 'YouTube',
  yt: 'YouTube',
  instagram: 'Instagram',
  ig: 'Instagram',
  meta: 'Meta',
  facebook: 'Facebook',
  fb: 'Facebook',
  x: 'X',
  twitter: 'X',
  twitch: 'Twitch',
  kick: 'Kick',
  other: 'Other',
});

function pluralLocal(n, singular, pluralWord = `${singular}s`) {
  return Number(n) === 1 ? singular : pluralWord;
}

function joinListLocal(items) {
  if (items.length <= 1) return items[0] || '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function formatPlatformLocal(platform) {
  const raw = cleanTextLocal(platform, 40);
  if (!raw) return '';
  const mapped = LOCAL_PLATFORM_DISPLAY_NAMES[raw.toLowerCase()];
  if (mapped) return mapped;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function setTrimmedArg(target, key, raw) {
  if (raw === undefined || raw === null) return;
  const trimmed = String(raw).trim();
  if (trimmed) target[key] = trimmed;
}

function stripDashesLocal(value) {
  return String(value ?? '').replace(/[\u2013\u2014]/g, '-');
}

function cleanTextLocal(value, maxLen) {
  const s = stripDashesLocal(typeof value === 'string' ? value : '')
    .replace(/\r\n?/g, '\n')
    .trim();
  return s.length > maxLen ? s.slice(0, maxLen).trim() : s;
}

function clampLocal(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function scoreHookAndBriefLocal(input, forbiddenClaims = []) {
  const req = input && typeof input === 'object' ? input : {};
  const subjectKind = ['brief', 'hook', 'ad_variant'].includes(req.subject_kind)
    ? req.subject_kind
    : 'hook';
  const title = cleanTextLocal(req.title, 300);
  const hook = cleanTextLocal(req.hook, 500);
  const headline = cleanTextLocal(req.headline, 300);
  const body = cleanTextLocal(req.body, 4000);
  const cta = cleanTextLocal(req.cta, 300);
  const platformRaw = cleanTextLocal(req.platform, 40);
  const deliverables = cleanTextLocal(req.deliverables, 2000);
  const claims = Array.isArray(forbiddenClaims)
    ? [...new Set(forbiddenClaims.map((c) => cleanTextLocal(c, 200)).filter(Boolean))]
    : [];

  const combinedText = [title, hook, headline, body, cta, deliverables].filter(Boolean).join(' ');
  const combinedLower = combinedText.toLowerCase();
  const blockers = [];
  const fixes = [];
  const matchedForbiddenClaims = [];

  let complianceScore = 25;
  for (const claim of claims) {
    if (combinedLower.includes(claim.toLowerCase())) {
      matchedForbiddenClaims.push(claim);
    }
  }
  if (matchedForbiddenClaims.length > 0) {
    complianceScore = 0;
    blockers.push(`Contains forbidden claim: ${matchedForbiddenClaims.join(', ')}.`);
    fixes.push(`Remove forbidden claims (${matchedForbiddenClaims.join(', ')}) and replace them with approved product facts.`);
  }
  const baselineHits = [];
  for (const pattern of LOCAL_GUARANTEE_PATTERNS) {
    if (pattern.re.test(combinedText)) baselineHits.push(pattern.label);
  }
  if (baselineHits.length > 0) {
    complianceScore = Math.max(0, complianceScore - 15);
    fixes.push(`Replace unverified guarantee language (${baselineHits.join(', ')}) with specific, verifiable proof.`);
  }
  const complianceStatus = matchedForbiddenClaims.length > 0 ? 'fail' : complianceScore >= 20 ? 'pass' : 'warn';
  const complianceNote = matchedForbiddenClaims.length > 0
    ? `Blocked by ${matchedForbiddenClaims.length} forbidden claim ${pluralLocal(matchedForbiddenClaims.length, 'match', 'matches')}.`
    : baselineHits.length > 0
      ? `Flagged risky guarantee language: ${baselineHits.join(', ')}.`
      : 'No forbidden claims or unverified guarantees detected.';

  const opening = hook || headline || title || body.split(/[.!?\n]/)[0].trim();
  const openingWords = opening ? opening.split(/\s+/).filter(Boolean) : [];
  let hookScore = 0;
  let hookNote = '';
  if (!opening) {
    hookNote = 'Missing opening hook or headline.';
    fixes.push('Write a concrete opening hook (4 to 18 words) stating the problem, proof, or payoff up front.');
  } else {
    if (openingWords.length >= 4 && openingWords.length <= 18) hookScore += 10;
    else if (openingWords.length >= 2 && openingWords.length <= 28) {
      hookScore += 6;
      fixes.push(
        openingWords.length < 4
          ? 'Expand the opening hook to 4 to 18 words so the value proposition is clear.'
          : 'Tighten the opening hook to under 18 words so viewers grasp the angle in the first 2 seconds.'
      );
    } else {
      hookScore += 2;
      fixes.push('Rewrite the opening hook into a punchy 4 to 18 word line.');
    }
    const hasNumber = /\d/.test(opening);
    const hasSpecificCue = LOCAL_SPECIFIC_HOOK_RE.test(opening);
    const hasDirectAddress = /\b(you|your|we|i|my)\b|\?/i.test(opening);
    if (hasNumber) hookScore += 5;
    if (hasSpecificCue) hookScore += 4;
    if (hasDirectAddress) hookScore += 3;
    if (!hasNumber && !hasSpecificCue) {
      fixes.push('Add a concrete number, timeframe, or specific outcome to make the opening hook stand out.');
    }
    const lettersOnly = opening.replace(/[^a-zA-Z]/g, '');
    const upperOnly = opening.replace(/[^A-Z]/g, '');
    const tooMuchCaps = lettersOnly.length >= 8 && upperOnly.length / lettersOnly.length > 0.65;
    if (!tooMuchCaps) hookScore += 3;
    else fixes.push('Avoid all-caps hooks; use natural sentence case for better readability.');
    if (LOCAL_VAGUE_HOOK_PATTERNS.some((re) => re.test(opening))) {
      hookScore = Math.max(2, hookScore - 8);
      fixes.push('Replace generic hype phrasing with a concrete user problem or real product proof.');
    }
    hookScore = clampLocal(hookScore, 0, 25);
    hookNote = hookScore >= 19
      ? `Clear ${openingWords.length}-word opening with concrete specificity.`
      : `Opening (${openingWords.length} ${pluralLocal(openingWords.length, 'word')}) could be sharper and more specific.`;
  }
  const hookStatus = hookScore >= 19 ? 'pass' : hookScore >= 12 ? 'warn' : 'fail';

  const knowledgeUsed = claims.length > 0;
  const brandScore = 12;
  const brandStatus = 'warn';
  const brandNote = knowledgeUsed
    ? 'Checked against supplied local forbidden claims. Connect Workspace to check against your saved Brand Knowledge Hub.'
    : 'Brand Knowledge Hub not connected. Pass LIVEFRAME_WORKSPACE_TOKEN or LIVEFRAME_TOKEN to verify brand facts and rules.';
  if (!knowledgeUsed) {
    fixes.push('Complete your Brand Knowledge Hub or pass --forbidden for custom claim checks.');
  }

  let ctaScore = 0;
  const hasExplicitCta = cta.length > 0;
  const ctaTooLong = hasExplicitCta && cta.length > 80;
  const briefCtaText = [cta, body, deliverables, title].filter(Boolean).join(' ');
  const hasBriefCta = subjectKind === 'brief' && (hasExplicitCta || LOCAL_CTA_VERBS_RE.test(briefCtaText));
  const hasActionInBody = subjectKind === 'brief'
    ? hasBriefCta
    : LOCAL_CTA_VERBS_RE.test([cta, body, hook].filter(Boolean).join(' '));

  if (subjectKind === 'brief') {
    if (ctaTooLong) {
      ctaScore += 5;
      fixes.push('Shorten the CTA to 80 characters or fewer so it fits ad button and caption limits.');
    } else if (hasBriefCta) {
      ctaScore += 9;
    } else {
      fixes.push('Add one clear call to action telling viewers what to do next.');
    }
  } else if (hasExplicitCta && !ctaTooLong) {
    ctaScore += 9;
  } else if (ctaTooLong) {
    ctaScore += 5;
    fixes.push('Shorten the CTA to 80 characters or fewer so it fits ad button and caption limits.');
  } else if (hasActionInBody) {
    ctaScore += 5;
    fixes.push('Set an explicit CTA field so the viewer action is unmistakable.');
  } else {
    fixes.push('Add one clear call to action telling viewers what to do next.');
  }

  let platformFitOk = true;
  const platformKey = platformRaw.toLowerCase();
  const platformLabel = formatPlatformLocal(platformRaw);
  if (!platformKey) {
    ctaScore += 3;
    fixes.push('Select a target platform so length and creative guardrails can be checked.');
  } else {
    const tooLongForX = platformKey === 'x' && combinedText.length > 280;
    const tooLongHookYt = platformKey === 'youtube' && opening.length > 100;
    const tooLongMetaHeadline = (platformKey === 'meta' || platformKey === 'instagram') && headline.length > 125;
    const tooLongAdPrimary = subjectKind === 'ad_variant' && body.length > 1000;
    if (tooLongForX || tooLongHookYt || tooLongMetaHeadline || tooLongAdPrimary) {
      platformFitOk = false;
      ctaScore += 2;
      fixes.push(`Trim copy to match ${platformLabel} length guardrails.`);
    } else {
      ctaScore += 6;
    }
  }
  ctaScore = clampLocal(ctaScore, 0, 15);
  const ctaStatus = ctaScore >= 12 ? 'pass' : ctaScore >= 8 ? 'warn' : 'fail';
  const ctaPresent = subjectKind === 'brief' ? hasBriefCta : hasExplicitCta;
  let ctaNote = '';
  if (ctaScore >= 12 && platformFitOk && platformKey) {
    ctaNote = `Clear CTA and copy length fits ${platformLabel} guardrails.`;
  } else if (!ctaPresent && !hasActionInBody) {
    ctaNote = platformKey
      ? 'No clear call to action detected.'
      : 'No clear call to action detected. Specify a target platform to check length guardrails.';
  } else if (!platformFitOk) {
    ctaNote = `Copy exceeds recommended ${platformLabel} length limits.`;
  } else if (ctaTooLong) {
    ctaNote = platformKey
      ? 'Shorten the CTA to 80 characters or fewer.'
      : 'Shorten the CTA to 80 characters or fewer and specify a target platform.';
  } else if (!platformKey) {
    ctaNote = ctaPresent
      ? 'Clear CTA detected. Specify a target platform to check length guardrails.'
      : 'Add a concise CTA and specify a target platform.';
  } else {
    ctaNote = 'Set an explicit CTA field so the viewer action is unmistakable.';
  }

  let rightsScore = 0;
  let rightsStatus = 'pass';
  let rightsNote = '';
  if (subjectKind === 'ad_variant') {
    rightsScore = 8;
    rightsStatus = 'warn';
    rightsNote = 'No creator license attached. Confirm brand-owned footage or attach a cleared creator asset before running paid ads.';
    fixes.push('Attach a rights-cleared creator asset or confirm this variant uses brand-owned footage.');
  } else if (subjectKind === 'brief') {
    let briefPts = 0;
    const missingBriefParts = [];
    if (deliverables.length >= 10) briefPts += 6;
    else {
      missingBriefParts.push('deliverables');
      fixes.push('Specify clear deliverables (format, count, and length) in the brief.');
    }
    if (body.length >= 40) briefPts += 5;
    else {
      missingBriefParts.push('filming details');
      fixes.push('Expand the brief body with key talking points and what creators should show on camera.');
    }
    if (platformRaw) briefPts += 4;
    else missingBriefParts.push('a target platform');
    rightsScore = clampLocal(briefPts, 0, 15);
    rightsStatus = rightsScore >= 12 ? 'pass' : rightsScore >= 8 ? 'warn' : 'fail';
    rightsNote = missingBriefParts.length === 0
      ? 'Brief includes deliverables, creative direction, and target platform.'
      : `Brief is missing ${joinListLocal(missingBriefParts)}.`;
  } else {
    let hookReadyPts = 9;
    const missingHookParts = [];
    if (body.length >= 20) hookReadyPts += 3;
    else missingHookParts.push('a short body angle');
    if (platformRaw) hookReadyPts += 3;
    else missingHookParts.push('a target platform');
    rightsScore = clampLocal(hookReadyPts, 0, 15);
    rightsStatus = rightsScore >= 12 ? 'pass' : 'warn';
    rightsNote = missingHookParts.length === 0
      ? 'Hook is paired with context and platform framing.'
      : `Pair this hook with ${joinListLocal(missingHookParts)} before filming.`;
  }

  const rawScore = clampLocal(complianceScore + hookScore + brandScore + ctaScore + rightsScore, 0, 100);
  let totalScore = rawScore;
  let grade = 'needs_work';
  let scoreCappedReason = null;
  if (blockers.length > 0) {
    grade = 'blocked';
    if (rawScore > 35) {
      totalScore = 35;
      scoreCappedReason = blockers.length === 1
        ? 'Capped at 35 while a hard blocker is active.'
        : `Capped at 35 while ${blockers.length} hard blockers are active.`;
    }
  } else if (totalScore >= 75) {
    grade = 'ready';
  }
  const summary = grade === 'blocked'
    ? `Blocked (${totalScore}/100): resolve ${blockers.length} ${pluralLocal(blockers.length, 'blocker')} before approving or launching.`
    : grade === 'ready'
      ? `Ready to test (${totalScore}/100): clear hook, clean compliance, and solid alignment.`
      : `Needs work (${totalScore}/100): tighten the flagged areas before putting budget behind this draft.`;

  return {
    score: totalScore,
    grade,
    score_capped_reason: scoreCappedReason,
    summary: stripDashesLocal(summary),
    breakdown: [
      { key: 'compliance', label: 'Compliance & Claims', score: complianceScore, max_score: 25, status: complianceStatus, note: stripDashesLocal(complianceNote) },
      { key: 'hook_clarity', label: 'Hook Clarity', score: hookScore, max_score: 25, status: hookStatus, note: stripDashesLocal(hookNote) },
      { key: 'brand_alignment', label: 'Brand Alignment', score: brandScore, max_score: 20, status: brandStatus, note: stripDashesLocal(brandNote) },
      { key: 'cta_platform_fit', label: 'CTA & Platform Fit', score: ctaScore, max_score: 15, status: ctaStatus, note: stripDashesLocal(ctaNote) },
      { key: 'rights_readiness', label: 'Rights & Readiness', score: rightsScore, max_score: 15, status: rightsStatus, note: stripDashesLocal(rightsNote) },
    ],
    blockers: blockers.map(stripDashesLocal),
    fixes: [...new Set(fixes.map(stripDashesLocal))],
    matched_forbidden_claims: matchedForbiddenClaims,
    knowledge_used: knowledgeUsed,
    used_llm: false,
  };
}

function resolveWorkspaceToken(flags, env) {
  return String(flags.token || env.LIVEFRAME_WORKSPACE_TOKEN || env.LIVEFRAME_TOKEN || '').trim();
}

function parseArgv(argv) {
  const positionals = [];
  const flags = {};
  let formatMode = null; // 'json' | 'human' | null
  let stopFlags = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = String(argv[i]);
    if (stopFlags) {
      positionals.push(arg);
      continue;
    }
    if (arg === '--') {
      stopFlags = true;
      continue;
    }
    if (arg === '-h') {
      flags.help = true;
      continue;
    }
    if (arg === '-v') {
      flags.version = true;
      continue;
    }
    if (!arg.startsWith('--')) {
      if (arg.startsWith('-') && arg.length > 1) {
        return {
          ok: false,
          message: `Unknown short flag "${arg}".`,
          hint: 'Use --help to list valid flags.',
        };
      }
      positionals.push(arg);
      continue;
    }

    const eqIdx = arg.indexOf('=');
    const name = eqIdx === -1 ? arg.slice(2) : arg.slice(2, eqIdx);
    const inlineValue = eqIdx === -1 ? undefined : arg.slice(eqIdx + 1);

    if (FORBIDDEN_SECRET_FLAGS.has(name)) {
      return {
        ok: false,
        message: `Flag "--${name}" is not accepted by LiveFrame CLI.`,
        hint: 'Never pass emails, passwords, login codes, tokens, or bank/card details on the command line. Use browser OAuth on LiveFrame or environment variables where documented.',
      };
    }

    if (BOOLEAN_FLAGS.has(name)) {
      if (inlineValue !== undefined) {
        if (inlineValue === 'true' || inlineValue === '1') flags[name] = true;
        else if (inlineValue === 'false' || inlineValue === '0') flags[name] = false;
        else {
          return {
            ok: false,
            message: `Invalid boolean value "${inlineValue}" for --${name}.`,
            hint: `Pass --${name} without a value, or use --${name}=true.`,
          };
        }
      } else {
        flags[name] = true;
      }
      if (name === 'json' && flags.json) formatMode = 'json';
      if (name === 'human' && flags.human) formatMode = 'human';
      continue;
    }

    if (VALUE_FLAGS.has(name)) {
      if (inlineValue !== undefined) {
        flags[name] = inlineValue;
      } else {
        const next = argv[i + 1];
        if (next === undefined || (next.startsWith('--') && next !== '--')) {
          return {
            ok: false,
            message: `Missing value for --${name}.`,
            hint: `Provide a value after --${name}.`,
          };
        }
        flags[name] = String(next);
        i += 1;
      }
      continue;
    }

    return {
      ok: false,
      message: `Unknown flag "--${name}".`,
      hint: 'Run "liveframe --help" or "liveframe capabilities" to see supported flags.',
    };
  }

  return { ok: true, positionals, flags, formatMode };
}

function normalizeBaseUrl(raw) {
  const text = String(raw || DEFAULT_BASE_URL).trim();
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    return {
      ok: false,
      message: `Invalid --base-url "${text}".`,
      hint: 'Pass a full http:// or https:// URL, for example https://liveframe.ai.',
    };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      message: `Unsupported protocol in --base-url "${text}".`,
      hint: 'Use http:// or https://.',
    };
  }
  return { ok: true, url: text.replace(/\/+$/, '') };
}

function getByPath(obj, pathStr) {
  const parts = pathStr.split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object' || !(part in cur)) {
      return { found: false, value: undefined };
    }
    cur = cur[part];
  }
  return { found: true, value: cur };
}

function setByPath(target, pathStr, value) {
  const parts = pathStr.split('.');
  let cur = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (!cur[part] || typeof cur[part] !== 'object' || Array.isArray(cur[part])) {
      cur[part] = {};
    }
    cur = cur[part];
  }
  cur[parts[parts.length - 1]] = value;
}

function projectObject(obj, fieldList) {
  const out = {};
  for (const field of fieldList) {
    const res = getByPath(obj, field);
    if (res.found) {
      setByPath(out, field, res.value);
    }
  }
  return out;
}

function applyFields(data, fieldsRaw) {
  if (!fieldsRaw) return { ok: true, data };
  const fieldList = String(fieldsRaw)
    .split(',')
    .map((f) => f.trim())
    .filter(Boolean);
  if (fieldList.length === 0) {
    return {
      ok: false,
      message: 'Empty --fields list.',
      hint: 'Pass comma-separated field names, for example --fields url,params.',
    };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: true, data };
  }

  // If the payload has a primary list (campaigns or items) and none of the requested
  // top-level keys match the envelope itself, project each item in the list.
  const listKey = Array.isArray(data.campaigns)
    ? 'campaigns'
    : Array.isArray(data.items)
      ? 'items'
      : null;

  const topMatches = fieldList.some((f) => {
    const root = f.split('.')[0];
    return root !== 'ok' && Object.prototype.hasOwnProperty.call(data, root);
  });

  if (listKey && !topMatches) {
    const projectedList = data[listKey].map((item) =>
      item && typeof item === 'object' ? projectObject(item, fieldList) : item
    );
    return {
      ok: true,
      data: {
        ok: data.ok ?? true,
        [listKey]: projectedList,
        count: projectedList.length,
      },
    };
  }

  const out = {};
  if (Object.prototype.hasOwnProperty.call(data, 'ok')) out.ok = data.ok;
  for (const field of fieldList) {
    const res = getByPath(data, field);
    if (res.found) {
      setByPath(out, field, res.value);
    }
  }
  return { ok: true, data: out };
}

function parseRetryAfter(headerValue) {
  if (!headerValue) return null;
  const trimmed = String(headerValue).trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

async function readJsonSafe(response) {
  const text = await response.text();
  if (!text) return { json: null, text: '' };
  try {
    return { json: JSON.parse(text), text };
  } catch {
    return { json: null, text };
  }
}

function mapHttpFailure(status, bodyJson, headers, { baseUrl, workspaceContext = false, fallbackMessage }) {
  if (status === 429) {
    const retryAfter = parseRetryAfter(headers?.get?.('retry-after')) ?? bodyJson?.retry_after ?? null;
    return {
      code: EXIT_CODES.RATE_LIMITED,
      payload: {
        ok: false,
        error: 'rate_limited',
        message: bodyJson?.message || 'Too many requests to LiveFrame. Please retry after the cooldown.',
        retry_after: retryAfter,
      },
    };
  }

  const errCode = String(bodyJson?.error || '').toLowerCase();
  if (
    status === 402 ||
    errCode === 'workspace_required' ||
    (status === 403 && (workspaceContext || errCode.includes('workspace')))
  ) {
    return {
      code: EXIT_CODES.WORKSPACE_REQUIRED,
      payload: {
        ok: false,
        error: 'workspace_required',
        message:
          bodyJson?.message ||
          'This operation requires a LiveFrame Workspace subscription ($149 every 30 days plus 5%).',
        upgrade_url: `${baseUrl}/pricing`,
        mcp_endpoint: `${baseUrl}/api/workspace/mcp`,
      },
    };
  }

  if (status === 401 || status === 403) {
    return {
      code: EXIT_CODES.AUTH_REQUIRED,
      payload: {
        ok: false,
        error: 'auth_required',
        message: bodyJson?.message || 'Authentication is required for this LiveFrame endpoint.',
        next: workspaceContext
          ? 'Connect Workspace OAuth or set LIVEFRAME_WORKSPACE_TOKEN.'
          : 'Connect your LiveFrame account via OAuth.',
        connect_url: workspaceContext ? `${baseUrl}/connect/chatgpt` : `${baseUrl}/connect/creator`,
      },
    };
  }

  if (status === 404) {
    return {
      code: EXIT_CODES.ERROR,
      payload: {
        ok: false,
        error: 'not_found',
        status: 404,
        message: bodyJson?.message || fallbackMessage || 'Requested LiveFrame resource was not found.',
      },
    };
  }

  return {
    code: EXIT_CODES.ERROR,
    payload: {
      ok: false,
      error: 'network_error',
      status,
      message: bodyJson?.message || fallbackMessage || `LiveFrame returned HTTP ${status}.`,
    },
  };
}

function buildHelpText(topic) {
  if (topic === 'pricing') {
    return [
      'Usage: liveframe pricing --videos <n> --rate <usd> [--creators <n>] [--plan payg|workspace|compare]',
      '',
      'Calculate exact integer-cent LiveFrame brand fees offline.',
      '  Pay as you go: $0/30d + 10% (no Creator Directory search)',
      '  Workspace:     $149/30d + 5% (unlocks Creator Directory, up to 30 active creators)',
      '  Breakeven:     $2,980 in 30-day creator payouts',
    ].join('\n');
  }
  if (topic === 'creator draft-link') {
    return [
      'Usage: liveframe creator draft-link --platform <tiktok|instagram|youtube|twitch|kick|x> --handle <h> --yes <csv> [--no <csv>] [--from <CC>] [--price <usd>]',
      '',
      'Validate creator onboarding inputs offline and generate a prefilled https://liveframe.ai/earn#... link.',
      'Never pass emails, passwords, login codes, or bank details.',
    ].join('\n');
  }
  if (topic === 'brand brief-link') {
    return [
      'Usage: liveframe brand brief-link --to <handle> --what <desc> --videos <n> --pay <usd> --due <YYYY-MM-DD> [--posts creator|brand|both] [--ads <0-365>] [--paid <0-90>] [--dry-run]',
      '',
      'Validate LiveFrame brief rules offline and emit a prefilled https://liveframe.ai/ask/<handle>#... link.',
      'Rules: $50 total min, $10/video min, $25,000 max, 1-20 videos, due >= 3 days away, no links/emails/phones in --what.',
    ].join('\n');
  }
  if (topic === 'brand precheck') {
    return [
      'Usage: liveframe brand precheck [--kind brief|hook|ad_variant] [--title <t>] [--hook <h>] [--headline <h>] [--body <b>] [--cta <c>] [--platform <p>] [--deliverables <d>] [--forbidden <csv>] [--token <tok>] [--dry-run]',
      '',
      'Score a brief, opening hook, or ad variant locally with zero auth, or against your live Brand Knowledge Hub when LIVEFRAME_WORKSPACE_TOKEN, LIVEFRAME_TOKEN, or --token is supplied.',
    ].join('\n');
  }
  return [
    `liveframe v${PKG_VERSION} - Agent-friendly CLI for LiveFrame creator brand deals, open campaigns, pricing, briefs, and brand intelligence`,
    '',
    'Commands:',
    '  liveframe capabilities',
    '  liveframe discover [--search <q>] [--platform <p>] [--category <c>] [--limit <n>]',
    '  liveframe creator <@handle>',
    '  liveframe creator draft-link --platform <p> --handle <h> --yes <csv> [--no <csv>] [--from <CC>] [--price <usd>]',
    '  liveframe pricing --videos <n> --rate <usd> [--creators <n>] [--plan payg|workspace|compare]',
    '  liveframe brand brief-link --to <handle> --what <desc> --videos <n> --pay <usd> --due <YYYY-MM-DD> [--posts ...] [--ads ...] [--paid ...] [--dry-run]',
    '  liveframe brand creators search [--niche <x>] [--country <cc>] [--platform <p>] [--limit <n>] [--dry-run]',
    '  liveframe brand knowledge [--token <tok>] [--dry-run]',
    '  liveframe brand strategy [--refresh] [--token <tok>] [--dry-run]',
    '  liveframe brand precheck [--kind brief|hook|ad_variant] [--hook <h>] [--body <b>] [--cta <c>] [--platform <p>] [--forbidden <csv>]',
    '  liveframe skill [--side creator|brand|all]',
    '  liveframe mcp status [--side creator|workspace|all]',
    '  liveframe login [--side creator|brand]',
    '',
    'Global flags:',
    '  --json, --human, --fields a,b,c, --limit N, --out <file>, --dry-run, --base-url <url>, --help, --version',
    '',
    'Exit codes:',
    '  0 success | 1 network/error | 2 invalid_args | 3 auth_required | 4 workspace_required | 5 rate_limited',
  ].join('\n');
}

function formatHuman(commandKey, data) {
  if (commandKey === 'version') {
    return `${data.name} ${data.version}`;
  }
  if (commandKey === 'capabilities') {
    const lines = [
      `${data.name} v${data.version} (${data.base_url})`,
      `Commands (${data.commands?.length ?? 0}):`,
      ...(data.commands || []).map((c) => `  ${c.name.padEnd(22)} ${c.offline ? '[offline] ' : '[network] '}${c.description}`),
      'Exit codes: 0=ok, 1=error, 2=invalid_args, 3=auth_required, 4=workspace_required, 5=rate_limited',
    ];
    return lines.join('\n');
  }
  if (commandKey === 'pricing') {
    const lines = [
      `Creator pay: ${data.inputs?.creator_pay_usd ?? ''} (${data.inputs?.total_videos ?? ''} video(s) x ${data.inputs?.rate_usd ?? ''})`,
    ];
    if (data.payg) {
      lines.push(
        `Pay as you go (10%):      Fee ${data.payg.liveframe_fee_usd} | Total ${data.payg.total_brand_usd} | Creator Directory: No`
      );
    }
    if (data.workspace) {
      lines.push(
        `Workspace ($149/30d+5%):  Fee ${data.workspace.liveframe_fee_usd} | Total ${data.workspace.total_brand_usd} | Creator Directory: Yes`
      );
    }
    if (data.comparison) {
      lines.push(`Breakeven: ${data.comparison.breakeven_creator_pay_usd} in 30-day creator payouts`);
    }
    if (data.creator_directory_paywall) {
      lines.push(`Paywall: ${data.creator_directory_paywall.message}`);
    }
    if (data.recommendation) lines.push(`Note: ${data.recommendation}`);
    return lines.join('\n');
  }
  if (commandKey === 'creator draft-link') {
    return [
      `Prefilled pass link: ${data.url ?? ''}`,
      data.next ? `Next: ${data.next}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (commandKey === 'brand brief-link') {
    return [
      `${data.dry_run ? '[DRY RUN] ' : ''}Prefilled brief link: ${data.url ?? ''}`,
      data.terms
        ? `Terms: ${data.terms.videos} video(s), ${data.terms.pay_usd} total, due ${data.terms.due}, posts=${data.terms.posts}, ads=${data.terms.ads_days}d, paid=${data.terms.paid_within_days}d`
        : '',
      data.note ? `Note: ${data.note}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (commandKey === 'skill') {
    return data.content || JSON.stringify(data, null, 2);
  }
  if (commandKey === 'mcp status') {
    const lines = ['LiveFrame Remote MCP status:'];
    for (const [side, info] of Object.entries(data.endpoints || {})) {
      lines.push(
        `  ${side}: ${info.reachable ? 'reachable' : 'unreachable'} (HTTP ${info.http_status}) -> ${info.endpoint}`
      );
      lines.push(`    Claude Code: ${info.setup.claude_code}`);
      lines.push(`    Codex:       ${info.setup.codex}`);
      lines.push(`    Browser:     ${info.setup.connect_url}`);
    }
    return lines.join('\n');
  }
  if (commandKey === 'login') {
    const lines = ['LiveFrame non-interactive sign-in and MCP setup:'];
    if (data.creator) {
      lines.push(`  Creator connect:   ${data.creator.connect_url}`);
      lines.push(`  Creator MCP:       ${data.creator.mcp_endpoint}`);
      lines.push(`  Creator env var:   ${data.creator.env_var}`);
    }
    if (data.brand) {
      lines.push(`  Brand login:       ${data.brand.web_login_url}`);
      lines.push(`  Workspace connect: ${data.brand.connect_url}`);
      lines.push(`  Workspace MCP:     ${data.brand.mcp_endpoint}`);
      lines.push(`  Workspace env var: ${data.brand.env_var}`);
    }
    return lines.join('\n');
  }
  if (commandKey === 'discover') {
    const list = data.campaigns || data.items || [];
    if (list.length === 0) return 'No matching public campaigns found.';
    const lines = [`Found ${list.length} campaign(s):`];
    for (const item of list) {
      const title = item.title || item.name || item.id || 'Campaign';
      const plat = Array.isArray(item.platforms) ? item.platforms.join(',') : item.platform || '';
      lines.push(`  - ${title}${plat ? ` [${plat}]` : ''}${item.id ? ` (${item.id})` : ''}`);
    }
    return lines.join('\n');
  }
  if (commandKey === 'creator') {
    const handle = data.handle || data.creator?.handle || '';
    return [
      `Creator: @${handle}`,
      data.creator?.platform ? `Platform: ${data.creator.platform}` : '',
      data.creator?.price_usd != null ? `Starting price: $${data.creator.price_usd}` : '',
      data.url ? `URL: ${data.url}` : '',
    ]
      .filter(Boolean)
      .join('\n') || JSON.stringify(data, null, 2);
  }
  if (commandKey === 'brand creators search' || commandKey === 'brand knowledge' || commandKey === 'brand strategy') {
    if (data.dry_run) {
      return `Dry run Workspace MCP call to ${data.mcp_endpoint} (token redacted).`;
    }
    return JSON.stringify(data, null, 2);
  }
  if (commandKey === 'brand precheck') {
    if (data.dry_run) {
      return [
        `Dry run Workspace MCP precheck call to ${data.mcp_endpoint} (token redacted).`,
        ...(data.warnings || []).map((w) => `Warning: ${w}`),
      ].join('\n');
    }
    const p = data.precheck || data.result?.structuredContent?.precheck;
    if (p) {
      const lines = [
        `Pre-check (${data.mode || 'local'}): ${p.summary}`,
        ...(p.score_capped_reason ? [`  Note: ${p.score_capped_reason}`] : []),
        ...(data.warnings || []).map((w) => `  Warning: ${w}`),
        ...(p.blockers || []).map((b) => `  BLOCKER: ${b}`),
        ...(p.fixes || []).map((f) => `  Fix: ${f}`),
      ];
      return lines.join('\n');
    }
    return JSON.stringify(data, null, 2);
  }
  return JSON.stringify(data, null, 2);
}

function formatHumanError(payload) {
  const parts = [`Error [${payload.error}]: ${payload.message}`];
  if (payload.hint) parts.push(`Hint: ${payload.hint}`);
  if (payload.next) parts.push(`Next: ${payload.next}`);
  if (payload.connect_url) parts.push(`Connect: ${payload.connect_url}`);
  if (payload.upgrade_url) parts.push(`Upgrade: ${payload.upgrade_url}`);
  if (payload.mcp_endpoint) parts.push(`MCP endpoint: ${payload.mcp_endpoint}`);
  if (payload.retry_after !== undefined && payload.retry_after !== null) {
    parts.push(`Retry after: ${payload.retry_after}`);
  }
  return parts.join('\n');
}

export async function runCli(argv = [], io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const isTTY = io.isTTY !== undefined ? Boolean(io.isTTY) : Boolean(stdout?.isTTY);
  const env = io.env ?? process.env;
  const fetchFn = io.fetch ?? globalThis.fetch;
  const nowFn = io.now ?? (() => Date.now());
  const writeFileFn = io.writeFile ?? fsWriteFile;

  const writeOut = (text) => stdout.write(text.endsWith('\n') ? text : `${text}\n`);
  const writeErr = (text) => stderr.write(text.endsWith('\n') ? text : `${text}\n`);

  const parsed = parseArgv(argv);
  const initialJsonMode = parsed.ok
    ? parsed.formatMode === 'json'
      ? true
      : parsed.formatMode === 'human'
        ? false
        : !isTTY
    : argv.includes('--json') || (!argv.includes('--human') && !isTTY);

  const emitError = (code, payload) => {
    if (initialJsonMode) {
      writeOut(JSON.stringify(payload, null, 2));
      writeErr(`${PKG_NAME}: [${payload.error}] ${payload.message}`);
    } else {
      writeErr(formatHumanError(payload));
    }
    return code;
  };

  if (!parsed.ok) {
    return emitError(EXIT_CODES.INVALID_ARGS, {
      ok: false,
      error: 'invalid_args',
      message: parsed.message,
      hint: parsed.hint,
    });
  }

  const { positionals, flags } = parsed;
  const jsonMode = initialJsonMode;

  const emitSuccess = async (commandKey, rawData) => {
    const projected = applyFields(rawData, flags.fields);
    if (!projected.ok) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: projected.message,
        hint: projected.hint,
      });
    }

    const rendered = jsonMode
      ? `${JSON.stringify(projected.data, null, 2)}\n`
      : `${formatHuman(commandKey, projected.data)}\n`;

    if (flags.out !== undefined) {
      const targetPath = String(flags.out).trim();
      if (!targetPath) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: 'Empty --out file path.',
          hint: 'Provide a file path after --out.',
        });
      }
      try {
        await writeFileFn(targetPath, rendered, 'utf8');
      } catch (err) {
        return emitError(EXIT_CODES.ERROR, {
          ok: false,
          error: 'io_error',
          message: `Failed to write output file "${targetPath}": ${err?.message || String(err)}`,
        });
      }
      const bytes = Buffer.byteLength(rendered, 'utf8');
      if (jsonMode) {
        writeOut(JSON.stringify({ ok: true, out: targetPath, bytes }, null, 2));
      } else {
        writeOut(`Wrote ${bytes} bytes to ${targetPath}`);
      }
      return EXIT_CODES.SUCCESS;
    }

    writeOut(rendered);
    return EXIT_CODES.SUCCESS;
  };

  // Validate --base-url early
  const baseCheck = normalizeBaseUrl(flags['base-url'] ?? env.LIVEFRAME_BASE_URL ?? DEFAULT_BASE_URL);
  if (!baseCheck.ok) {
    return emitError(EXIT_CODES.INVALID_ARGS, {
      ok: false,
      error: 'invalid_args',
      message: baseCheck.message,
      hint: baseCheck.hint,
    });
  }
  const baseUrl = baseCheck.url;

  // Validate --limit if supplied
  let limitVal = null;
  if (flags.limit !== undefined) {
    limitVal = parsePositiveInt(flags.limit, 1, 1000);
    if (limitVal === null) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: `Invalid --limit "${flags.limit}".`,
        hint: 'Pass an integer between 1 and 1000.',
      });
    }
  }

  // Global --version
  if (flags.version && positionals.length === 0) {
    return emitSuccess('version', { ok: true, name: PKG_NAME, version: PKG_VERSION });
  }

  // Global or command --help
  if (flags.help || positionals.length === 0) {
    const topic = positionals.slice(0, 2).join(' ');
    const text = buildHelpText(topic);
    if (jsonMode && flags.help) {
      return emitSuccess('help', { ok: true, help: text });
    }
    if (positionals.length === 0 && !flags.help) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: 'No command specified.',
        hint: 'Run "liveframe --help" or "liveframe capabilities" to list commands.',
      });
    }
    writeOut(text);
    return EXIT_CODES.SUCCESS;
  }

  const [cmd, sub, sub2] = positionals;

  // 1. capabilities (100% offline)
  if (cmd === 'capabilities') {
    return emitSuccess('capabilities', buildCapabilities(baseUrl));
  }

  // 2. discover [--search <q>] [--platform <p>] [--category <c>] [--limit <n>]
  if (cmd === 'discover') {
    if (flags.platform !== undefined) {
      const p = String(flags.platform).trim().toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(PLATFORMS, p)) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: `Unsupported --platform "${flags.platform}".`,
          hint: `Allowed platforms: ${Object.keys(PLATFORMS).join(', ')}.`,
        });
      }
    }
    const qs = new URLSearchParams();
    if (flags.search) qs.set('search', flags.search);
    if (flags.platform) qs.set('platform', flags.platform.trim().toLowerCase());
    if (flags.category) qs.set('category', flags.category);
    if (limitVal !== null) qs.set('limit', String(limitVal));
    const url = `${baseUrl}/api/cli/discover${qs.toString() ? `?${qs.toString()}` : ''}`;

    let response;
    try {
      response = await fetchFn(url, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          'user-agent': `${PKG_NAME}-cli/${PKG_VERSION}`,
        },
      });
    } catch (err) {
      return emitError(EXIT_CODES.ERROR, {
        ok: false,
        error: 'network_error',
        message: `Could not reach ${url}: ${err?.message || String(err)}`,
      });
    }

    const { json: body } = await readJsonSafe(response);
    if (!response.ok) {
      const mapped = mapHttpFailure(response.status, body, response.headers, {
        baseUrl,
        fallbackMessage: `Discover request failed with HTTP ${response.status}.`,
      });
      return emitError(mapped.code, mapped.payload);
    }

    const payload =
      body && typeof body === 'object' && !Array.isArray(body)
        ? { ok: true, ...body }
        : { ok: true, campaigns: Array.isArray(body) ? body : [] };

    if (limitVal !== null) {
      if (Array.isArray(payload.campaigns)) {
        payload.campaigns = payload.campaigns.slice(0, limitVal);
        payload.count = payload.campaigns.length;
      } else if (Array.isArray(payload.items)) {
        payload.items = payload.items.slice(0, limitVal);
        payload.count = payload.items.length;
      }
    }

    return emitSuccess('discover', payload);
  }

  // 3 & 4. creator <@handle> | creator draft-link ...
  if (cmd === 'creator') {
    if (sub === 'draft-link') {
      if (flags.token !== undefined) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: 'Flag "--token" is not accepted on offline draft-link commands.',
          hint: 'Never pass tokens when generating public onboarding links.',
        });
      }
      const built = buildCreatorDraftLink({
        platform: flags.platform,
        handle: flags.handle,
        yes: flags.yes,
        no: flags.no,
        from: flags.from,
        price: flags.price,
        ref: flags.ref ?? env.LIVEFRAME_REF,
        baseUrl,
      });
      if (!built.ok) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: built.message,
          hint: built.hint,
        });
      }
      return emitSuccess('creator draft-link', built);
    }

    if (!sub) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: 'Missing creator handle or subcommand.',
        hint: 'Use "liveframe creator <@handle>" or "liveframe creator draft-link ...".',
      });
    }

    const cleanHandle = String(sub).trim().replace(/^@+/, '').toLowerCase();
    if (!cleanHandle || cleanHandle.includes('@') || cleanHandle.includes('..') || !/^[a-z0-9._-]{1,60}$/.test(cleanHandle)) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: `Invalid creator handle "${sub}".`,
        hint: 'Pass a public LiveFrame handle like @maya or maya.',
      });
    }

    const url = `${baseUrl}/api/cli/creator/${encodeURIComponent(cleanHandle)}`;
    let response;
    try {
      response = await fetchFn(url, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          'user-agent': `${PKG_NAME}-cli/${PKG_VERSION}`,
        },
      });
    } catch (err) {
      return emitError(EXIT_CODES.ERROR, {
        ok: false,
        error: 'network_error',
        message: `Could not reach ${url}: ${err?.message || String(err)}`,
      });
    }

    const { json: body } = await readJsonSafe(response);
    if (!response.ok) {
      const mapped = mapHttpFailure(response.status, body, response.headers, {
        baseUrl,
        fallbackMessage: response.status === 404 ? `Creator "@${cleanHandle}" was not found.` : `Creator lookup failed with HTTP ${response.status}.`,
      });
      return emitError(mapped.code, mapped.payload);
    }

    const payload =
      body && typeof body === 'object' && !Array.isArray(body)
        ? { ok: true, handle: cleanHandle, ...body }
        : { ok: true, handle: cleanHandle, data: body };

    return emitSuccess('creator', payload);
  }

  // 5. pricing --videos <n> --rate <usd> [--creators <n>] [--plan payg|workspace|compare]
  if (cmd === 'pricing') {
    const calc = calculatePricing({
      videos: flags.videos,
      rateUsd: flags.rate,
      creators: flags.creators ?? 1,
      plan: flags.plan ?? 'compare',
      baseUrl,
    });
    if (!calc.ok) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: calc.message,
        hint: calc.hint,
      });
    }
    return emitSuccess('pricing', calc);
  }

  // 6, 7, 8, 9, 10. brand brief-link | brand creators search | brand knowledge | brand strategy | brand precheck
  if (cmd === 'brand') {
    if (sub === 'brief-link') {
      if (flags.token !== undefined) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: 'Flag "--token" is not accepted on offline brief-link commands.',
          hint: 'Never pass tokens when generating public brief links.',
        });
      }
      const built = buildBrandBriefLink({
        to: flags.to,
        what: flags.what,
        videos: flags.videos,
        pay: flags.pay,
        due: flags.due,
        posts: flags.posts ?? 'creator',
        ads: flags.ads ?? 0,
        paid: flags.paid ?? 14,
        ref: flags.ref ?? env.LIVEFRAME_REF,
        dryRun: Boolean(flags['dry-run']),
        now: nowFn(),
        baseUrl,
      });
      if (!built.ok) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: built.message,
          hint: built.hint,
        });
      }
      return emitSuccess('brand brief-link', built);
    }

    const callWorkspaceMcpTool = async (commandKey, toolName, rpcArguments, featureLabel, extraSuccess = {}) => {
      const workspaceToken = resolveWorkspaceToken(flags, env);
      const mcpEndpoint = `${baseUrl}/api/workspace/mcp`;
      if (!workspaceToken) {
        return emitError(EXIT_CODES.WORKSPACE_REQUIRED, {
          ok: false,
          error: 'workspace_required',
          message: `${featureLabel} requires a LiveFrame Workspace subscription ($149 every 30 days plus 5%) and LIVEFRAME_WORKSPACE_TOKEN (or LIVEFRAME_TOKEN / --token).`,
          upgrade_url: `${baseUrl}/pricing`,
          connect_url: `${baseUrl}/connect/chatgpt`,
          mcp_endpoint: mcpEndpoint,
        });
      }

      const rpcBody = {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: rpcArguments,
        },
      };

      if (flags['dry-run']) {
        return emitSuccess(commandKey, {
          ok: true,
          dry_run: true,
          ...extraSuccess,
          mcp_endpoint: mcpEndpoint,
          request: {
            method: 'POST',
            url: mcpEndpoint,
            headers: {
              'content-type': 'application/json',
              accept: 'application/json, text/event-stream',
              authorization: 'Bearer [REDACTED]',
            },
            body: rpcBody,
          },
        });
      }

      let response;
      try {
        response = await fetchFn(mcpEndpoint, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            authorization: `Bearer ${workspaceToken}`,
            'user-agent': `${PKG_NAME}-cli/${PKG_VERSION}`,
          },
          body: JSON.stringify(rpcBody),
        });
      } catch (err) {
        return emitError(EXIT_CODES.ERROR, {
          ok: false,
          error: 'network_error',
          message: `Could not reach ${mcpEndpoint}: ${err?.message || String(err)}`,
        });
      }

      const { json: body } = await readJsonSafe(response);
      if (!response.ok) {
        const mapped = mapHttpFailure(response.status, body, response.headers, {
          baseUrl,
          workspaceContext: true,
          fallbackMessage: `${featureLabel} failed with HTTP ${response.status}.`,
        });
        return emitError(mapped.code, mapped.payload);
      }

      if (body?.result?.isError) {
        const errText = body.result.content?.[0]?.text || `${featureLabel} returned an error.`;
        if (/workspace|subscription|upgrade|paid|funded|plan/i.test(errText)) {
          return emitError(EXIT_CODES.WORKSPACE_REQUIRED, {
            ok: false,
            error: 'workspace_required',
            message: errText,
            upgrade_url: `${baseUrl}/pricing`,
            mcp_endpoint: mcpEndpoint,
          });
        }
        if (body.result._meta?.['mcp/www_authenticate'] || /connect your liveframe/i.test(errText)) {
          return emitError(EXIT_CODES.AUTH_REQUIRED, {
            ok: false,
            error: 'auth_required',
            message: errText,
            connect_url: `${baseUrl}/connect/chatgpt`,
            mcp_endpoint: mcpEndpoint,
          });
        }
        return emitError(EXIT_CODES.ERROR, {
          ok: false,
          error: 'mcp_error',
          message: errText,
          mcp_endpoint: mcpEndpoint,
        });
      }

      return emitSuccess(commandKey, {
        ok: true,
        ...extraSuccess,
        mcp_endpoint: mcpEndpoint,
        result: body?.result ?? body,
      });
    };

    if (sub === 'knowledge') {
      return callWorkspaceMcpTool('brand knowledge', 'brand_knowledge_get', {}, 'Brand Knowledge Hub');
    }

    if (sub === 'strategy') {
      const rpcArguments = flags.refresh ? { refresh: true } : {};
      return callWorkspaceMcpTool('brand strategy', 'brand_strategy_insights', rpcArguments, 'Brand Strategy Insights');
    }

    if (sub === 'precheck') {
      const subjectKind = String(flags.kind ?? 'hook').trim().toLowerCase();
      if (!['brief', 'hook', 'ad_variant'].includes(subjectKind)) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: `Invalid --kind "${flags.kind}".`,
          hint: 'Use --kind brief, hook, or ad_variant.',
        });
      }

      const precheckArgs = { subject_kind: subjectKind };
      setTrimmedArg(precheckArgs, 'title', flags.title);
      setTrimmedArg(precheckArgs, 'hook', flags.hook);
      setTrimmedArg(precheckArgs, 'headline', flags.headline);
      setTrimmedArg(precheckArgs, 'body', flags.body);
      setTrimmedArg(precheckArgs, 'cta', flags.cta);
      setTrimmedArg(precheckArgs, 'platform', flags.platform);
      setTrimmedArg(precheckArgs, 'deliverables', flags.deliverables);

      const hasCopy = Boolean(
        precheckArgs.title ||
        precheckArgs.hook ||
        precheckArgs.headline ||
        precheckArgs.body ||
        precheckArgs.cta ||
        precheckArgs.deliverables
      );
      if (!hasCopy) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: 'Provide at least one copy field to pre-check (--hook, --title, --headline, --body, --cta, or --deliverables).',
          hint: 'Example: liveframe brand precheck --kind hook --hook "How we built this in 8 minutes" --cta "Try it today" --platform tiktok',
        });
      }

      const workspaceToken = resolveWorkspaceToken(flags, env);
      if (workspaceToken) {
        const extraSuccess = { mode: 'workspace_mcp' };
        if (flags.forbidden !== undefined && String(flags.forbidden).trim() !== '') {
          extraSuccess.warnings = [
            'Authenticated pre-check evaluates against your saved Brand Knowledge forbidden claims on LiveFrame, not the local --forbidden flag.',
          ];
        }
        return callWorkspaceMcpTool(
          'brand precheck',
          'precheck_hook_or_brief',
          precheckArgs,
          'Brand Pre-Check',
          extraSuccess
        );
      }

      const forbiddenClaims = flags.forbidden
        ? String(flags.forbidden)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      const precheck = scoreHookAndBriefLocal(precheckArgs, forbiddenClaims);
      return emitSuccess('brand precheck', {
        ok: true,
        mode: 'local',
        dry_run: Boolean(flags['dry-run']),
        subject_kind: subjectKind,
        precheck,
        notice: 'Checked locally with zero auth. Pass LIVEFRAME_WORKSPACE_TOKEN (or LIVEFRAME_TOKEN / --token) to also check against your saved Brand Knowledge Hub and paid ad rights.',
      });
    }

    if (sub === 'creators' && sub2 === 'search') {
      if (limitVal !== null && limitVal > 30) {
        return emitError(EXIT_CODES.INVALID_ARGS, {
          ok: false,
          error: 'invalid_args',
          message: `Invalid --limit "${flags.limit}" for brand creators search.`,
          hint: 'Pass an integer between 1 and 30.',
        });
      }
      if (flags.country !== undefined) {
        const cc = String(flags.country).trim().toUpperCase();
        if (!/^[A-Z]{2}$/.test(cc) || !COUNTRY_CODES.has(cc)) {
          return emitError(EXIT_CODES.INVALID_ARGS, {
            ok: false,
            error: 'invalid_args',
            message: `Invalid --country "${flags.country}".`,
            hint: 'Pass a valid 2-letter ISO 3166-1 country code, for example --country US.',
          });
        }
      }
      if (flags.platform !== undefined) {
        const p = String(flags.platform).trim().toLowerCase();
        if (!Object.prototype.hasOwnProperty.call(PLATFORMS, p)) {
          return emitError(EXIT_CODES.INVALID_ARGS, {
            ok: false,
            error: 'invalid_args',
            message: `Unsupported --platform "${flags.platform}".`,
            hint: `Allowed platforms: ${Object.keys(PLATFORMS).join(', ')}.`,
          });
        }
      }

      const workspaceToken = resolveWorkspaceToken(flags, env);
      const mcpEndpoint = `${baseUrl}/api/workspace/mcp`;
      if (!workspaceToken) {
        return emitError(EXIT_CODES.WORKSPACE_REQUIRED, {
          ok: false,
          error: 'workspace_required',
          message:
            'Creator Directory search requires a LiveFrame Workspace subscription ($149 every 30 days plus 5%) and LIVEFRAME_WORKSPACE_TOKEN.',
          upgrade_url: `${baseUrl}/pricing`,
          mcp_endpoint: mcpEndpoint,
          alternatives: {
            pay_as_you_go: {
              subscription_usd: 0,
              fee_percent: 10,
              brief_url: `${baseUrl}/?for=brands#ask`,
              command: 'liveframe brand brief-link',
              note: 'Zero upfront subscription: submit a brief and LiveFrame matches creators for you. Pay 10% only once both sides approve.',
            },
            known_creator: {
              cost_usd: 0,
              command: 'liveframe creator @handle --json',
              note: 'Inspect any public creator profile for free when you already know their handle.',
            },
            workspace: {
              subscription_usd: 149,
              period_days: 30,
              fee_percent: 5,
              breakeven_video_spend_usd: 2980,
              upgrade_url: `${baseUrl}/pricing`,
              mcp_endpoint: mcpEndpoint,
            },
          },
        });
      }

      const rpcArguments = {};
      setTrimmedArg(rpcArguments, 'niche', flags.niche);
      if (flags.country !== undefined) {
        const cc = String(flags.country).trim().toUpperCase();
        if (cc) rpcArguments.country = cc;
      }
      if (flags.platform !== undefined) {
        const p = String(flags.platform).trim().toLowerCase();
        if (p) rpcArguments.platform = p;
      }
      setTrimmedArg(rpcArguments, 'q', flags.search);
      if (limitVal !== null) rpcArguments.limit = limitVal;

      return callWorkspaceMcpTool(
        'brand creators search',
        'search_creators',
        rpcArguments,
        'Workspace Creator Directory search'
      );
    }

    return emitError(EXIT_CODES.INVALID_ARGS, {
      ok: false,
      error: 'invalid_args',
      message: `Unknown brand subcommand "${[sub, sub2].filter(Boolean).join(' ')}".`,
      hint: 'Use "liveframe brand brief-link ...", "liveframe brand creators search ...", "liveframe brand knowledge", "liveframe brand strategy", or "liveframe brand precheck ...".',
    });
  }

  // 8. skill [--side creator|brand|all]
  if (cmd === 'skill') {
    const side = String(flags.side ?? 'all').trim().toLowerCase();
    if (!['creator', 'brand', 'all'].includes(side)) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: `Invalid --side "${flags.side}".`,
        hint: 'Use --side creator, brand, or all.',
      });
    }
    const targetUrl = side === 'all' ? `${baseUrl}/llms.txt` : `${baseUrl}/skill.md`;

    let response;
    try {
      response = await fetchFn(targetUrl, {
        method: 'GET',
        headers: {
          accept: 'text/markdown, text/plain;q=0.9, */*;q=0.5',
          'user-agent': `${PKG_NAME}-cli/${PKG_VERSION}`,
        },
      });
    } catch (err) {
      return emitError(EXIT_CODES.ERROR, {
        ok: false,
        error: 'network_error',
        message: `Could not fetch ${targetUrl}: ${err?.message || String(err)}`,
      });
    }

    const contentType = response.headers?.get?.('content-type') || 'text/plain; charset=utf-8';
    const { json: errJson, text } = await readJsonSafe(response);
    if (!response.ok) {
      const mapped = mapHttpFailure(response.status, errJson, response.headers, {
        baseUrl,
        fallbackMessage: `Failed to fetch ${targetUrl} (HTTP ${response.status}).`,
      });
      return emitError(mapped.code, mapped.payload);
    }

    return emitSuccess('skill', {
      ok: true,
      side,
      url: targetUrl,
      content_type: contentType,
      content: text,
    });
  }

  // 9. mcp status [--side creator|workspace|all]
  if (cmd === 'mcp') {
    if (sub !== 'status') {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: sub ? `Unknown mcp subcommand "${sub}".` : 'Missing mcp subcommand.',
        hint: 'Use "liveframe mcp status [--side creator|workspace|all]".',
      });
    }

    const side = String(flags.side ?? 'all').trim().toLowerCase();
    if (!['creator', 'workspace', 'all'].includes(side)) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: `Invalid --side "${flags.side}".`,
        hint: 'Use --side creator, workspace, or all.',
      });
    }

    const sides = side === 'all' ? ['creator', 'workspace'] : [side];
    const endpoints = {};

    for (const key of sides) {
      const endpoint = key === 'creator' ? `${baseUrl}/api/creator/mcp` : `${baseUrl}/api/workspace/mcp`;
      const serverName = key === 'creator' ? 'liveframe' : 'liveframe-workspace';
      const connectUrl = key === 'creator' ? `${baseUrl}/connect/creator` : `${baseUrl}/connect/chatgpt`;

      let response;
      try {
        response = await fetchFn(endpoint, {
          method: 'GET',
          headers: {
            accept: 'application/json',
            'user-agent': `${PKG_NAME}-cli/${PKG_VERSION}`,
          },
        });
      } catch (err) {
        return emitError(EXIT_CODES.ERROR, {
          ok: false,
          error: 'network_error',
          message: `Failed to probe ${endpoint}: ${err?.message || String(err)}`,
        });
      }

      if (response.status === 429) {
        const retryAfter = parseRetryAfter(response.headers?.get?.('retry-after'));
        return emitError(EXIT_CODES.RATE_LIMITED, {
          ok: false,
          error: 'rate_limited',
          message: `Rate limited while probing ${endpoint}.`,
          retry_after: retryAfter,
        });
      }

      // 200, 401 (OAuth challenge), or 405 (POST-only MCP) confirm the MCP server is online.
      const reachable =
        (response.status >= 200 && response.status < 300) ||
        response.status === 401 ||
        response.status === 405;

      endpoints[key] = {
        endpoint,
        reachable,
        http_status: response.status,
        auth_required: response.status === 401,
        www_authenticate: response.headers?.get?.('www-authenticate') || null,
        setup: {
          claude_code: `claude mcp add --transport http ${serverName} ${endpoint}`,
          codex: `codex mcp add ${serverName} --url ${endpoint}`,
          codex_login: `codex mcp login ${serverName}`,
          connect_url: connectUrl,
          ...(key === 'workspace' ? { pricing_url: `${baseUrl}/pricing` } : {}),
        },
      };
    }

    return emitSuccess('mcp status', {
      ok: true,
      side,
      endpoints,
    });
  }

  // 10. login [--side creator|brand] (strictly non-interactive)
  if (cmd === 'login') {
    const side = String(flags.side ?? 'all').trim().toLowerCase();
    if (!['creator', 'brand', 'all'].includes(side)) {
      return emitError(EXIT_CODES.INVALID_ARGS, {
        ok: false,
        error: 'invalid_args',
        message: `Invalid --side "${flags.side}".`,
        hint: 'Use --side creator or --side brand.',
      });
    }

    const creatorInfo = {
      connect_url: `${baseUrl}/connect/creator`,
      mcp_endpoint: `${baseUrl}/api/creator/mcp`,
      web_login_url: `${baseUrl}/me`,
      env_var: 'LIVEFRAME_CREATOR_TOKEN',
      claude_mcp_add: `claude mcp add --transport http liveframe ${baseUrl}/api/creator/mcp`,
      codex_mcp_add: `codex mcp add liveframe --url ${baseUrl}/api/creator/mcp`,
      codex_mcp_login: 'codex mcp login liveframe',
      notes: 'Sign in via browser OAuth 2.1 with PKCE and a 6-digit email code on LiveFrame. Never enter passwords or codes into a CLI.',
    };

    const brandInfo = {
      connect_url: `${baseUrl}/connect/chatgpt`,
      mcp_endpoint: `${baseUrl}/api/workspace/mcp`,
      web_login_url: `${baseUrl}/business`,
      pricing_url: `${baseUrl}/pricing`,
      env_var: 'LIVEFRAME_WORKSPACE_TOKEN',
      claude_mcp_add: `claude mcp add --transport http liveframe-workspace ${baseUrl}/api/workspace/mcp`,
      codex_mcp_add: `codex mcp add liveframe-workspace --url ${baseUrl}/api/workspace/mcp`,
      codex_mcp_login: 'codex mcp login liveframe-workspace',
      notes: 'Workspace subscription ($149 every 30 days plus 5%) is required for Creator Directory search and Workspace MCP tools.',
    };

    const payload = {
      ok: true,
      interactive: false,
      side,
      ...(side === 'creator'
        ? { creator: creatorInfo }
        : side === 'brand'
          ? { brand: brandInfo }
          : { creator: creatorInfo, brand: brandInfo }),
    };

    return emitSuccess('login', payload);
  }

  return emitError(EXIT_CODES.INVALID_ARGS, {
    ok: false,
    error: 'invalid_args',
    message: `Unknown command "${cmd}".`,
    hint: 'Run "liveframe --help" or "liveframe capabilities" to list supported commands.',
  });
}
