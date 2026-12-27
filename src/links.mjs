// Offline link builders and validators aligned with:
// - lib/creator-reach-words.mjs (PLATFORMS, TOPICS, WONT)
// - lib/creator-howto.mjs (/earn#... and /ask/<handle>#...)
// - lib/creator-countries.mjs (ISO 3166-1 alpha-2 codes)
// - components/earn/fill.ts and components/reach-brand/logic.ts

import {
  BRIEF_LIMITS,
  COUNTRY_CODES,
  DEFAULT_BASE_URL,
  PLATFORMS,
  TOPICS,
  WONT,
  formatUsd,
} from './constants.mjs';
import { parsePositiveInt, parseUsdToCents } from './pricing.mjs';

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const normalizeKey = (word) => String(word).trim().toLowerCase().replace(/[\s-]+/g, '_');

// Secret and PII detectors to keep sensitive credentials out of links and briefs.
const EMAIL_RE = /[A-Za-z0-9._%+-]+\s*(?:@|\[at\]|\(at\))\s*[A-Za-z0-9.-]+\s*(?:\.|\[dot\]|\(dot\))\s*[A-Za-z]{2,}/i;
const SPACED_EMAIL_RE = /\b[A-Za-z0-9._%+-]+\s+at\s+[A-Za-z0-9-]+\s+(?:dot\s+)?(?:com|net|org|io|ai|co)\b/i;
const PASSWORD_OR_SECRET_RE = new RegExp(
  [
    '(?:^|[^a-z])(?:password|passwd|passcode)(?:[^a-z]|$)',
    '(?:^|[^a-z])(?:2fa|otp)(?:[^a-z]|$)',
    '\\b(?:login[-_\\s]?code|sign[-_\\s]?in[-_\\s]?code|verification[-_\\s]?code|seed[-_\\s]?phrase|recovery[-_\\s]?phrase|bank[-_\\s]?account|routing[-_\\s]?number|credit[-_\\s]?card)\\b',
    '(?:^|[^a-z0-9])(?:sk[-_](?:live|test|proj|ant)[-_]\\w{4,}|gh[pousr]_\\w{8,}|lfc_[0-9a-f]{6,}|lfw_[0-9a-f]{6,}|mcpt_\\w{6,}|AKIA[A-Z0-9]{12,}|eyJ[\\w-]{10,})',
  ].join('|'),
  'i'
);

const URL_SCHEME_RE = /(?:https?:\/\/|mailto:|www\.)/i;
const DOMAIN_TLDS =
  'com|net|org|io|ai|app|dev|xyz|gg|tv|cc|ly|co|ee|me|us|uk|ca|au|de|fr|es|nl|ch|info|biz|shop|store|site|online|link|bio|page|agency|studio|click';
