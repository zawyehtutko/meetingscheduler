# Development Process - AI-Assisted Coding

Standard process for all coding sessions to ensure consistency, quality, and proper documentation.

## Session Start Checklist

### 1. Context Loading (First 5 minutes)

**Review:**
- [ ] `DEVLOG.md` - Current focus and roadmap
- [ ] `AGENTS.md` - System architecture
- [ ] `TESTING.md` - How to verify
- [ ] `BUGS.md` - Active bugs (if exists)
- [ ] `_canon/` folder - Project standards

**Commands:**
```bash
# Check system health
docker compose ps

# Check git status
git status
git log --oneline -5
```

**Ask User:**
- "What's the main goal for this session?"
- "Any specific concerns or constraints?"

### 2. Goal Setting

**Define Success Criteria:**
- What will be working by end of session?
- What deliverables? (code, docs, tests)
- What NOT to do? (scope boundaries)

## Work Mode Selection

### ASK Mode 🤔
**Use for:** Understanding existing code, finding patterns, researching

**Models:** GPT-5, Claude Opus (complex understanding)

### PLAN Mode 📋
**Use for:** Complex features, architectural decisions, multi-file changes

**Models:**
- **Claude Opus 4.5** - Complex architectural planning
- **GPT-5.2** - Feature planning with reasoning

### CODE Mode 💻
**Use for:** Implementing planned changes, writing code

**Model Selection:**
- **Complex:** Claude Sonnet 4.5 (best for coding)
- **Medium:** GPT-5.2 (standard implementations)
- **Simple:** GPT-5.2 Instant, Claude Haiku 4.5 (quick edits, docs)

### When Stuck (3 Attempt Rule)

**Rule:** If same issue persists after 2 attempts, escalate

**Escalation:**
1. First attempt: Try standard fix
2. Second attempt: Different approach
3. Third attempt: **STOP** and:
   - Enable web search (API/library issues)
   - Switch to Opus (complex problems)
   - Ask user for clarification

**Never:** Keep trying same fix 5+ times

## Testing During Session

### After Each Significant Change:

```bash
# Health checks
curl http://localhost:8001/health

# Check logs
docker compose logs backend --tail 50

# Run linter
npm run lint  # frontend
flake8 .      # python
```

**Test Key Workflows:**
- Core functionality still works
- No console/log errors
- Services running

## Session End Checklist

### 1. Code Quality (5 minutes)

- [ ] No console errors
- [ ] No backend log errors
- [ ] Services running: `docker compose ps`
- [ ] Key workflows work

### 2. Documentation (10-15 minutes)

**Always Update:**
- [ ] `DEVLOG.md` - Update active task, mark completed items
- [ ] `BUGS.md` - If bugs found/fixed, add prevention rules

**Sometimes Update:**
- [ ] `IDEAS.md` - New features/ideas
- [ ] `TESTING.md` - New verification steps
- [ ] Session doc - If significant work

**Never Leave:**
- Temporary debug files
- Commented-out code blocks
- "TODO" without context

### 3. Cleanup (5 minutes)

```bash
# Remove temporary files
find . -name "*-temp.md" -o -name "*-scratch.*" -delete

# Review changes
git status
git diff

# Commit with descriptive message
git commit -m "feat: Add X feature

- Implemented Y
- Fixed Z
- Updated docs"
```

### 4. Session Summary (2 minutes)

**Create Brief Summary:**
```markdown
## Session Summary

**Goal:** [What was planned]

**Completed:**
- ✅ Task 1
- ✅ Task 2

**Next Steps:**
- Task 3

**Files Changed:** [count] files
```

## Model Selection Quick Reference

> 📌 **See [model-reference.md](../model-reference.md) for complete model details and pricing.**

| Task Type | Model | Why |
|-----------|-------|-----|
| Architecture planning | Claude Opus 4.5 | Best reasoning |
| Feature implementation | Claude Sonnet 4.5 | Best coding |
| Standard changes | GPT-5.2 | Fast, reliable |
| Quick edits | GPT-5.2 Instant | Cost-effective |
| Doc updates | GPT-5.2 Instant, Haiku | Simple, fast |
| API research | GPT-5.2 + Browser | Current docs |
| Bug debugging (stuck) | Claude Opus 4.5 | Deep reasoning |

## Documentation Standards

### Code Comments
**DO:**
- Explain WHY, not WHAT
- Document non-obvious decisions
- Link to relevant docs

**DON'T:**
- State the obvious
- Leave TODO without context
- Write novels

### Markdown Docs
**Structure:**
- Title + date
- Status at top
- Clear sections
- Code examples in syntax blocks
- Links to related docs

**Keep Updated:**
- Remove outdated info
- Archive old session docs
- Update "last updated" dates

## Common Pitfalls

### ❌ Don't:
- Make changes without understanding impact
- Skip documentation
- Leave broken code committed
- Ignore lint errors
- Hardcode API keys
- Mix unrelated changes in one commit

### ✅ Do:
- Read related code first
- Update docs immediately
- Test before committing
- Fix or document lint errors
- Use environment variables
- Atomic commits

## Emergency Procedures

### If Build Breaks:
1. Check last commit: `git log -1`
2. Review changes: `git diff HEAD~1`
3. Check logs: `docker compose logs`
4. Try rollback: `git revert HEAD`
5. Document in BUGS.md

### If Lost/Confused:
1. Check DEVLOG.md
2. Review recent commits
3. Ask user for clarification
4. Don't make guesses!

---

**Remember:** Quality over speed. Client-facing work must be production-grade from day one.
