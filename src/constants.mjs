// Shared constants and allowlists aligned with LiveFrame's live rules.
// Zero runtime dependencies.

export const PKG_NAME = 'liveframe';
export const PKG_VERSION = '0.1.0';
export const DEFAULT_BASE_URL = 'https://liveframe.ai';

export const EXIT_CODES = Object.freeze({
  SUCCESS: 0,
  ERROR: 1,
  INVALID_ARGS: 2,
  AUTH_REQUIRED: 3,
  WORKSPACE_REQUIRED: 4,
  RATE_LIMITED: 5,
});

// Exact platform keys from lib/creator-reach-words.mjs
export const PLATFORMS = Object.freeze({
  tiktok: 'TikTok',
  instagram: 'Instagram',
  youtube: 'YouTube',
  twitch: 'Twitch',
  kick: 'Kick',
  x: 'X',
});

// Exact topic keys from lib/creator-reach-words.mjs (49 keys)
export const TOPICS = Object.freeze({
  coffee: 'Coffee',
  cooking: 'Cooking',
  restaurants: 'Restaurants',
  beauty: 'Beauty',
  skincare: 'Skincare',
  hair: 'Hair',
  fashion: 'Fashion',
  thrifting: 'Thrifting',
  fitness: 'Fitness',
  running: 'Running',
  wellness: 'Wellness',
  sports: 'Sports',
  gaming: 'Gaming',
  live_streams: 'Live streams',
  podcast_clips: 'Podcast clips',
  movie_clips: 'Movie and TV clips',
  music: 'Music',
  dance: 'Dance',
  comedy: 'Comedy',
  memes: 'Memes',
  tech: 'Tech',
  apps: 'Apps',
  ai_tools: 'AI tools',
  money: 'Money',
  trading: 'Trading',
  business: 'Business',
  careers: 'Careers',
  study: 'Study',
  books: 'Books',
  languages: 'Languages',
  news: 'News',
  travel: 'Travel',
  outdoors: 'Outdoors',
  cars: 'Cars',
  home: 'Home',
  diy: 'DIY',
  gardening: 'Gardening',
  crafts: 'Crafts',
  art: 'Art',
  photography: 'Photography',
  pets: 'Pets',
  parenting: 'Parenting',
  student_life: 'Student life',
  faith: 'Faith',
  unboxing: 'Unboxing',
  product_demos: 'Product demos',
  street_interviews: 'Street interviews',
  voiceover: 'Voiceover',
  day_in_my_life: 'Day in my life',
});

// Exact wont keys from lib/creator-reach-words.mjs (9 keys)
export const WONT = Object.freeze({
  betting: 'Betting and prediction markets',
  trading: 'Crypto and trading',
  alcohol: 'Alcohol',
  vapes: 'Vapes and tobacco',
  adult: 'Adult',
  politics: 'Politics',
  diet: 'Weight loss',
  dating: 'Dating apps',
  ai_apps: 'AI apps',
});

// Exact ISO 3166-1 alpha-2 country codes from lib/creator-countries.mjs
export const COUNTRY_CODES = new Set(
  (
    'AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR VG BN BG BF BI ' +
    'KH CM CA CV BQ KY CF TD CL CN CX CC CO KM CK CR HR CU CW CY CZ CD DK DJ DM DO EC EG SV GQ ER EE SZ ET FK ' +
    'FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT ' +
    'CI JM JP JE JO KZ KE KI XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD ' +
    'MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF KP MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR ' +
    'QA CG RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SJ ' +
    'SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV VI UG UA AE GB US UY UZ VU VA VE VN WF EH YE ZM ZW'
  ).split(' ')
);

// Exact LiveFrame brand fee rules from lib/fees.ts (integer cents)
export const FEES = Object.freeze({
  payg: Object.freeze({
    id: 'payg',
    label: 'Pay as you go',
    subscription_cents: 0,
    period_days: 30,
    fee_percent: 10,
    creator_directory_search: false,
  }),
  workspace: Object.freeze({
    id: 'workspace',
    label: 'Workspace',
    subscription_cents: 14_900,
    period_days: 30,
    fee_percent: 5,
    creator_directory_search: true,
    active_creators_limit: 30,
  }),
});

// Breakeven in integer cents: Math.round((14900 * 100) / (10 - 5)) = 298000 ($2,980)
export const BREAKEVEN_CENTS = Math.round(
  (FEES.workspace.subscription_cents * 100) / (FEES.payg.fee_percent - FEES.workspace.fee_percent)
);

