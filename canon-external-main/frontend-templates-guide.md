# Frontend Templates & Component Libraries Guide

**Purpose:** Standard React/Next.js templates and component libraries for building frontends across all Signal42 projects.

**Last Updated:** February 2026

---

## Quick Reference

| I need... | Use this | Link |
|-----------|----------|------|
| Component foundation | **shadcn/ui** | https://ui.shadcn.com/ |
| AI chat interface | **Assistant UI** | https://www.assistant-ui.com/ |
| Data tables | **Shadcn Table** | https://tablecn.com/ |
| Dashboard charts | **Tremor** | https://www.tremor.so/ |
| Animations | **Magic UI** | https://magicui.design/ |
| SaaS boilerplate | **Next.js SaaS Starter** | https://github.com/nextjs/saas-starter |
| Admin dashboard | **Shadcn Admin** | https://github.com/satnaing/shadcn-admin |
| Landing page | **Launch UI** | https://github.com/launch-ui/launch-ui |

---

## Full Database

The complete searchable database with 35+ templates is at:

**`_canon/frontend/react-templates-database.json`**

This JSON file contains:
- Component libraries (7)
- SaaS templates (5)
- Dashboard templates (3)
- Landing page templates (2)
- Specialized templates (6)
- Resource directories (3)
- Project-by-project recommendations

---

## Standard Stack (Use for All Projects)

Every React/Next.js frontend should use:

### 1. shadcn/ui (Foundation)

```bash
# Initialize in existing project
npx shadcn@latest init

# Add components
npx shadcn@latest add button card dialog table
```

- 57+ accessible components
- Copy-paste (you own the code)
- Dark mode built-in
- **Already used in:** Signal42 Website

### 2. Tailwind CSS

Standard styling framework. Comes with shadcn/ui.

### 3. TypeScript

All frontends must use TypeScript.

---

## Template Selection by Project Type

### For AI Chat Interfaces
- **Primary:** Assistant UI
- **Reference:** Note Gen (for RAG UI patterns)
- **Projects:** Sales Coach, Design Coach, Klem Interview Bot, RAG Engine

### For Dashboards
- **Primary:** Shadcn Admin
- **Charts:** Tremor
- **Tables:** Shadcn Table
- **Projects:** Doc Ingestion, RAG Engine, Signal Core, InsightPulse

### For Marketing/Landing Pages
- **Primary:** Launch UI or Shadcn Landing Page
- **Animations:** Magic UI
- **Projects:** Signal42 Website, Sales Hunter marketing page

### For SaaS Apps (with payments)
- **Primary:** Next.js SaaS Starter (official)
- **Alternative:** SaaS Boilerplate (multi-tenant)
- **Projects:** Sales Hunter, Design Center, Persona Panel

---

## Project-Specific Recommendations

| Project | Recommended Templates |
|---------|----------------------|
| **Sales Hunter / Sales Coach** | Assistant UI + Next.js SaaS Starter + Tremor + Magic UI |
| **Design Center** | Assistant UI + Next.js SaaS Starter + Shadcn Table |
| **Signal Core** | Shadcn Admin + Tremor + Shadcn Table |
| **Doc Ingestion V2** | Next Shadcn Dashboard (has Kanban) + Shadcn Table |
| **RAG Engine V2** | Assistant UI + Shadcn Admin + Tremor |
| **InsightPulse** | Shadcn Admin + Tremor + Magic UI |
| **Multi-Email Assistant** | **Study Inbox Zero** (https://github.com/elie222/inbox-zero) |
| **Signal42 Website** | Add Magic UI for animations |

---

## Must-Use Components

### Assistant UI (AI Chat)

For any project with an AI chat interface:

```bash
npm install @assistant-ui/react
```

Features:
- Message streaming
- Auto-scrolling
- Multi-provider (OpenAI, Anthropic, Gemini)
- Markdown rendering
- Voice input

**GitHub:** https://github.com/assistant-ui/assistant-ui

### Tremor (Dashboard Charts)

For any project with analytics/metrics:

```bash
npm install @tremor/react
```

Features:
- Line, bar, area, donut charts
- KPI cards
- Spark charts
- Data tables

**GitHub:** https://github.com/tremorlabs/tremor

### Shadcn Table (Data Tables)

For any project displaying tabular data:

**GitHub:** https://github.com/sadmann7/shadcn-table

Features:
- Server-side pagination
- Faceted filters (Notion-style)
- Column sorting
- Export

---

## Resource Bookmarks

| Resource | URL | Purpose |
|----------|-----|---------|
| **shadcn.io Templates** | https://www.shadcn.io/template | 221+ free templates |
| **Awesome Shadcn UI** | https://awesome-shadcn-ui.vercel.app/ | Curated components |
| **21st.dev** | https://21st.dev/ | Component marketplace |
| **Magic UI Docs** | https://magicui.design/docs | Animation docs |

---

## Installation Commands

```bash
# Start new Next.js project with shadcn
npx create-next-app@latest my-app --typescript --tailwind --eslint
cd my-app
npx shadcn@latest init

# Clone a template
npx create-next-app my-app --example https://github.com/[template-repo]

# Add all shadcn components at once
npx shadcn@latest add --all
```

---

## See Also

- `frontend/react-templates-database.json` - Full searchable database
- `project-structure.md` - Standard project layout (includes frontend structure)
- `development/docker-guide.md` - Running frontends locally

---

## Maintenance

- **Quarterly:** Review templates for updates, new options
- **When starting new project:** Check database for best template match
- **Last reviewed:** February 2026
