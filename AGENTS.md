# AGENTS.md

## Project Overview
<!-- Replace this section with your project overview, core purpose, architecture, and tech stack -->
**Project Name** is a [description of project].

---

## Architectural Principles & Strict Guidelines
1. **Never use emojis in the UI or widgets**: Always use SVG icons (Lucide / Feather style vector icons) in web interfaces, and clean typographic labels or text badges in widgets.
2. **Proper centering and alignment**: All cards, badges, modal dialogs, and headers must follow strict flex/grid alignment with consistent padding and typographic hierarchy.
3. **Date Formatting (`dd.mm.rrrr` / `dd.mm`)**: All user-facing dates displayed in the UI, headers, and status cards must strictly follow the standard format `DD.MM.YYYY` (e.g., `15.10.2026`), or `DD.MM` where the year is omitted/not needed, never raw unformatted timestamps. Internal data structures and APIs may retain ISO `YYYY-MM-DD` for deterministic sorting and storage, but presentation to the user must always be transformed to user format.

---

## SMART Codebase Quality & Engineering Rules
All agents working on this codebase must strictly adhere to the following SMART principles to maintain code cleanliness, modularity, and long-term maintainability.

### S — Specific (Single Responsibility & Explicit Scope)
- **One File, One Responsibility**: Every file must have a single, well-defined reason to change. Avoid "god files" and kitchen-sink utilities.
- **Separation of Concerns**:
  - Separate markup (HTML), presentation (CSS), and behavior/logic (JavaScript/TypeScript/Python).
  - Do not embed massive CSS styles or multi-hundred-line JavaScript logic inside HTML files. Decompose them into linked modular files.
  - Separate pure data transformation (parsing, formatting, date math) from I/O (network scraping, DOM manipulation, file writing).
- **Explicit Naming**: Functions, variables, and files must clearly indicate their intent without ambiguous abbreviations (e.g., use `calculateTimeRemaining()` and `formatScheduleSlot()`, not `calc()` or `slot()`).

### M — Measurable (Strict Limits on File Length & Complexity)
Agents must treat code length and complexity metrics as hard constraints:
- **File Length Budgets**:
  - **Target**: Files should ideally stay under **200 lines**.
  - **Warning Threshold**: **250 lines**. Once a file approaches or exceeds 250 lines, refactor by extracting helper modules.
  - **Hard Maximum**: **350 lines**. No source code file (`.py`, `.js`, `.ts`, `.css`) may exceed 350 lines.
- **Function & Method Size**:
  - Maximum **30 to 40 lines** per function/method.
  - Break long routines into smaller, self-contained pure functions with single purposes.
- **Indentation & Nesting Limit**:
  - Maximum **3 levels of nesting** (loops, conditionals, callbacks).
  - Use guard clauses and early returns (`if (!data) return;`) to keep execution paths flat.
- **Zero Code Rot**:
  - No commented-out legacy code, dead variables, or unreferenced functions.
  - No orphaned imports or dangling dependencies.

### A — Actionable & Modular (Refactor Before Bloat)
- **Refactor Before Feature Expansion**:
  - Before adding new features or extensive logic to an existing file that is nearing the length threshold, extract existing helpers into dedicated submodules first.
  - Never fix or extend a file by simply appending dozens of lines to an already oversized file.
- **Loose Coupling & Composable Utilities**:
  - Build helper libraries of pure, stateless utility functions (e.g., date-time utilities, string normalizers, DOM helpers) that can be imported across components.
  - Keep module public APIs small and explicit; do not expose internal implementation details.

### R — Resilient & Relevant (Defensive, Type-Annotated, YAGNI)
- **YAGNI (You Aren't Gonna Need It)**:
  - Implement only what is required by the task or immediate roadmap. Do not build speculative abstractions, complex plugin architectures, or unused utility layers.
- **Defensive Error Handling**:
  - Code must gracefully handle variations in inputs, missing fields, connection timeouts, and edge cases without silent corruption or unhandled crashes.
- **Type Annotations & Documentation**:
  - Python: All function signatures must include type annotations (`typing` / built-in types) and return types.
  - JavaScript / TypeScript: Use TypeScript types or JSDoc comments with `@param` and `@returns` types for core functions.
  - Document the *why* (non-obvious domain decisions, architectural choices), not the *what* (trivial syntax).

### T — Testable & Trackable (Determinism, Verification & Clean Diffs)
- **Deterministic Business Logic**:
  - Core logic (date calculations, state transitions, validation) must be pure functions with predictable inputs and outputs, free of hidden side effects.
- **Verification Requirement**:
  - Every agent change must be validated: run unit tests, verify file line counts, check syntax, or test local servers before concluding work.
- **Atomic, Minimal Diffs**:
  - Keep changes scoped to the task at hand. Avoid mass-reformatting unrelated files, touching untouched lines, or creating unnecessary git noise.

---

## Testing & Local Development
- Verify file sizes and compliance:
  ```powershell
  Get-ChildItem -Recurse -Include *.py,*.js,*.ts,*.css,*.html | Where-Object { $_.FullName -notmatch "node_modules|\.git|dist" } | Select-Object Name, @{Name="Lines";Expression={(Get-Content $_.FullName | Measure-Object -Line).Lines}}
  ```
