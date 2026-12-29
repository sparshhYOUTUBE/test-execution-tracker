'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const DAY = '2026-12-29';

function makeCases() {
  return [
    L.createTestCase({ id: 'TC-001', title: 'Login works', module: 'Login', priority: 'High' }, []),
    L.createTestCase({ id: 'TC-002', title: 'Search works', module: 'Search', priority: 'Low' }, [])
  ];
}

// --- ID generation ---
test('generateId starts at 001 with no existing ids', () => {
  assert.equal(L.generateId('TC', []), 'TC-001');
});

test('generateId continues after the highest existing id, ignoring foreign prefixes', () => {
  assert.equal(L.generateId('TC', ['TC-001', 'TC-009', 'DEF-100', 'junk']), 'TC-010');
  assert.equal(L.generateId('DEF', ['DEF-002']), 'DEF-003');
});

// --- Test case creation / validation ---
test('createTestCase defaults to Not Run and auto-generates an id', () => {
  const c = L.createTestCase({ title: '  Checkout  ', module: 'Checkout' }, makeCases());
  assert.equal(c.id, 'TC-003');
  assert.equal(c.title, 'Checkout');
  assert.equal(c.priority, 'Medium');
  assert.equal(c.status, 'Not Run');
  assert.equal(c.executedOn, null);
});

test('createTestCase rejects missing title/module and bad priority', () => {
  assert.throws(() => L.createTestCase({ title: '', module: 'X' }, []), /Title is required/);
  assert.throws(() => L.createTestCase({ title: 'T', module: '' }, []), /Module is required/);
  assert.throws(
    () => L.createTestCase({ title: 'T', module: 'M', priority: 'Urgent' }, []),
    /Priority must be one of/
  );
});

test('createTestCase rejects a duplicate id', () => {
  assert.throws(
    () => L.createTestCase({ id: 'TC-001', title: 'Dup', module: 'Login' }, makeCases()),
    /already exists/
  );
});

// --- Execution ---
test('executeTestCase records pass with date and does not mutate the original', () => {
  const original = makeCases()[0];
  const done = L.executeTestCase(original, {
    status: 'Pass', actualResult: 'OK', remarks: '', executedOn: DAY
  });
  assert.equal(done.status, 'Pass');
  assert.equal(done.executedOn, DAY);
  assert.equal(original.status, 'Not Run');
});

test('a Fail execution requires an actual result', () => {
  assert.throws(
    () => L.executeTestCase(makeCases()[0], { status: 'Fail', actualResult: ' ', executedOn: DAY }),
    /Actual result is required/
  );
});

test('a Blocked execution requires remarks naming the blocker', () => {
  assert.throws(
    () => L.executeTestCase(makeCases()[0], { status: 'Blocked', remarks: '', executedOn: DAY }),
    /Remarks are required/
  );
});

test('execution rejects Not Run and invalid dates', () => {
  assert.throws(
    () => L.executeTestCase(makeCases()[0], { status: 'Not Run', executedOn: DAY }),
    /Execution status must be/
  );
  assert.throws(
    () => L.executeTestCase(makeCases()[0], { status: 'Pass', executedOn: '2026-02-30' }),
    /valid YYYY-MM-DD/
  );
  assert.equal(L.isValidISODate('2026-12-29'), true);
  assert.equal(L.isValidISODate('29-12-2026'), false);
});

// --- Stats ---
test('computeStats counts each status and pass % of executed', () => {
  const cases = L.sampleCases(DAY); // 3 Pass, 1 Fail, 1 Blocked, 3 Not Run
  const s = L.computeStats(cases);
  assert.deepEqual(
    { total: s.total, pass: s.pass, fail: s.fail, blocked: s.blocked, notRun: s.notRun, executed: s.executed },
    { total: 8, pass: 3, fail: 1, blocked: 1, notRun: 3, executed: 5 }
  );
  assert.equal(s.passPercent, 60);
});

