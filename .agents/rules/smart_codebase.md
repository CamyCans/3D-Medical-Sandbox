# SMART Principles & Codebase Maintainability Rules

These rules enforce clean, modular, and maintainable code architecture across projects.

## 1. S — Specific (Single Responsibility & Clean Boundaries)
- **One File, One Responsibility**: Each module/file must serve a single cohesive purpose. Never create multi-purpose "god" scripts.
- **Separation of Concerns**:
  - Keep markup (HTML), visual styling (CSS), and client behavior (JS/TS) in separate dedicated files.
  - Do not keep massive embedded `<style>` or `<script>` tags inside HTML documents.
  - Decouple pure business logic (calculations, state machines, transformations) from rendering or network calls.
- **Explicit Naming**: Use descriptive, self-documenting names. Avoid abbreviations like `calc()`, `h`, `d`, `tmp`, or `res`.
- **Date Formatting (`dd.mm.rrrr` / `dd.mm`)**: Display user-facing dates in standard presentation format (e.g., `DD.MM.YYYY`), never raw timestamps.

## 2. M — Measurable (Strict Complexity & Length Limits)
- **File Length Budgets**:
  - **Ideal Target**: Files should stay under **200 lines**.
  - **Warning Threshold**: **250 lines**. Once reached, extract submodules before adding new features.
  - **Hard Limit**: **350 lines**. No source file (`.py`, `.js`, `.ts`, `.css`) may exceed 350 lines.
- **Function/Method Length**:
  - Maximum **30 to 40 lines** per function.
  - Functions exceeding 40 lines must be broken down into discrete pure helper functions.
- **Indentation / Nesting Limit**:
  - Maximum **3 levels of nesting**.
  - Enforce early returns (guard clauses) to flatten logic.
- **Zero Code Rot**:
  - Remove all commented-out code blocks, unused imports, orphaned variables, and debugging logs before closing tasks.

## 3. A — Actionable & Modular (Refactor Before Bloat)
- **Refactor Before Feature Expansion**:
  - When a file nears its line limit, agents must decompose existing logic into helper files *before* or *during* feature work.
  - Never keep appending code to already bloated files.
- **Reusable Utility Libraries**:
  - Place shared utilities in dedicated modules (e.g. `src/utils/`, `services/`, `css/`).
  - Keep public APIs minimal and keep helper functions unexported or internal.

## 4. R — Resilient & Relevant (Defensive, Type-Annotated, YAGNI)
- **YAGNI (You Aren't Gonna Need It)**:
  - Do not write speculative code or unnecessary abstraction layers. Build only what is needed.
- **Defensive Error Handling**:
  - Gracefully handle edge cases, missing fields, corrupted cache, and network timeouts without unhandled crashes.
- **Type Annotations & Documentation**:
  - Python: All functions must use type annotations (`typing` and standard types).
  - JavaScript / TypeScript: TypeScript types or JSDoc type tags (`@param`, `@returns`).
  - Document the rationale (*why* something is done a certain way) rather than describing obvious syntax.

## 5. T — Testable & Trackable (Determinism, Verification & Git Hygiene)
- **Deterministic Business Logic**:
  - Keep business logic pure and deterministic for easy automated testing.
- **Mandatory Verification**:
  - Always verify changes before completion (e.g. run unit tests, syntax checks, and verify line counts).
  - Test locally before committing or concluding agent tasks.
- **Atomic Diffs**:
  - Ensure commits and edits are focused and minimal. Do not touch unrelated files or perform global formatting passes that pollute diffs.
