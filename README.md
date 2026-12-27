# LiveFrame Official Agent Skills Pack

Official Agent Skills for using LiveFrame with AI coding agents and assistants alongside the `liveframe` CLI (`npx liveframe`) and LiveFrame Remote MCP servers.

## Included Skills

| Skill | Path | Audience |
| --- | --- | --- |
| `liveframe-creator` | `skills/liveframe-creator/SKILL.md` | Creators, clippers, UGC makers: onboarding links, open campaign discovery, offer reviews, and Creator Remote MCP |
| `liveframe-brand` | `skills/liveframe-brand/SKILL.md` | Brands, marketers, agencies: exact pricing math, Workspace Creator Directory paywall, prefilled brief links, and Workspace Remote MCP |

## Install with `npx skills add`

Install both skills from the repository package:

```bash
npx skills add liveframe/liveframe-skills
```

Or install a single skill:

```bash
npx skills add liveframe/liveframe-skills --skill liveframe-creator
npx skills add liveframe/liveframe-skills --skill liveframe-brand
```

## Setup by Agent Host

### Claude Code
1. Install the skills:
   ```bash
   npx skills add liveframe/liveframe-skills -a claude-code
   ```
2. Optional: connect Remote MCP for authenticated creator or brand workspace actions:
   ```bash
   # Creator MCP
   claude mcp add --transport http liveframe https://liveframe.ai/api/creator/mcp

   # Brand Workspace MCP (requires Workspace subscription)
   claude mcp add --transport http liveframe-workspace https://liveframe.ai/api/workspace/mcp
   ```
   Then type `/mcp` in Claude Code to complete OAuth sign-in.

### OpenAI Codex
1. Install the skills:
   ```bash
   npx skills add liveframe/liveframe-skills -a codex
   ```
2. Optional: connect Remote MCP:
   ```bash
   # Creator MCP
   codex mcp add liveframe --url https://liveframe.ai/api/creator/mcp
   codex mcp login liveframe

   # Brand Workspace MCP (requires Workspace subscription)
   codex mcp add liveframe-workspace --url https://liveframe.ai/api/workspace/mcp
   codex mcp login liveframe-workspace
   ```

### Cursor
1. Install the skills into Cursor:
   ```bash
   npx skills add liveframe/liveframe-skills -a cursor
   ```
2. Verify the CLI is reachable from Cursor's terminal:
   ```bash
   npx liveframe capabilities --json
   ```

### Google Antigravity
1. Install the skills into Antigravity's skills directory (`~/.agents/skills/` or workspace `.agents/skills/`):
   ```bash
   npx skills add liveframe/liveframe-skills -a antigravity
   ```
   Or copy `skills/liveframe-creator/` and `skills/liveframe-brand/` directly into `.agents/skills/`.
2. Verify the CLI works:
   ```bash
   npx liveframe capabilities --json
   ```

## Companion CLI and Documentation

- CLI package: `packages/liveframe-cli` (`npx liveframe`)
- Creator Remote MCP: `https://liveframe.ai/api/creator/mcp` (connect guide: `https://liveframe.ai/connect/creator`)
- Workspace Remote MCP: `https://liveframe.ai/api/workspace/mcp` (pricing: `https://liveframe.ai/pricing`)
- Public agent docs: `https://liveframe.ai/skill.md` and `https://liveframe.ai/llms.txt`