test('computeStats on an empty list is all zeros (no divide-by-zero)', () => {
  const s = L.computeStats([]);
  assert.equal(s.total, 0);
  assert.equal(s.passPercent, 0);
});

// --- Daily target ---
test('dailyProgress counts only cases executed on the given day', () => {
  const cases = L.sampleCases(DAY);
  const p = L.dailyProgress(cases, 10, DAY);
  assert.equal(p.executedToday, 5);
  assert.equal(p.remaining, 5);
  assert.equal(p.percent, 50);
  assert.equal(p.met, false);
  assert.equal(L.dailyProgress(cases, 10, '2026-12-28').executedToday, 0);
});

test('dailyProgress caps percent at 100 and reports target met', () => {
  const p = L.dailyProgress(L.sampleCases(DAY), 4, DAY);
  assert.equal(p.percent, 100);
  assert.equal(p.remaining, 0);
  assert.equal(p.met, true);
});

test('dailyProgress with zero/invalid target does not divide by zero', () => {
  const p = L.dailyProgress(L.sampleCases(DAY), 0, DAY);
  assert.equal(p.percent, 0);
  assert.equal(p.met, false);
  assert.equal(L.dailyProgress([], 'abc', DAY).target, 0);
});

// --- Filtering / search ---
test('filterCases filters by status, module and priority together', () => {
  const cases = L.sampleCases(DAY);
  assert.equal(L.filterCases(cases, { status: 'Pass' }).length, 3);
  assert.equal(L.filterCases(cases, { module: 'Checkout' }).length, 2);
  assert.equal(L.filterCases(cases, { status: 'Not Run', priority: 'High' }).length, 1);
  assert.equal(L.filterCases(cases, { status: 'All', module: 'All', priority: 'All' }).length, 8);
});

test('filterCases search matches id, title and module case-insensitively', () => {
  const cases = L.sampleCases(DAY);
  assert.deepEqual(L.filterCases(cases, { query: 'tc-004' }).map((c) => c.id), ['TC-004']);
  assert.equal(L.filterCases(cases, { query: 'LOGIN' }).length, 2);
  assert.equal(L.filterCases(cases, { query: 'no-such-thing' }).length, 0);
});

test('listModules returns sorted unique modules', () => {
  assert.deepEqual(
    L.listModules(L.sampleCases(DAY)),
    ['Cart', 'Checkout', 'Login', 'Orders', 'Profile', 'Search']
  );
});

// --- CSV export ---
test('csvEscape quotes commas, quotes and newlines', () => {
  assert.equal(L.csvEscape('plain'), 'plain');
  assert.equal(L.csvEscape('a,b'), '"a,b"');
  assert.equal(L.csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(L.csvEscape('line1\nline2'), '"line1\nline2"');
  assert.equal(L.csvEscape(null), '');
});

test('toCSV writes a header plus one row per case and marks sample data', () => {
  const csv = L.toCSV(L.sampleCases(DAY));
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 9);
  assert.match(lines[0], /^ID,Title,Module,Priority,Status/);
  assert.match(lines[1], /SAMPLE$/);
});

// --- CSV import ---
test('parseCSV handles quoted commas and escaped quotes', () => {
  const rows = L.parseCSV('id,title\nTC-1,"Hello, ""world"""\r\nTC-2,Plain\n');
  assert.deepEqual(rows, [['id', 'title'], ['TC-1', 'Hello, "world"'], ['TC-2', 'Plain']]);
});

test('importCases imports good rows, auto-ids blanks and normalises priority case', () => {
  const csv = 'id,title,module,priority\nTC-100,Alpha,Login,high\n,Beta,Cart,\n';
  const r = L.importCases(csv, []);
  assert.equal(r.errors.length, 0);
  assert.equal(r.added.length, 2);
  assert.equal(r.added[0].priority, 'High');
  assert.equal(r.added[1].id, 'TC-101');
  assert.equal(r.added[1].status, 'Not Run');
});

