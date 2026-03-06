# The "Context & Control" Workflow: A Developer's Guide

## Why This Exists
We've moved to a standardized workflow to solve two common problems:
1.  **Fragmented Knowledge**: Critical info (like deployment steps or API keys) was scattered across random files.
2.  **Inconsistent Context**: AI agents and new developers often lacked the full picture of a project's state.

**The Goal:** Keep **core standards consistent** (via the Canon) while making **project context instant** (via standard repo files).

---

## 1. The Repository Structure
Every repository now has **3 core files** at the root. These are the "Source of Truth" for that project.

### 📄 `AGENTS.md` (Context)
**"What is this project?"**
-   **Purpose**: Explains the mission, architecture, and tech stack.
-   **Audience**: AI agents and new developers joining the project.
-   **Key Content**: System overview, key file locations, and coding conventions.

### 📄 `DEVLOG.md` (Control)
**"What is happening right now?"**
-   **Purpose**: Tracks the active roadmap, current task, and known bugs.
-   **Audience**: You (daily).
-   **Key Content**:
    -   🔴 **Active Task**: What you are working on *right now*.
    -   🟡 **Roadmap**: What's coming next (prioritized).
    -   🐛 **Known Bugs**: Issues to fix or avoid.

### 📄 `TESTING.md` (Verification)
**"How do I prove it works?"**
-   **Purpose**: Quick commands to run the app and verify changes.
-   **Audience**: You and CI/CD.
-   **Key Content**: Quick start commands, health check scripts, and deployment verification steps.

---

## 2. The Canon (`_canon/`)
**"How do we do things here?"**

Instead of repeating the same deployment or API setup instructions in every repo, we keep them in **one central place**: the `canon` repository.

-   **`deployment/`**: Standard guides (e.g., Fly.io deployment).
-   **`development/`**: Coding processes and workflows.
-   **`ai-api-guide.md`**: How to use OpenAI, Anthropic, and Gemini APIs.

**Rule of Thumb:** If it applies to *all* projects, it goes in the **Canon**. If it's specific to *this* project, it goes in the **Repo**.

---

## 3. Developer Workflow

### 🆕 Starting a New Repo
Don't start from scratch.
1.  **Run the Scaffolder**:
    ```bash
    ../_canon/scaffold_repo.sh
    ```
    This automatically creates the 3 core files (`AGENTS.md`, `DEVLOG.md`, `TESTING.md`) from templates.
2.  **Fill in the Blanks**: Update `AGENTS.md` with your project's specific mission.

### 💻 Working on an Existing Repo
1.  **Start of Session**:
    -   Read `DEVLOG.md` to see the **Active Task**.
    -   Check `TESTING.md` to know how to run the app.
2.  **During Work**:
    -   Reference `_canon` guides for standard tasks (deployment, APIs).
3.  **End of Session**:
    -   **Update `DEVLOG.md`**: Mark tasks as done, add new roadmap items.
    -   **Update `TESTING.md`**: If you added a new feature, add a way to test it.

---

## Summary
-   **Keep Repos Clean**: Only project-specific code and the 3 core files.
-   **Use the Canon**: Don't reinvent the wheel; check `_canon` first.
-   **Update as You Go**: The `DEVLOG.md` is a living document. Keep it alive.
