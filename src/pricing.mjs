// Exact integer-cent pricing calculations aligned with lib/fees.ts.
import { BREAKEVEN_CENTS, DEFAULT_BASE_URL, FEES, formatUsd } from './constants.mjs';

export function parseUsdToCents(raw) {
  if (raw === undefined || raw === null) return null;
  const clean = String(raw).trim().replace(/[$,\s]/g, '');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ''] = clean.split('.');
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  return cents;
}

export function parsePositiveInt(raw, min = 1, max = 10_000) {
  if (raw === undefined || raw === null) return null;
  const text = String(raw).trim();
  if (!/^\d{1,6}$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

export function shareCents(planKey, creatorPayCents) {
  const plan = FEES[planKey];
  return Math.round((creatorPayCents * plan.fee_percent) / 100);
}

export function feeCents(planKey, creatorPayCents) {
  return FEES[planKey].subscription_cents + shareCents(planKey, creatorPayCents);
}

function buildPlanBreakdown(planKey, creatorPayCents) {
  const plan = FEES[planKey];
  const usageFeeCents = shareCents(planKey, creatorPayCents);
  const liveframeFeeCents = plan.subscription_cents + usageFeeCents;
  const totalBrandCents = creatorPayCents + liveframeFeeCents;

  return {
    plan: plan.id,
    label: plan.label,
    subscription_cents: plan.subscription_cents,
    subscription_usd: formatUsd(plan.subscription_cents),
    period_days: plan.period_days,
    fee_percent: plan.fee_percent,
    usage_fee_cents: usageFeeCents,
    usage_fee_usd: formatUsd(usageFeeCents),
    liveframe_fee_cents: liveframeFeeCents,
    liveframe_fee_usd: formatUsd(liveframeFeeCents),
    creator_pay_cents: creatorPayCents,
    creator_pay_usd: formatUsd(creatorPayCents),
    total_brand_cents: totalBrandCents,
    total_brand_usd: formatUsd(totalBrandCents),
    creator_directory_search: plan.creator_directory_search,
    ...(plan.active_creators_limit ? { active_creators_limit: plan.active_creators_limit } : {}),
    billing_note:
      planKey === 'payg'
        ? 'Before tax. No subscription. No Creator Directory search (requires Workspace).'
        : 'Before tax and Whop card fee. Includes searchable Creator Directory and up to 30 active creators.',
  };
}

export function calculatePricing({ videos, rateUsd, creators = 1, plan = 'compare', baseUrl = DEFAULT_BASE_URL }) {
  const base = baseUrl.replace(/\/+$/, '');
  const validPlan = ['payg', 'workspace', 'compare'].includes(plan);
  if (!validPlan) {
    return {
      ok: false,
      message: `Invalid --plan "${plan}".`,
      hint: 'Use --plan payg, workspace, or compare.',
    };
  }

  const videoCount = parsePositiveInt(videos, 1, 10_000);
  if (videoCount === null) {
    return {
      ok: false,
      message: 'Invalid or missing --videos value.',
      hint: 'Pass a positive integer between 1 and 10000, for example --videos 2.',
    };
  }

  const creatorCount = parsePositiveInt(creators, 1, 10_000);
  if (creatorCount === null) {
    return {
      ok: false,
      message: 'Invalid --creators value.',
      hint: 'Pass a positive integer between 1 and 10000, for example --creators 5.',
    };
  }

  const rateCents = parseUsdToCents(rateUsd);
  if (rateCents === null || rateCents <= 0 || rateCents > 100_000_000) {
    return {
      ok: false,
      message: 'Invalid or missing --rate value.',
      hint: 'Pass a positive USD amount per video with up to 2 decimal places, for example --rate 150.',
    };
  }

  const totalVideos = videoCount * creatorCount;
  const creatorPayCents = totalVideos * rateCents;
  if (!Number.isSafeInteger(creatorPayCents)) {
    return {
      ok: false,
      message: 'Calculated total exceeds safe integer limits.',
      hint: 'Use smaller values for --videos, --creators, or --rate.',
    };
  }

  const payg = buildPlanBreakdown('payg', creatorPayCents);
  const workspace = buildPlanBreakdown('workspace', creatorPayCents);
  const savingsWithWorkspaceCents = payg.liveframe_fee_cents - workspace.liveframe_fee_cents;
  const cheaperOnFees =
    creatorPayCents > BREAKEVEN_CENTS ? 'workspace' : creatorPayCents === BREAKEVEN_CENTS ? 'tie' : 'payg';
  const managedRecommended = creatorCount > FEES.workspace.active_creators_limit;

  const recommendation = managedRecommended
    ? `You specified ${creatorCount} creators, which exceeds Workspace's 30-creator active limit. Contact LiveFrame Managed (${base}/agency) for larger rosters.`
    : cheaperOnFees === 'workspace'
      ? `Workspace saves ${formatUsd(savingsWithWorkspaceCents)} over Pay as you go at ${formatUsd(creatorPayCents)} in 30-day creator payouts and unlocks the Creator Directory.`
      : cheaperOnFees === 'tie'
        ? `Fees tie at ${formatUsd(BREAKEVEN_CENTS)} in 30-day creator payouts (${formatUsd(payg.liveframe_fee_cents)} each). Workspace adds Creator Directory search and multi-creator campaigns at the same fee.`
        : `Pay as you go is ${formatUsd(Math.abs(savingsWithWorkspaceCents))} cheaper on fees alone below the ${formatUsd(BREAKEVEN_CENTS)} breakeven, but does not include Creator Directory search (requires Workspace).`;

  const result = {
    ok: true,
    plan,
    inputs: {
      videos_per_creator: videoCount,
      creators: creatorCount,
      total_videos: totalVideos,
      rate_cents: rateCents,
      rate_usd: formatUsd(rateCents),
      creator_pay_cents: creatorPayCents,
      creator_pay_usd: formatUsd(creatorPayCents),
    },
    ...(plan === 'payg' ? { payg } : plan === 'workspace' ? { workspace } : { payg, workspace }),
    comparison: {
      cheaper_on_fees: cheaperOnFees,
      savings_with_workspace_cents: savingsWithWorkspaceCents,
      savings_with_workspace_usd: formatUsd(savingsWithWorkspaceCents),
      breakeven_creator_pay_cents: BREAKEVEN_CENTS,
      breakeven_creator_pay_usd: formatUsd(BREAKEVEN_CENTS),
      managed_recommended: managedRecommended,
    },
    creator_directory_paywall: {
      requires_workspace: true,
      payg_includes_directory_search: false,
      workspace_subscription_usd: formatUsd(FEES.workspace.subscription_cents),
      workspace_fee_percent: FEES.workspace.fee_percent,
      message: 'Creator Directory search requires Workspace ($149 every 30 days plus 5%). Pay as you go has no Creator Directory search.',
      upgrade_url: `${base}/pricing`,
    },
    creator_payout_note: 'LiveFrame takes 0% from creator pay. Creators receive 100% of agreed pay before standard payout processor fees.',
    recommendation,
  };

  return result;
}
