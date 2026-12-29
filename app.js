/**
 * DOM wiring for the Test Execution and Defect Tracker.
 * All rules live in logic.js (window.TrackerLogic); this file only
 * renders state, handles events and persists to localStorage.
 */
(function () {
  'use strict';
  var L = window.TrackerLogic;
  var STORAGE_KEY = 'testExecutionTracker.v1';

  var state = load();

  function load() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed.cases) && Array.isArray(parsed.defects)) return parsed;
      }
    } catch (e) { /* corrupted storage -> fall through to sample data */ }
    var cases = L.sampleCases(L.todayISO());
    return { cases: cases, defects: L.sampleDefects(cases), target: 10 };
  }

  function save() {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showMessage(text, isError) {
    var el = $('message');
    el.textContent = text;
    el.className = 'message ' + (isError ? 'error' : 'ok');
  }

  function statusBadge(status) {
    var cls = {
      'Pass': 'badge-pass', 'Fail': 'badge-fail',
      'Blocked': 'badge-blocked', 'Not Run': 'badge-notrun',
      'Open': 'badge-open', 'Fixed': 'badge-fixed',
      'Retest': 'badge-retest', 'Closed': 'badge-closed'
    }[status] || 'badge-notrun';
    return '<span class="badge ' + cls + '">' + esc(status) + '</span>';
  }

  function sampleBadge(item) {
    return item.isSample ? ' <span class="badge badge-sample">SAMPLE</span>' : '';
  }

  function render() {
    renderDashboard();
    renderTarget();
    renderModuleFilter();
    renderCases();
    renderDefects();
  }

  function renderDashboard() {
    var s = L.computeStats(state.cases);
    $('statTotal').textContent = s.total;
    $('statPass').textContent = s.pass;
    $('statPassPct').textContent = s.passPercent + '%';
    $('statFail').textContent = s.fail;
    $('statBlocked').textContent = s.blocked;
    $('statNotRun').textContent = s.notRun;
    $('statOpenDefects').textContent = L.defectStats(state.defects).open;
  }

  function renderTarget() {
    var p = L.dailyProgress(state.cases, state.target, L.todayISO());
    $('targetInput').value = state.target;
    $('targetSummary').textContent = p.target === 0
      ? p.executedToday + ' executed today. Set a target above 0 to track progress.'
      : p.executedToday + ' of ' + p.target + ' executed today (' + p.percent + '%)' +
        (p.met ? ' — daily target met.' : ' — ' + p.remaining + ' to go.');
    var bar = $('targetBar');
    bar.style.width = p.percent + '%';
    bar.className = 'progress-bar' + (p.met ? ' met' : '');
  }

  function renderModuleFilter() {
    var select = $('filterModule');
    var current = select.value || 'All';
    var modules = L.listModules(state.cases);
    select.innerHTML = '<option>All</option>' + modules.map(function (m) {
      return '<option' + (m === current ? ' selected' : '') + '>' + esc(m) + '</option>';
    }).join('');
    if (current !== 'All' && modules.indexOf(current) === -1) select.value = 'All';
  }

  function renderCases() {
    var visible = L.filterCases(state.cases, {
      query: $('filterQuery').value,
      status: $('filterStatus').value,
      module: $('filterModule').value,
      priority: $('filterPriority').value
    });
    $('caseEmpty').hidden = visible.length > 0;
    $('caseBody').innerHTML = visible.map(function (c) {
      var statusOptions = L.EXECUTION_STATUSES.map(function (s) {
        return '<option' + (s === c.status ? ' selected' : '') + '>' + s + '</option>';
      }).join('');
      return '<tr data-id="' + esc(c.id) + '">' +
        '<td>' + esc(c.id) + sampleBadge(c) + '</td>' +
        '<td>' + esc(c.title) + '</td>' +
        '<td>' + esc(c.module) + '</td>' +
        '<td>' + esc(c.priority) + '</td>' +
        '<td>' + statusBadge(c.status) +
          '<select class="exec-status" aria-label="Execution status for ' + esc(c.id) + '">' +
          statusOptions + '</select></td>' +
        '<td><input class="exec-actual" type="text" value="' + esc(c.actualResult) +
          '" placeholder="What actually happened"></td>' +
        '<td><input class="exec-remarks" type="text" value="' + esc(c.remarks) +
          '" placeholder="Remarks / blocker"></td>' +
        '<td><input class="exec-date" type="date" value="' +
          esc(c.executedOn || L.todayISO()) + '"></td>' +
        '<td><div class="actions">' +
          '<button type="button" class="small exec-save">Save execution</button>' +
          '<button type="button" class="small secondary case-delete">Delete</button>' +
        '</div></td></tr>';
    }).join('');
  }

  function renderDefects() {
    var failed = state.cases.filter(function (c) { return c.status === 'Fail'; });
    $('defectCase').innerHTML = failed.length
      ? failed.map(function (c) {
          return '<option value="' + esc(c.id) + '">' + esc(c.id) + ' — ' + esc(c.title) + '</option>';
        }).join('')
      : '<option value="">(no failed test cases)</option>';

    $('defectEmpty').hidden = state.defects.length > 0;
    $('defectBody').innerHTML = state.defects.map(function (d) {
      var next = L.DEFECT_TRANSITIONS[d.status] || [];
      var moveOptions = '<option value="">—</option>' + next.map(function (s) {
        return '<option>' + s + '</option>';
      }).join('');
      return '<tr data-id="' + esc(d.id) + '">' +
        '<td>' + esc(d.id) + sampleBadge(d) + '</td>' +
        '<td>' + esc(d.testCaseId) + '</td>' +
        '<td>' + esc(d.title) + '</td>' +
        '<td>' + esc(d.severity) + '</td>' +
        '<td>' + esc(d.priority) + '</td>' +
        '<td>' + statusBadge(d.status) + '</td>' +
        '<td><select class="defect-move" aria-label="Move defect ' + esc(d.id) + ' to">' +
          moveOptions + '</select></td></tr>';
    }).join('');
  }

  // ---- Events ----

  $('addCaseForm').addEventListener('submit', function (e) {
    e.preventDefault();
    try {
      var created = L.createTestCase({
        id: $('newId').value,
        title: $('newTitle').value,
        module: $('newModule').value,
        priority: $('newPriority').value
      }, state.cases);
      state.cases.push(created);
      save(); render();
      e.target.reset();
      $('newPriority').value = 'Medium';
      showMessage('Test case ' + created.id + ' added.', false);
    } catch (err) { showMessage(err.message, true); }
  });

  function runImport(text) {
    var result = L.importCases(text, state.cases);
    state.cases = state.cases.concat(result.added);
    save(); render();
    var msg = result.added.length + ' test case(s) imported.';
    if (result.errors.length) msg += ' Skipped: ' + result.errors.join(' ');
    showMessage(msg, result.added.length === 0);
  }

  $('importBtn').addEventListener('click', function () {
    runImport($('importText').value);
  });

  $('importFile').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { runImport(String(reader.result)); };
    reader.onerror = function () { showMessage('Could not read that file.', true); };
    reader.readAsText(file);
    e.target.value = '';
  });

  $('saveTargetBtn').addEventListener('click', function () {
    var value = Math.floor(Number($('targetInput').value));
    if (!Number.isFinite(value) || value < 0) {
      showMessage('Daily target must be a number of 0 or more.', true);
      return;
    }
    state.target = value;
    save(); renderTarget();
    showMessage('Daily target set to ' + value + '.', false);
  });

  ['filterQuery', 'filterStatus', 'filterModule', 'filterPriority'].forEach(function (id) {
    $(id).addEventListener('input', renderCases);
    $(id).addEventListener('change', renderCases);
  });

  $('caseBody').addEventListener('click', function (e) {
    var row = e.target.closest('tr');
    if (!row) return;
    var id = row.getAttribute('data-id');
    var index = state.cases.findIndex(function (c) { return c.id === id; });
    if (index === -1) return;

    if (e.target.classList.contains('exec-save')) {
      try {
        state.cases[index] = L.executeTestCase(state.cases[index], {
          status: row.querySelector('.exec-status').value,
          actualResult: row.querySelector('.exec-actual').value,
          remarks: row.querySelector('.exec-remarks').value,
          executedOn: row.querySelector('.exec-date').value
        });
        save(); render();
        showMessage(id + ' marked ' + state.cases[index].status + '.', false);
      } catch (err) { showMessage(err.message, true); }
    } else if (e.target.classList.contains('case-delete')) {
      if (!window.confirm('Delete test case ' + id + '?')) return;
      state.cases.splice(index, 1);
      save(); render();
      showMessage(id + ' deleted.', false);
    }
  });

  $('addDefectForm').addEventListener('submit', function (e) {
    e.preventDefault();
    try {
      var defect = L.createDefect({
        testCaseId: $('defectCase').value,
        title: $('defectTitle').value,
        severity: $('defectSeverity').value,
        priority: $('defectPriority').value
      }, state.defects, state.cases);
      state.defects.push(defect);
      save(); render();
      $('defectTitle').value = '';
      showMessage('Defect ' + defect.id + ' raised against ' + defect.testCaseId + '.', false);
    } catch (err) { showMessage(err.message, true); }
  });

  $('defectBody').addEventListener('change', function (e) {
    if (!e.target.classList.contains('defect-move') || !e.target.value) return;
    var row = e.target.closest('tr');
    var id = row.getAttribute('data-id');
    var index = state.defects.findIndex(function (d) { return d.id === id; });
    if (index === -1) return;
    try {
      state.defects[index] = L.updateDefectStatus(state.defects[index], e.target.value);
      save(); render();
      showMessage(id + ' moved to ' + state.defects[index].status + '.', false);
    } catch (err) {
      showMessage(err.message, true);
      renderDefects();
    }
  });

  $('exportBtn').addEventListener('click', function () {
    var blob = new Blob([L.toCSV(state.cases)], { type: 'text/csv' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'test-execution-results-' + L.todayISO() + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showMessage('Execution results exported as CSV.', false);
  });

  $('loadSampleBtn').addEventListener('click', function () {
    if (!window.confirm('Replace current data with the labelled sample data?')) return;
    var cases = L.sampleCases(L.todayISO());
    state = { cases: cases, defects: L.sampleDefects(cases), target: state.target || 10 };
    save(); render();
    showMessage('Sample data reloaded (fictional, marked SAMPLE).', false);
  });

  $('clearBtn').addEventListener('click', function () {
    if (!window.confirm('Delete all test cases, defects and the daily target?')) return;
    state = { cases: [], defects: [], target: 10 };
    save(); render();
    showMessage('All data cleared. Add your own test cases to begin.', false);
  });

  render();
})();