const BARE_DOMAIN_RE = new RegExp(
  `(?:^|[^A-Za-z0-9@._-])([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+(?:${DOMAIN_TLDS})(?![A-Za-z0-9-])`,
  'i'
);
const OBFUSCATED_LINK_RE = new RegExp(
  `\\b[A-Za-z0-9-]+\\s*(?:\\[\\.?\\]|\\(\\.?\\)|\\[dot\\]|\\(dot\\)|\\s+dot\\s+)\\s*(?:${DOMAIN_TLDS})\\b`,
  'i'
);
const LINK_BIO_RE = /\b(?:linktr\.?ee|linktree|beacons\.?ai|carrd\.co|stan\.store|t\.me|wa\.me|bit\.ly|tinyurl|discord\.gg)\b/i;
const MARKUP_RE = /<\s*\/?[a-z][^>]*>|```|\[\s*\/?\s*(?:inst|sys|system|user|assistant)\s*\]/i;
const TOLL_FREE_RE = /\b(?:1[\s.-]?)?8(?:00|33|44|55|66|77|88)[\s.-]?[A-Z0-9][A-Z0-9-]{4,}/i;

function stripSafeNumbers(text) {
  return String(text)
    // ISO dates
    .replace(/\b20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g, ' ')
    // Aspect ratios and clock times
    .replace(/\b(?:9:16|16:9|1:1|4:5|3:4|4:3|21:9|\d{1,2}:\d{2}(?::\d{2})?)\b/g, ' ')
    // Video resolutions and dimensions
    .replace(/\b(?:240|360|480|720|1080|1440|2160|4320)[pi]\d{0,3}\b/gi, ' ')
    .replace(/\b\d{1,4}\s*[xX]\s*\d{1,4}\b/g, ' ')
    // Dollar prices and common unit quantities
    .replace(/\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?/g, ' ')
    .replace(/\b\d{1,4}(?:\.\d{1,2})?\s*[-]?\s*(?:s|sec|secs|second|seconds|min|mins|minute|minutes|hr|hrs|hour|hours|day|days|fps|k|m|%|usd|dollars|videos|clips)\b/gi, ' ');
}

function containsPhoneNumber(text) {
  if (TOLL_FREE_RE.test(text)) return true;
  const cleaned = stripSafeNumbers(text);
  // Look for formatted phone patterns or 7+ digit sequences separated by spaces, dots, dashes, parens.
  const run = cleaned.match(/(?:\+\s?)?\(?\d{1,4}\)?(?:[\s.-]+\d{2,4}){2,4}|\b\d{7,15}\b/);
  if (!run) return false;
  const digits = run[0].replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function checkBriefText(text) {
  const trimmed = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!trimmed) {
    return { ok: false, reason: 'empty', message: 'Provide --what describing what the creator should make.' };
  }
  if (trimmed.length > BRIEF_LIMITS.max_what_chars) {
    return {
      ok: false,
      reason: 'too_long',
      message: `Brief description is ${trimmed.length} characters; maximum is ${BRIEF_LIMITS.max_what_chars}.`,
    };
  }
  if (MARKUP_RE.test(trimmed)) {
    return {
      ok: false,
      reason: 'markup',
      message: 'Remove HTML tags, code fences, or instruction markup from --what. Plain words only.',
    };
  }
  if (EMAIL_RE.test(trimmed) || SPACED_EMAIL_RE.test(trimmed)) {
    return {
      ok: false,
      reason: 'email',
      message: 'Remove email addresses from --what. Brands and creators communicate on LiveFrame until both agree.',
    };
  }
  if (URL_SCHEME_RE.test(trimmed) || BARE_DOMAIN_RE.test(trimmed) || OBFUSCATED_LINK_RE.test(trimmed) || LINK_BIO_RE.test(trimmed)) {
    return {
      ok: false,
      reason: 'link',
      message: 'Remove links and website URLs from --what. LiveFrame blocks external links in initial requests.',
    };
  }
  if (containsPhoneNumber(trimmed)) {
    return {
      ok: false,
      reason: 'phone',
      message: 'Remove phone numbers from --what. Contact details stay off requests until both sides agree.',
    };
  }
  if (PASSWORD_OR_SECRET_RE.test(trimmed)) {
    return {
      ok: false,
      reason: 'secret',
      message: 'Remove passwords, sign-in codes, tokens, or banking terms from --what.',
    };
  }
  return { ok: true, text: trimmed };
}

export function checkForEmailOrSecret(value, fieldName) {
  const text = String(value ?? '');
  if (EMAIL_RE.test(text) || SPACED_EMAIL_RE.test(text)) {
    return {
      ok: false,
      message: `Refused email address in ${fieldName}. Never pass creator emails to this command.`,
      hint: 'Creators enter their email and 6-digit login code directly on LiveFrame.',
    };
  }
  if (PASSWORD_OR_SECRET_RE.test(text)) {
    return {
      ok: false,
      message: `Refused password, code, or secret in ${fieldName}.`,
      hint: 'Never collect or pass passwords, login codes, tokens, or bank details.',
    };
  }
  return { ok: true };
}

const REF_RE = /^[A-Za-z0-9_-]{3,32}$/;

function parseReferralCode(ref) {
  if (ref === undefined || ref === null || String(ref).trim() === '') return { ok: true, value: null };
  const secret = checkForEmailOrSecret(ref, '--ref');
  if (!secret.ok) return secret;
  const clean = String(ref).trim();
  if (!REF_RE.test(clean)) {
    return {
      ok: false,
      message: `Invalid --ref code "${ref}".`,
      hint: 'Referral codes must be 3 to 32 characters using letters, numbers, dashes, or underscores.',
    };
  }
  return { ok: true, value: clean };
}

export function buildCreatorDraftLink({
  platform,
  handle,
  yes,
  no,
  from,
  price,
  ref,
  baseUrl = DEFAULT_BASE_URL,
}) {
  const base = baseUrl.replace(/\/+$/, '');

  // Check every provided field for leaked emails or secrets first.
  for (const [k, v] of [
    ['--platform', platform],
    ['--handle', handle],
    ['--yes', yes],
    ['--no', no],
    ['--from', from],
    ['--price', price],
  ]) {
    if (v !== undefined && v !== null && v !== '') {
      const secretCheck = checkForEmailOrSecret(v, k);
      if (!secretCheck.ok) return secretCheck;
    }
  }

  // Platform validation
  const normPlatform = String(platform ?? '').trim().toLowerCase();
  if (!normPlatform || !hasOwn(PLATFORMS, normPlatform)) {
    return {
      ok: false,
      message: normPlatform ? `Unsupported --platform "${platform}".` : 'Missing required --platform.',
      hint: `Allowed platforms: ${Object.keys(PLATFORMS).join(', ')}.`,
    };
  }

  // Handle validation (matching components/earn/joining.tsx notAName)
  const rawHandle = String(handle ?? '').trim();
  if (!rawHandle) {
    return {
      ok: false,
      message: 'Missing required --handle.',
      hint: 'Pass the creator username without a URL, for example --handle maya.',
    };
  }
  if (URL_SCHEME_RE.test(rawHandle) || rawHandle.includes('/')) {
    return {
      ok: false,
      message: 'Pass a plain username in --handle, not a URL.',
      hint: 'Example: --handle maya',
    };
  }
  const cleanHandle = rawHandle.replace(/^@+/, '');
  if (cleanHandle.includes('@')) {
    return {
      ok: false,
      message: 'Refused email-like value in --handle.',
      hint: 'Pass only the social username; creators enter their email on LiveFrame.',
    };
  }
  if (!/^[a-z0-9._-]{1,30}$/i.test(cleanHandle) || !/[a-z0-9]/i.test(cleanHandle)) {
    return {
      ok: false,
      message: `Invalid --handle "${handle}".`,
      hint: 'Handles must be 1 to 30 characters using letters, numbers, dots, dashes, or underscores.',
    };
  }
  if (!/[a-z]/i.test(cleanHandle) && cleanHandle.replace(/\D/g, '').length > 6) {
    return {
      ok: false,
      message: 'Refused phone-like numeric --handle.',
      hint: 'Pass the creator social handle, not a phone number.',
    };
  }

  // Topics (--yes) validation against exact TOPICS keys from lib/creator-reach-words.mjs
  const rawYes = String(yes ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (rawYes.length === 0) {
    return {
      ok: false,
      message: 'Missing required --yes topics CSV.',
      hint: `Provide 1 to 12 allowed topics, for example --yes coffee,cooking. Allowed: ${Object.keys(TOPICS).join(', ')}.`,
    };
  }
  if (rawYes.length > 12) {
    return {
      ok: false,
      message: `Too many --yes topics (${rawYes.length}); maximum is 12.`,
      hint: 'Pick up to 12 topics from the LiveFrame allowlist.',
    };
  }
  const yesKeys = [];
  const invalidYes = [];
  for (const item of rawYes) {
    const key = normalizeKey(item);
    if (!hasOwn(TOPICS, key)) {
      invalidYes.push(item);
    } else if (!yesKeys.includes(key)) {
      yesKeys.push(key);
    }
  }
  if (invalidYes.length > 0) {
    return {
      ok: false,
      message: `Invalid --yes topic(s): ${invalidYes.join(', ')}.`,
      hint: `Allowed topics: ${Object.keys(TOPICS).join(', ')}.`,
    };
  }

  // Wont (--no) validation against exact WONT keys from lib/creator-reach-words.mjs
  const noKeys = [];
  if (no !== undefined && no !== null && String(no).trim() !== '') {
    const rawNo = String(no)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const invalidNo = [];
    for (const item of rawNo) {
      const key = normalizeKey(item);
      if (!hasOwn(WONT, key)) {
        invalidNo.push(item);
      } else if (!noKeys.includes(key)) {
        noKeys.push(key);
      }
    }
    if (invalidNo.length > 0) {
      return {
        ok: false,
        message: `Invalid --no category(s): ${invalidNo.join(', ')}.`,
        hint: `Allowed --no keys: ${Object.keys(WONT).join(', ')}.`,
      };
    }
  }

  // Country (--from) validation
  let fromCode = null;
  if (from !== undefined && from !== null && String(from).trim() !== '') {
    const candidate = String(from).trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(candidate) || !COUNTRY_CODES.has(candidate)) {
      return {
        ok: false,
        message: `Invalid --from country code "${from}".`,
        hint: 'Pass a valid 2-letter ISO 3166-1 country code, for example --from US or --from GB.',
      };
    }
    fromCode = candidate;
  }

  // Price (--price) validation (matches components/earn/fill.ts: $0.50 to $10,000)
  let priceValue = null;
  let priceStr = null;
  if (price !== undefined && price !== null && String(price).trim() !== '') {
    const cents = parseUsdToCents(price);
    if (cents === null || cents < 50 || cents > 1_000_000) {
      return {
        ok: false,
        message: `Invalid --price "${price}".`,
        hint: 'Pass a USD rate between 0.50 and 10000, or omit --price if unsure.',
      };
    }
    priceValue = cents / 100;
    priceStr = cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
  }

  // Referral code (--ref) validation
  const refCheck = parseReferralCode(ref);
  if (!refCheck.ok) return refCheck;
  const refCode = refCheck.value;

  const hashParts = [
    `on=${normPlatform}`,
    `as=${encodeURIComponent(cleanHandle)}`,
    `yes=${yesKeys.join(',')}`,
  ];
  if (noKeys.length > 0) hashParts.push(`no=${noKeys.join(',')}`);
  if (fromCode) hashParts.push(`from=${fromCode}`);
  if (priceStr !== null) hashParts.push(`price=${priceStr}`);

  const query = refCode ? `?ref=${encodeURIComponent(refCode)}` : '';
  const url = `${base}/earn${query}#${hashParts.join('&')}`;
  const params = {
    on: normPlatform,
    as: cleanHandle,
    yes: yesKeys,
    ...(noKeys.length > 0 ? { no: noKeys } : {}),
    ...(fromCode ? { from: fromCode } : {}),
    ...(priceValue !== null ? { price: priceValue } : {}),
    ...(refCode ? { ref: refCode } : {}),
  };

  return {
    ok: true,
    url,
    params,
    next: 'Share this link with the creator. They review the prefilled pass on LiveFrame, enter their email, and type the 6-digit login code LiveFrame sends. Never ask for their email, password, code, or bank details.',
  };
}