test('importCases reports bad rows but still imports the good ones', () => {
  const csv = 'title,module\nGood,Login\n,Cart\nAlso good,Search\n';
  const r = L.importCases(csv, []);
  assert.equal(r.added.length, 2);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /Row 3/);
});

test('importCases rejects a CSV without title/module headers and duplicate ids', () => {
  assert.match(L.importCases('foo,bar\n1,2\n', []).errors[0], /header must include/);
  const dup = L.importCases('id,title,module\nTC-001,X,Login\n', makeCases());
  assert.equal(dup.added.length, 0);
  assert.match(dup.errors[0], /already exists/);
});

test('exported CSV round-trips through the parser', () => {
  const rows = L.parseCSV(L.toCSV(L.sampleCases(DAY)));
  assert.equal(rows.length, 9);
  assert.equal(rows[4][0], 'TC-004');
  assert.equal(rows[4][4], 'Fail');
});

// --- Defects ---
test('createDefect links to a failed case and starts Open with a DEF id', () => {
  const cases = L.sampleCases(DAY);
  const d = L.createDefect(
    { testCaseId: 'TC-004', title: 'Cart count wrong', severity: 'Major', priority: 'High' },
    [], cases
  );
  assert.equal(d.id, 'DEF-001');
  assert.equal(d.status, 'Open');
  assert.equal(d.testCaseId, 'TC-004');
});

test('createDefect refuses non-failed or unknown test cases', () => {
  const cases = L.sampleCases(DAY);
  assert.throws(
    () => L.createDefect({ testCaseId: 'TC-001', title: 'X', severity: 'Minor' }, [], cases),
    /only be raised against a failed/
  );
  assert.throws(
    () => L.createDefect({ testCaseId: 'TC-999', title: 'X', severity: 'Minor' }, [], cases),
    /existing test case/
  );
});

test('defect life cycle allows Open->Fixed->Retest->Closed and Retest reopen', () => {
  let d = L.sampleDefects(L.sampleCases(DAY))[0];
  d = L.updateDefectStatus(d, 'Fixed');
  d = L.updateDefectStatus(d, 'Retest');
  const reopened = L.updateDefectStatus(d, 'Open');
  assert.equal(reopened.status, 'Open');
  d = L.updateDefectStatus(d, 'Closed');
  assert.equal(d.status, 'Closed');
});

test('defect life cycle rejects illegal jumps like Open->Closed', () => {
  const d = L.sampleDefects(L.sampleCases(DAY))[0];
  assert.equal(L.canTransitionDefect('Open', 'Closed'), false);
  assert.throws(() => L.updateDefectStatus(d, 'Closed'), /Cannot move a defect/);
  assert.throws(() => L.updateDefectStatus(d, 'Banana'), /Defect status must be/);
});

test('defectStats counts by status', () => {
  const cases = L.sampleCases(DAY);
  const defects = [
    L.createDefect({ testCaseId: 'TC-004', title: 'A', severity: 'Major' }, [], cases),
    L.updateDefectStatus(
      L.createDefect({ testCaseId: 'TC-004', title: 'B', severity: 'Minor' },
        [{ id: 'DEF-001' }], cases),
      'Fixed'
    )
  ];
  assert.deepEqual(L.defectStats(defects),
    { total: 2, open: 1, fixed: 1, retest: 0, closed: 0 });
});

// --- Sample data honesty ---
test('sample data is 8 cases, every one labelled SAMPLE, with one sample defect', () => {
  const cases = L.sampleCases(DAY);
  assert.equal(cases.length, 8);
  assert.ok(cases.every((c) => c.isSample && c.title.includes('[SAMPLE]')));
  const defects = L.sampleDefects(cases);
  assert.equal(defects.length, 1);
  assert.ok(defects[0].isSample && defects[0].title.includes('[SAMPLE]'));
});
