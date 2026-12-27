---
name: liveframe-brand
description: Help brands calculate exact LiveFrame fees, understand the Workspace Creator Directory paywall, draft validated prefilled creator brief links, and connect LiveFrame Workspace Remote MCP.
---

# LiveFrame Brand Agent Skill

Use this skill whenever a user represents a brand, marketer, agency, or founder who wants to price a LiveFrame campaign, draft a creator video request, search the Creator Directory, or connect LiveFrame Workspace MCP.

Tell the user first: only LiveFrame-approved brand accounts can send requests, and a human on their team always reviews and clicks Send on LiveFrame.

## Tool Choice: CLI vs Workspace Remote MCP

### Use the `liveframe` CLI (`npx -y github:jonahblake-alt/liveframe-skills ...`) for offline math, public reads, and brief links
No brand token is required (if `git` is unavailable, substitute `https://github.com/jonahblake-alt/liveframe-skills/archive/refs/heads/main.tar.gz`):
- Inspect CLI capabilities and limits: `npx -y github:jonahblake-alt/liveframe-skills capabilities --json`
- Calculate exact brand fees offline: `npx -y github:jonahblake-alt/liveframe-skills pricing --videos <n> --rate <usd> [--creators <n>] [--plan payg|workspace|compare] --json`
- Look up a public creator pass: `npx -y github:jonahblake-alt/liveframe-skills creator @handle --json`
- Browse active public campaigns for format reference: `npx -y github:jonahblake-alt/liveframe-skills discover --limit 10 --json`
- Validate and build a prefilled creator request link: `npx -y github:jonahblake-alt/liveframe-skills brand brief-link --to <handle> --what <desc> --videos <n> --pay <usd> --due <YYYY-MM-DD> [--posts creator|brand|both] [--ads <0-365>] [--paid <0-90>] [--ref <code>] [--dry-run] --json`
- Check Workspace MCP status and setup commands: `npx -y github:jonahblake-alt/liveframe-skills mcp status --side workspace --json`
- Read latest public LiveFrame agent documentation: `npx -y github:jonahblake-alt/liveframe-skills skill --side brand --json`

### Use Workspace Remote MCP (`https://liveframe.ai/api/workspace/mcp`) for Workspace operations
Requires an active LiveFrame Workspace subscription (`$149` every 30 days plus `5%`) and OAuth 2.1 authorization:
- Search the Creator Directory (`npx liveframe brand creators search` also requires `LIVEFRAME_WORKSPACE_TOKEN` and exits with code `4` `workspace_required` without it)
- Manage multi-creator campaigns (up to 30 active creators)
- Review creator drafts, submissions, and verified performance
- Stage USD/USDC payment proposals (final confirmation always stays in LiveFrame)

Setup commands for Workspace MCP:
- Browser connect: `https://liveframe.ai/connect/chatgpt`
- Claude Code: `claude mcp add --transport http liveframe-workspace https://liveframe.ai/api/workspace/mcp`
- Codex: `codex mcp add liveframe-workspace --url https://liveframe.ai/api/workspace/mcp` (then `codex mcp login liveframe-workspace`)

## Exact LiveFrame Pricing Math

Always compute exact numbers with `npx liveframe pricing` rather than estimating in prose.

- **Brand account and asking**: Free to apply at `https://liveframe.ai/business` and free to ask a creator.
- **Pay as you go**: `$0` subscription + `10%` on top of creator pay once both sides agree. No Creator Directory search.
- **Workspace**: `$149` every 30 days + `5%` on top of creator pay (billed every 30 days on actual creator payouts). Unlocks searchable Creator Directory and multi-creator campaigns for up to 30 active creators.
- **Exact breakeven**: **`$2,980`** in 30-day creator payouts (`$149 / (10% - 5%) = $2,980`).
  - Example at `$100` creator pay (1 video at `$100`): Pay as you go = `$110` (`$10` fee) vs Workspace = `$254` (`$149` + `$5` fee).
  - Above `$2,980` per 30 days, Workspace costs less in fees and includes the Creator Directory.
- **Managed**: Custom pricing for campaigns with more than 30 active creators (`https://liveframe.ai/agency`).
- **Creator take-home**: LiveFrame takes `0%` from creator pay. Tax and Whop card processing fees apply at checkout where applicable.

### Creator Directory Paywall Rule
Never tell a Pay as you go brand they can search the Creator Directory. Searching the Creator Directory always requires Workspace (`$149` every 30 days plus `5%`, `https://liveframe.ai/pricing`). On Pay as you go, a brand can still ask a creator directly using their LiveFrame link or submit a brief.

## Drafting Valid Prefilled Brief Links

Before calling `npx liveframe brand brief-link`, enforce every LiveFrame request rule:
1. **Recipient (`--to`)**: The creator's LiveFrame handle (without `@`) or creator code (3 to 30 chars: letters, numbers, dots, dashes, underscores).
2. **Brief description (`--what`)**: Plain words, maximum 300 characters. **Strictly no URLs/links, bare domains, email addresses, phone numbers, off-platform chat handles, passwords, or secrets.**
3. **Videos (`--videos`)**: Integer from `1` to `20`.
4. **Total pay (`--pay`)**: Total USD for the whole request (not per video). Minimum **`$50` total** and **`$10` per video**; maximum **`$25,000`**.
5. **Due date (`--due`)**: `YYYY-MM-DD`, at least **3 days away** and within **365 days**.
6. **Posting (`--posts`)**: `creator`, `brand`, or `both` (default `creator`).
7. **Ad usage (`--ads`)**: `0` to `365` days (default `0`). LiveFrame agreements always have an end date.
8. **Payout timing (`--paid`)**: `0` to `90` days after delivery (default `14`).

Example command:
```bash
npx liveframe brand brief-link \
  --to maya \
  --what "One 30-second video of your morning coffee routine featuring our travel mug" \
  --videos 1 \
  --pay 150 \
  --due 2027-01-15 \
  --posts creator \
  --ads 90 \
  --paid 14 \
  --json
```

Give the user the returned `https://liveframe.ai/ask/<handle>#...` link. Everything after `#` stays in their browser until they submit. On that page, a person from the brand reviews the terms, selects any applicable product categories (or "None of these"), signs in to their approved brand account, and presses Send.

## Non-Negotiable Safety Rules

- **Never claim a request was sent** until LiveFrame confirms it. A prefilled `/ask/<handle>#...` link is a draft only.
- **Never ask for credentials or payment info**: Never request passwords, login codes, credit card numbers, or bank details.
- **Creator pass prices are starting points**: A creator's listed rate is not a binding quote; LiveFrame may present creator terms and the creator can counter or decline.
- **Human confirmation for spend and contracts**: All funding, agreements, and payouts require human confirmation inside LiveFrame.
