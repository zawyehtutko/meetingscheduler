# Bug Report & Tracking Template

Use this template when creating issues in GitHub or tracking bugs in `task.md`.

## Issue Title: [Short Description]

**Status**: `OPEN` | `IN_PROGRESS` | `RESOLVED`
**Severity**: `CRITICAL` | `HIGH` | `MEDIUM` | `LOW`

### Description
Briefly describe the bug. What happened? What did you expect to happen?

### Reproduction Steps
1.  Run command: `...`
2.  Input: `...`
3.  Error Output:
    ```text
    (Paste error logs here)
    ```

---

## Fix Attempt Log (The 3-Step Loop)

**Attempt 1:**
*   **Hypothesis**: (What do you think is wrong?)
*   **Action**: (What code did you change?)
*   **Result**: (Did it work? If not, what is the new error?)

**Attempt 2 (If Attempt 1 failed):**
*   **Hypothesis**: (Must be different from Attempt 1)
*   **Action**: (Different approach)
*   **Result**: (Did it work?)

**Attempt 3 (STOP & SEARCH):**
*   **Trigger**: Two failed attempts.
*   **Action**: Search web for `[error message] [tech stack] 2025`.
*   **Findings**: (Link to StackOverflow, GitHub Issue, or Docs)
*   **Resolution**: (Final fix based on search)

---

### Root Cause Analysis (Post-Mortem)
*   **Why did this happen?** (e.g., "Outdated API usage", "Race condition")
*   **Prevention**: (How do we prevent this in the future? e.g., "Add unit test", "Update Canon guide")
