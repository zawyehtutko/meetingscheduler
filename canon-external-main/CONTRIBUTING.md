# Contributing to Canon

Canon is the central standards repository for S42 Labs. Changes here affect all projects.

## Branch Naming

- `feature/` - New guides or templates
- `fix/` - Corrections to existing docs
- `update/` - Updates to existing content
- `docs/` - Minor documentation tweaks

## Commit Messages

Use clear, descriptive messages:
- Start with verb: Add, Fix, Update, Remove
- Keep first line under 72 characters

Examples:
- `Add production patterns guide`
- `Fix broken link in deployment docs`
- `Update model reference with GPT-5`

## Pull Request Process

1. Create branch from `main`
2. Make changes and commit
3. Push branch and open PR
4. Wait for CI checks (link validation)
5. Request review
6. Merge after approval

## File Organization

```
_canon/
├── INDEX.md              # AI-readable index of all docs
├── model-reference.md    # Current AI model versions
├── project-structure.md  # Standard repo structure
├── deployment/           # Deployment guides
├── development/          # Development process docs
├── rules/                # Cursor rules (.mdc files)
├── templates/            # Reusable templates
└── scripts/              # Utility scripts
```

## Adding New Guides

1. Create the `.md` file in appropriate directory
2. Update `INDEX.md` to reference the new file
3. Add any related templates to `templates/`

## External Partner Mirror (Fusion)

We maintain a sanitised mirror of Canon at `canon-external` for our development partner.
An automated GitHub Action syncs changes on every push to `main`. Two conventions control
what reaches the external mirror:

### `.fusionignore`

Works like `.gitignore` — any file matching a pattern is completely excluded from the mirror.
Add entries when a file is purely internal ops (bug trackers, audits, migration history)
and has no value to an external partner.

### `<!-- INTERNAL -->` Tags

Use these inline markers to redact sections within files that otherwise should be shared:

**Block redaction** — removes everything between the tags (inclusive):

```markdown
<!-- INTERNAL:START -->
This entire section will be stripped from the external mirror.
<!-- INTERNAL:END -->
```

**Single-line redaction** — removes the entire line:

```markdown
Some visible content
This line will be removed <!-- INTERNAL:REDACT -->
More visible content
```

### Credentials in Documentation

Real API keys and connection strings are automatically replaced with placeholders
(e.g. `<OPENAI_API_KEY>`, `<DATABASE_URL_PLACEHOLDER>`). Patterns are defined in
`scripts/fusion-replacements.json`. If you add a new credential format, add a
matching pattern there.

### What Stays Visible

People names, org names (Signal42, ObjectiveFunction), domain names, project names,
and localhost URLs are **not** sanitised. Fusion is a partner — they see everything
except secrets.