function isRealIsoDate(iso) {
  if (typeof iso !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

function utcDayFromNow(days, nowMs) {
  const baseDate = new Date(nowMs);
  const utcMidnight = Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate());
  return new Date(utcMidnight + days * 86_400_000).toISOString().slice(0, 10);
}

export function buildBrandBriefLink({
  to,
  what,
  videos,
  pay,
  due,
  posts = 'creator',
  ads = 0,
  paid = 14,
  ref,
  dryRun = false,
  now = Date.now(),
  baseUrl = DEFAULT_BASE_URL,
}) {
  const base = baseUrl.replace(/\/+$/, '');

  // Recipient handle / creator code (matches app/ask/[to]/page.tsx)
  const rawTo = String(to ?? '').trim();
  if (!rawTo) {
    return {
      ok: false,
      message: 'Missing required --to creator handle or code.',
      hint: 'Pass the creator LiveFrame handle or code, for example --to maya.',
    };
  }
  const secretTo = checkForEmailOrSecret(rawTo, '--to');
  if (!secretTo.ok) return secretTo;
  const cleanTo = rawTo.replace(/^@+/, '').toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(cleanTo)) {
    return {
      ok: false,
      message: `Invalid --to "${to}".`,
      hint: 'Recipient must be 3 to 30 characters: lowercase letters, numbers, dots, dashes, or underscores.',
    };
  }

  // Brief text (--what)
  const textCheck = checkBriefText(what);
  if (!textCheck.ok) {
    return {
      ok: false,
      message: textCheck.message,
      hint: 'Describe the video in plain words (max 300 chars) with no links, emails, phone numbers, or secrets.',
    };
  }

  // Videos count (1 to 20)
  const videoCount = parsePositiveInt(videos, BRIEF_LIMITS.min_videos, BRIEF_LIMITS.max_videos);
  if (videoCount === null) {
    return {
      ok: false,
      message: 'Invalid or missing --videos value.',
      hint: `Choose between ${BRIEF_LIMITS.min_videos} and ${BRIEF_LIMITS.max_videos} videos.`,
    };
  }

  // Pay total ($50 min, $10/video min, $25,000 max)
  const payCents = parseUsdToCents(pay);
  if (payCents === null) {
    return {
      ok: false,
      message: 'Invalid or missing --pay value.',
      hint: 'Provide total pay in US dollars (for example --pay 150). Minimum is $50 total and $10 per video, up to $25,000.',
    };
  }
  const minRequiredCents = Math.max(BRIEF_LIMITS.min_pay_cents, BRIEF_LIMITS.min_per_video_cents * videoCount);
  if (payCents < minRequiredCents) {
    return {
      ok: false,
      message: `Pay ${formatUsd(payCents)} is too low. Total pay must be at least $50 and at least $10 per video (${formatUsd(minRequiredCents)} minimum for ${videoCount} video${videoCount === 1 ? '' : 's'}).`,
      hint: `Increase --pay to at least ${minRequiredCents / 100}.`,
    };
  }
  if (payCents > BRIEF_LIMITS.max_pay_cents) {
    return {
      ok: false,
      message: `Pay ${formatUsd(payCents)} exceeds the $25,000 maximum for a single request.`,
      hint: 'Set --pay to 25000 or less.',
    };
  }

  // Due date (>= 3 days away and <= 365 days away, YYYY-MM-DD)
  const cleanDue = String(due ?? '').trim();
  if (!isRealIsoDate(cleanDue)) {
    return {
      ok: false,
      message: cleanDue ? `Invalid --due date "${due}".` : 'Missing required --due date.',
      hint: 'Use YYYY-MM-DD format at least 3 days from today and within 365 days.',
    };
  }
  const minDue = utcDayFromNow(BRIEF_LIMITS.min_due_days, now);
  const maxDue = utcDayFromNow(BRIEF_LIMITS.max_due_days, now);
  if (cleanDue < minDue || cleanDue > maxDue) {
    return {
      ok: false,
      message: `Due date ${cleanDue} must be between ${minDue} (at least 3 days away) and ${maxDue} (within 365 days).`,
      hint: `Pick a YYYY-MM-DD date on or after ${minDue}.`,
    };
  }

  // Posts (creator | brand | both)
  const cleanPosts = String(posts ?? 'creator').trim().toLowerCase();
  if (!BRIEF_LIMITS.posts.includes(cleanPosts)) {
    return {
      ok: false,
      message: `Invalid --posts "${posts}".`,
      hint: 'Use --posts creator, brand, or both.',
    };
  }

  // Ad usage days (0 to 365)
  const adsDays = parsePositiveInt(ads, BRIEF_LIMITS.min_ads_days, BRIEF_LIMITS.max_ads_days);
  if (adsDays === null) {
    return {
      ok: false,
      message: `Invalid --ads "${ads}".`,
      hint: 'Pass an integer between 0 and 365 days.',
    };
  }

  // Paid within days (0 to 90)
  const paidDays = parsePositiveInt(paid, BRIEF_LIMITS.min_paid_days, BRIEF_LIMITS.max_paid_days);
  if (paidDays === null) {
    return {
      ok: false,
      message: `Invalid --paid "${paid}".`,
      hint: 'Pass an integer between 0 and 90 days after delivery.',
    };
  }

  // Referral code (--ref) validation
  const refCheck = parseReferralCode(ref);
  if (!refCheck.ok) return refCheck;
  const refCode = refCheck.value;

  const payStr = payCents % 100 === 0 ? String(payCents / 100) : (payCents / 100).toFixed(2);
  const hash = [
    `what=${encodeURIComponent(textCheck.text)}`,
    `videos=${videoCount}`,
    `pay=${payStr}`,
    `due=${cleanDue}`,
    `posts=${cleanPosts}`,
    `ads=${adsDays}`,
    `paid=${paidDays}`,
  ].join('&');

  const query = refCode ? `?ref=${encodeURIComponent(refCode)}` : '';
  const url = `${base}/ask/${encodeURIComponent(cleanTo)}${query}#${hash}`;

  return {
    ok: true,
    dry_run: Boolean(dryRun),
    url,
    terms: {
      to: cleanTo,
      what: textCheck.text,
      videos: videoCount,
      pay_cents: payCents,
      pay_usd: formatUsd(payCents),
      per_video_cents: Math.round(payCents / videoCount),
      per_video_usd: formatUsd(Math.round(payCents / videoCount)),
      due: cleanDue,
      posts: cleanPosts,
      ads_days: adsDays,
      paid_within_days: paidDays,
      ...(refCode ? { ref: refCode } : {}),
    },
    note: 'Human review and Send required on LiveFrame.',
  };
}
