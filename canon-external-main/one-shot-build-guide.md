# One-Shot Build Guide

How to prepare and prompt Claude Code (Opus 4.6+) for large autonomous builds — complete websites, full-stack applications, or multi-service products built in a single unattended session.

**Last Updated:** February 2026

---

## When This Applies

Use this guide when you're about to:
- Build a complete website or web application from scratch
- Create a sister/derivative product from an existing codebase
- Build a full-stack MVP or proof-of-concept in one session
- Run Claude Code in Act Mode unattended for an extended period

This guide is designed around how Opus 4.6 works — the model plans its own phases, spawns its own sub-agents, manages its own context, and routes work to cheaper models when appropriate. You don't need to prescribe the machinery. You need to give it the right information and boundaries so it makes good decisions autonomously.

---

## Pre-Build Preparation

### 1. Process Source Documents First

**Why:** Large PDFs may partially parse. Human-written docs contain noise. The build agent shouldn't spend its most valuable early tokens on raw document extraction.

**How:** Run a separate prep session (Sonnet is sufficient) before the build:

```bash
claude -p "Read all documents in '[SOURCE_FOLDER]'.
For each document, produce a structured summary in [PROJECT]/_prepared/:
- Key messaging and language to reuse (exact quotes where compelling)
- Facts, stats, proof points
- Service/product descriptions and capabilities
- Team info and credentials
- Design/brand elements (colours, fonts, visual style)

For large PDFs (>10 pages), process in page ranges: 1-15, then 15-30, etc.
Write each summary as clean markdown.
Include a _prepared/INDEX.md listing what each file contains and what it's useful for.

Do NOT make content or design decisions — just extract and structure raw material."
```

**Output:** A `_prepared/` folder with clean, structured markdown that the build agent can consume without parsing overhead.

### 2. Ensure the Project Has an AGENTS.md

Every project needs an AGENTS.md before the build starts (see `workflow-guide.md`). For one-shot builds, the AGENTS.md should include:

- **Architecture** — stack, framework, runtime, infrastructure
- **Brand system** — colours, typography, spacing, design tokens (with specific values, not vague descriptions)
- **Reference project** — if building from a sister site, what to reuse vs. what to change
- **Key files** — where the agent should look for components, data, configuration

If building from a sister project, copy and adapt that project's AGENTS.md as a starting point.

### 3. Set Up Structural Guardrails

These enforce quality mechanically rather than relying on the prompt. The model can't forget a hook.

**Stop Hook** — prevents the agent from finishing without a working build:

Create `.claude/hooks.json` (or add to existing) in the project:
```json
[
  {
    "event": "Stop",
    "command": "cd [PROJECT_PATH] && docker compose up -d --wait 2>/dev/null && curl -sf http://localhost:[PORT] > /dev/null && echo 'Build OK' || (echo 'BUILD NOT WORKING - Docker not serving' && exit 2)",
    "timeout": 30000
  }
]
```

Exit code 2 tells Claude "don't stop, keep going."

**Validate Skill** — gives the agent a checkpoint it can call anytime:

Create `.claude/skills/validate/SKILL.md` in the project:
```markdown
---
name: validate-build
disable-model-invocation: false
---
Run full build validation:
1. docker compose build — must succeed with no errors
2. docker compose up -d — must start all services
3. Check each page route returns HTTP 200
4. Grep all .tsx/.jsx files for placeholder text: "Lorem", "TODO", "TBD", "placeholder", "example.com"
5. Verify all images/assets referenced in code exist on disk
6. Check no TypeScript errors: npx tsc --noEmit

Report pass/fail for each check. If any fail, list the specific issues.
```

### 4. Check Permissions

Your `~/.claude/settings.json` must allow the tools the agent needs for autonomous operation. At minimum for a one-shot build:

```json
{
  "permissions": {
    "allow": [
      "Bash(docker *)",
      "Bash(docker-compose *)",
      "Bash(bun *)",
      "Bash(npm *)",
      "Bash(npx *)",
      "Bash(curl *)",
      "Bash(mkdir *)",
      "Bash(cp *)",
      "Bash(mv *)",
      "Bash(chmod *)",
      "Bash(git *)",
      "Read", "Edit", "Write", "Glob", "Grep",
      "WebFetch", "WebSearch", "Task"
    ]
  }
}
```

---

## Prompt Structure

A one-shot build prompt needs six things. The model decides everything else.

### 1. What You're Building (Clear, Bounded)

State what the end product is. Be specific about scope.

**Weak:** "Build me a website"
**Strong:** "Build a complete marketing website for S42 Labs — a sister site to the Signal42 website. It needs to stand alone as a professional site for an AI development consultancy."

### 2. Done Criteria (Testable)

The model sustains tasks longer on Opus 4.6 but needs to know when to stop. Without this, it could build 6 pages or 26 pages and both technically satisfy a vague prompt.