export const BRIEF_LIMITS = Object.freeze({
  min_videos: 1,
  max_videos: 20,
  min_pay_cents: 5_000,
  min_per_video_cents: 1_000,
  max_pay_cents: 2_500_000,
  min_due_days: 3,
  max_due_days: 365,
  min_ads_days: 0,
  max_ads_days: 365,
  min_paid_days: 0,
  max_paid_days: 90,
  max_what_chars: 300,
  posts: Object.freeze(['creator', 'brand', 'both']),
});

export function formatUsd(cents) {
  const n = Number(cents);
  if (!Number.isFinite(n)) return '$0';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  const formattedDollars = dollars.toLocaleString('en-US');
  if (rem === 0) return `${sign}$${formattedDollars}`;
  return `${sign}$${formattedDollars}.${String(rem).padStart(2, '0')}`;
}

export function buildCapabilities(baseUrl = DEFAULT_BASE_URL) {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    ok: true,
    name: PKG_NAME,
    version: PKG_VERSION,
    base_url: base,
    output_contract: {
      auto_json_when_piped: true,
      stdout: 'Structured JSON when --json or non-TTY; compact human summary when TTY and not --json (or --human).',
      stderr: 'Diagnostics and human-readable errors.',
    },
    global_flags: {
      '--json': { type: 'boolean', description: 'Output machine-readable JSON to stdout.' },
      '--human': { type: 'boolean', description: 'Output compact human-readable text to stdout.' },
      '--fields': { type: 'string', description: 'Comma-separated list of fields to project from output.' },
      '--limit': { type: 'integer', description: 'Maximum number of list items to request or return.' },
      '--out': { type: 'string', description: 'Write rendered output to a file path.' },
      '--dry-run': { type: 'boolean', description: 'Validate inputs and preview action without side effects or network writes.' },
      '--base-url': { type: 'string', default: DEFAULT_BASE_URL, description: 'Override LiveFrame base URL (or set LIVEFRAME_BASE_URL).' },
      '--help': { type: 'boolean', description: 'Show command usage.' },
      '--version': { type: 'boolean', description: 'Show CLI version.' },
    },
    exit_codes: {
      0: 'success',
      1: 'network_or_unexpected_error',
      2: 'invalid_args',
      3: 'auth_required',
      4: 'workspace_required',
      5: 'rate_limited',
    },
    auth_modes: {
      public: {
        description: 'No credentials required for public discovery, creator lookups, offline pricing, offline links, and skills.',
      },
      creator_mcp: {
        type: 'oauth2',
        endpoint: `${base}/api/creator/mcp`,
        connect_url: `${base}/connect/creator`,
        env_var: 'LIVEFRAME_CREATOR_TOKEN',
      },
      workspace_mcp: {
        type: 'oauth2',
        endpoint: `${base}/api/workspace/mcp`,
        connect_url: `${base}/connect/chatgpt`,
        pricing_url: `${base}/pricing`,
        env_var: 'LIVEFRAME_WORKSPACE_TOKEN',
      },
    },
    pricing_rules: {
      currency: 'USD',
      payg: {
        subscription_cents: FEES.payg.subscription_cents,
        subscription_usd: formatUsd(FEES.payg.subscription_cents),
        fee_percent: FEES.payg.fee_percent,
        creator_directory_search: false,
      },
      workspace: {
        subscription_cents: FEES.workspace.subscription_cents,
        subscription_usd: formatUsd(FEES.workspace.subscription_cents),
        period_days: FEES.workspace.period_days,
        fee_percent: FEES.workspace.fee_percent,
        creator_directory_search: true,
        active_creators_limit: FEES.workspace.active_creators_limit,
      },
      breakeven_creator_pay_cents: BREAKEVEN_CENTS,
      breakeven_creator_pay_usd: formatUsd(BREAKEVEN_CENTS),
      creator_fee_percent: 0,
      creator_directory_paywall: 'Searching the Creator Directory requires Workspace ($149 every 30 days plus 5%).',
    },
    mcp_endpoints: {
      creator: `${base}/api/creator/mcp`,
      workspace: `${base}/api/workspace/mcp`,
      server_card: `${base}/.well-known/mcp/server-card.json`,
      workspace_card: `${base}/.well-known/mcp/workspace.json`,
    },
    commands: [
      {
        name: 'capabilities',
        usage: 'liveframe capabilities',
        offline: true,
        auth: 'none',
        description: 'Print complete CLI command schema, flags, exit codes, auth modes, pricing rules, and MCP endpoints.',
      },
      {
        name: 'discover',
        usage: 'liveframe discover [--search <q>] [--platform <p>] [--category <c>] [--limit <n>]',
        offline: false,
        auth: 'none',
        endpoint: 'GET /api/cli/discover',
        description: 'Discover active public creator campaigns on LiveFrame.',
      },
      {
        name: 'creator',
        usage: 'liveframe creator <@handle>',
        offline: false,
        auth: 'none',
        endpoint: 'GET /api/cli/creator/<handle>',
        description: 'Fetch public creator pass metadata for a handle.',
      },
      {
        name: 'creator draft-link',
        usage: 'liveframe creator draft-link --platform <tiktok|instagram|youtube|twitch|kick|x> --handle <h> --yes <csv> [--no <csv>] [--from <CC>] [--price <usd>]',
        offline: true,
        auth: 'none',
        description: 'Validate inputs against LiveFrame allowlists and emit a prefilled /earn#... creator onboarding link.',
      },
      {
        name: 'pricing',
        usage: 'liveframe pricing --videos <n> --rate <usd> [--creators <n>] [--plan payg|workspace|compare]',
        offline: true,
        auth: 'none',
        description: 'Calculate exact integer-cent brand fees for Pay as you go (10%) vs Workspace ($149/30d + 5%).',
      },
      {
        name: 'brand brief-link',
        usage: 'liveframe brand brief-link --to <handle> --what <desc> --videos <n> --pay <usd> --due <YYYY-MM-DD> [--posts creator|brand|both] [--ads <0-365>] [--paid <0-90>] [--dry-run]',
        offline: true,
        auth: 'none',
        description: 'Validate brief rules and emit a prefilled /ask/<handle>#... link for human review and Send on LiveFrame.',
      },
      {
        name: 'brand creators search',
        usage: 'liveframe brand creators search [--niche <x>] [--country <cc>] [--platform <p>] [--limit <n>] [--dry-run]',
        offline: false,
        auth: 'workspace_required',
        endpoint: 'POST /api/workspace/mcp',
        description: 'Search the Creator Directory via Workspace MCP. Requires Workspace subscription and LIVEFRAME_WORKSPACE_TOKEN.',
      },
      {
        name: 'brand knowledge',
        usage: 'liveframe brand knowledge [--token <tok>] [--dry-run]',
        offline: false,
        auth: 'workspace_required',
        endpoint: 'POST /api/workspace/mcp',
        description: 'Read your saved Brand Knowledge Hub via Workspace MCP. Requires Workspace subscription and LIVEFRAME_WORKSPACE_TOKEN or LIVEFRAME_TOKEN.',
      },
      {
        name: 'brand strategy',
        usage: 'liveframe brand strategy [--refresh] [--token <tok>] [--dry-run]',
        offline: false,
        auth: 'workspace_required',
        endpoint: 'POST /api/workspace/mcp',
        description: 'Fetch cross-campaign strategy insights via Workspace MCP. Requires Workspace subscription and LIVEFRAME_WORKSPACE_TOKEN or LIVEFRAME_TOKEN.',
      },
      {
        name: 'brand precheck',
        usage: 'liveframe brand precheck [--kind brief|hook|ad_variant] [--title <t>] [--hook <h>] [--headline <h>] [--body <b>] [--cta <c>] [--platform <p>] [--deliverables <d>] [--forbidden <csv>] [--token <tok>] [--dry-run]',
        offline: true,
        auth: 'none',
        endpoint: 'POST /api/workspace/mcp (when authenticated)',
        description: 'Pre-check a brief, opening hook, or ad variant locally with zero auth, or against your saved Brand Knowledge Hub when authenticated.',
      },
      {
        name: 'skill',
        usage: 'liveframe skill [--side creator|brand|all]',
        offline: false,
        auth: 'none',
        endpoint: 'GET /skill.md or GET /llms.txt',
        description: 'Fetch LiveFrame public AI guidance markdown or llms.txt.',
      },
      {
        name: 'mcp status',
        usage: 'liveframe mcp status [--side creator|workspace|all]',
        offline: false,
        auth: 'none',
        description: 'Probe LiveFrame Remote MCP endpoints and print Claude Code, Codex, and browser connect instructions.',
      },
      {
        name: 'login',
        usage: 'liveframe login [--side creator|brand]',
        offline: true,
        auth: 'none',
        description: 'Non-interactive guide showing OAuth/MCP connect URLs and environment variable names.',
      },
    ],
    allowlists: {
      platforms: Object.keys(PLATFORMS),
      topics: Object.keys(TOPICS),
      wont: Object.keys(WONT),
    },
  };
}
