# Test Execution and Defect Tracker

**Category:** QA / Manual Testing
**Author:** Sparsh Dixit
**Stack:** HTML, CSS, vanilla JavaScript — zero dependencies, no build step.

A small web app that mirrors the day-to-day work of a manual QA / Quality
Services associate: executing test cases against a daily target, recording
Pass / Fail / Blocked results with evidence, and raising and tracking defects
through their life cycle.

## Honest sample-data note

The app opens with **8 pre-loaded test cases and 1 defect that are fictional
sample data**, created only to demonstrate the workflow. Every sample item is
labelled `[SAMPLE]` in its title, carries a yellow **SAMPLE** badge in the UI,
and is marked `SAMPLE` in CSV exports. They are not real project data, and no
real users, metrics, or results are claimed anywhere in this project.
Use **Clear all data** to remove them and start with your own cases.

## Features

- **Test cases** — add a case with ID (auto-generated `TC-001`, `TC-002`, …
  if left blank), title, module, and priority (High / Medium / Low).
  Duplicate IDs are rejected.
- **CSV import** — paste CSV or import a `.csv` file with header
  `id,title,module,priority` (id and priority optional). Bad rows are
  reported by row number; good rows are still imported.
- **Execution** — mark each case **Pass / Fail / Blocked** with actual result,
  remarks, and execution date. The rules enforce good reporting habits:
  a Fail requires an actual result (needed for the defect report) and a
  Blocked requires remarks naming the blocker.
- **Daily target** — set a target number of executions for today; a progress
  bar shows executed-today vs target, how many remain, and when the target
  is met.
- **Dashboard** — total cases, Pass, Fail, Blocked, Not Run, pass % of
  executed cases, and open-defect count.
- **Defect log** — raise a defect only against a **failed** test case, with
  severity (Critical / Major / Minor / Trivial) and priority. Status follows
  the defect life cycle **Open → Fixed → Retest → Closed**; Retest can reopen
  a defect if the fix does not work, and illegal jumps (e.g. Open → Closed)
  are rejected.
- **Search & filter** — by free text (ID / title / module), status, module,
  and priority.
- **CSV export** — download all execution results as a CSV file, with proper
  escaping of commas, quotes, and newlines.
- **Persistence** — data is saved in the browser's `localStorage`; nothing is
  sent anywhere. Reloading the page keeps your data.

## How to run

Open `index.html` directly in any modern browser — no server, install, or
internet connection needed.

## How to run the tests

The business rules live in `logic.js`, written UMD-style so the exact same
file runs in the browser and in Node. Unit tests use Node's built-in test
runner (no packages to install):

```bash
node --test tests/logic.test.js
```

30 tests cover ID generation, validation, execution rules, dashboard stats,
daily-target progress, filtering/search, CSV escaping/parsing/import/export
round-trip, defect creation rules, and the defect life cycle.

## Project structure

| File | Purpose |
|---|---|
| `index.html` | Page structure |
| `styles.css` | Styling (clean, professional, responsive) |
| `logic.js` | Pure business logic — validation, stats, daily progress, filtering, CSV, defects. No DOM. |
| `app.js` | DOM wiring, rendering, `localStorage` persistence |
| `tests/logic.test.js` | `node:test` unit tests for `logic.js` |

## Skills demonstrated

- Manual test execution workflow: test cases, Pass/Fail/Blocked statuses,
  actual results, remarks, execution dates
- Daily target tracking and execution-progress reporting
- Defect reporting: linking defects to failed cases, severity vs priority,
  and the Open → Fixed → Retest → Closed defect life cycle
- Data validation that enforces reporting discipline (no Fail without an
  actual result, no Blocked without a stated blocker)
- CSV import/export with correct escaping
- Separating pure logic from UI code and unit-testing it (30 tests, Node's
  built-in runner, zero dependencies)
- Honest labelling of sample/demo data