**Example:**
> "The build is done when:
> - Docker builds and serves all pages without errors
> - Every page has real content — no placeholder text anywhere
> - Navigation works between all pages
> - Header, footer, and contact page are complete and functional
> - The site visually holds up as a professional, client-facing product
> - All referenced images and assets exist and load correctly"

### 3. Source Material and Priority Order

Point the agent at its source material and tell it what wins when sources conflict. This matters because compaction will happen in long sessions — the model needs to know what to preserve.

**Example:**
> "Source material is in [FOLDER]. Priority order for content decisions:
> 1. Core Strategy document (highest authority on positioning)
> 2. Credentials Deck (narrative and service descriptions)
> 3. Buyer Personas (audience alignment check)
> 4. Competitive Analysis (differentiation, not to be published)
> 5. Everything else (supporting detail)
>
> If you've pre-processed documents, read from `_prepared/` folder first."

### 4. Reference Project (If Applicable)

When building from a sister site or existing codebase, be explicit about what to carry over vs. what to change.

**Example:**
> "Reference the Signal42 Website repo for:
> - REUSE: component architecture, design tokens (spacing, border-radius, typography scale, animations), Docker setup, CMS integration pattern, header/footer/contact structure
> - CHANGE: brand colours (derive from S42 Labs logos), content and messaging, page layouts (similar feel, different arrangements), navigation labels
> - READ: the Signal42 AGENTS.md for the full brand system and component library"

### 5. Content Boundaries

Be explicit about what the model must not publish. It's reading your internal repos, competitive analysis, and proprietary methodologies.

**Example:**
> "Content boundaries:
> - NEVER mention: specific repo names, internal tool names, technical architecture details
> - NEVER reference by name: [specific vendors, databases, frameworks that are competitive advantages]
> - DO talk about: capabilities, outcomes, methodologies at a high level
> - Benchmark: would a competitor learn something valuable from this page? If yes, it's too specific."

### 6. Context Management Instruction

This is Opus 4.6 specific. Adaptive thinking uses more tokens. Long sessions will compact.

> "Write all plans, extracted notes, and content decisions to files on disk as you go. Do not rely solely on conversation memory for important decisions — reference your own written files. When you compact context, your plan and notes files are your continuity."

---

## What NOT to Put in the Prompt

Opus 4.6 handles these autonomously. Prescribing them constrains the model:

| Don't prescribe | Why |
|-----------------|-----|
| Which sub-agents to create | The model spawns its own and routes to appropriate models |
| What order to build pages | The model sequences its own work based on dependencies |
| When to test | The model tests when it judges appropriate (hooks enforce minimum) |
| How to structure the plan | The model creates its own plan format in Plan Mode |
| When to use Plan Mode vs Act Mode | The model switches modes based on task complexity |
| How to manage context | The model compacts and delegates to sub-agents to stay within limits |

**The principle:** Tell the model what "good" looks like and what the boundaries are. Let it figure out the machinery.

---

## Pre-Flight Checklist

Run the `/review-build-prompt` skill (see `~/.claude/skills/review-build-prompt/`) on your prompt before launching the build. Or manually check:

### Source Material
- [ ] Large PDFs pre-processed into markdown (`_prepared/` folder)
- [ ] Document priority order specified in prompt
- [ ] AGENTS.md exists for the project with brand system and architecture

### Success Criteria
- [ ] Explicit, testable "done" definition in prompt
- [ ] Clear scope boundaries (what's in, what's out)

### Guardrails
- [ ] Stop hook installed (prevents finishing without working build)
- [ ] Validate skill available (checkpoint testing)
- [ ] Permissions in settings.json sufficient for autonomous operation

### Content & Brand
- [ ] Brand identity explicitly defined or clearly derivable (not vague)
- [ ] Content boundaries explicit (what must not be published)
- [ ] Reference project relationship specified (reuse vs. change)

### Context Management
- [ ] "Write decisions to disk" instruction included
- [ ] Source material priority order specified (for compaction survival)

---

## After the Build

When you come back to review:

1. **Check Docker first** — `docker compose up` and browse the site
2. **Read the agent's plan file** — understand what decisions it made and why
3. **Run `/validate`** — get a structured pass/fail report
4. **Review content against personas** — does it land with your target audiences?
5. **Check for leaks** — search for any internal terms, repo names, or vendor names that shouldn't be public
6. **Update DEVLOG.md** — mark what's done, what needs refinement

---

## Related Canon Documents

| Document | Relevance |
|----------|-----------|
| `workflow-guide.md` | AGENTS.md / DEVLOG.md / TESTING.md setup |
| `project-structure.md` | Standard project layout and GitHub policy |
| `frontend-templates-guide.md` | React/Next.js templates and components |
| `development/development-process.md` | Session workflow (for iterative sessions, not one-shot) |
| `development/docker-guide.md` | Docker setup and port management |

---

**Remember:** The model is good enough to make its own decisions about how to build. Your job is to give it clear objectives, clean source material, hard boundaries, and structural guardrails. Everything else is the model's problem.
