# General AI Project Template

A production-ready starter template designed for AI-assisted software engineering with **Google Antigravity**, **Cursor**, and other LLM coding agents.

This blueprint establishes opinionated engineering standards, architectural rules, code budgets, and automated agent verification from day one.

---

## What's Included

- **`AGENTS.md`**: Universal root workspace rules automatically read by AI coding agents. Includes architectural guidelines and the **SMART** engineering principles.
- **`.agents/rules/smart_codebase.md`**: Modular agent rules enforcing single-responsibility files, strict line counts, and defensive coding.
- **`.agents/skills/ui-screenshot-verification/`**: Standalone, zero-dependency Python tool for reliable headless browser screenshots on Windows (bypassing the Win32 496px minimum window width limitation).
- **`.gitignore`**: Multi-stack ignore rules covering Python, Node/web frameworks, OS artifacts, and major IDEs.

---

## Core Engineering Principles (SMART)

Every project derived from this template adheres to the following constraints:

1. **S — Specific**: One file, one responsibility. Strict separation of concerns (HTML markup, CSS presentation, JS/Python logic). Explicit naming with zero ambiguous abbreviations.
2. **M — Measurable**:
   - **File length budgets**: Target `< 200` lines, warning threshold at `250` lines, hard ceiling at `350` lines.
   - **Function size**: Maximum 30–40 lines per function.
   - **Nesting depth**: Maximum 3 levels of indentation; enforce guard clauses and early returns.
   - **Zero code rot**: No commented-out legacy code, orphaned imports, or dangling variables.
3. **A — Actionable & Modular**: Refactor before feature bloat. When approaching line limits, extract submodules before adding new features.
4. **R — Resilient & Relevant**: YAGNI (You Aren't Gonna Need It). Defensive error handling. Mandatory type hints (Python `typing` / TypeScript / JSDoc).
5. **T — Testable & Trackable**: Deterministic business logic, automated verification before closing tasks, atomic and clean git diffs.

---

## UI & Design Guidelines

- **No Emojis in UI**: Always use scalable vector icons (SVG / Lucide / Feather) in web applications and clean typographic badges in widgets.
- **Strict Layout Alignment**: Proper flexbox/grid centering, consistent padding, and clear typographic hierarchy.
- **Standardized Date Formatting**: User-facing dates follow explicit presentation standards (e.g. `DD.MM.YYYY`), while backend and data stores preserve deterministic ISO formats (`YYYY-MM-DD`).

---

## Getting Started

### 1. Create a Repository from this Template
- **Via GitHub Web**: Click the green **"Use this template"** button at the top of the repository page and select **"Create a new repository"**.
- **Via GitHub CLI**:
  ```bash
  gh repo create my-new-project --template CamyCans/general-ai-project-template --private
  ```

### 2. Customize `AGENTS.md`
Open [`AGENTS.md`](./AGENTS.md) and replace the `Project Overview` section with your project's specific domain, stack, architecture, and goals.

### 3. Verify File Budgets
Run this PowerShell command anytime to verify compliance with line budgets:
```powershell
Get-ChildItem -Recurse -Include *.py,*.js,*.ts,*.css,*.html | Where-Object { $_.FullName -notmatch "node_modules|\.git|dist" } | Select-Object Name, @{Name="Lines";Expression={(Get-Content $_.FullName | Measure-Object -Line).Lines}}
```
