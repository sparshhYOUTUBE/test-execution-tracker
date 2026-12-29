/**
 * Test Execution and Defect Tracker — pure logic.
 * UMD-style: works in the browser (window.TrackerLogic) and in Node
 * (module.exports) so the same code is unit-tested with node:test.
 * No DOM, no localStorage, no dependencies in this file.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TrackerLogic = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PRIORITIES = ['High', 'Medium', 'Low'];
  var STATUSES = ['Not Run', 'Pass', 'Fail', 'Blocked'];
  var EXECUTION_STATUSES = ['Pass', 'Fail', 'Blocked'];
  var SEVERITIES = ['Critical', 'Major', 'Minor', 'Trivial'];
  var DEFECT_STATUSES = ['Open', 'Fixed', 'Retest', 'Closed'];

  // Defect life cycle: Open -> Fixed -> Retest -> Closed.
  // Retest can also reopen (fix did not work). Closed is terminal
  // unless explicitly reopened to Open.
  var DEFECT_TRANSITIONS = {
    Open: ['Fixed'],
    Fixed: ['Retest'],
    Retest: ['Closed', 'Open'],
    Closed: ['Open']
  };

  function trim(v) {
    return typeof v === 'string' ? v.trim() : '';
  }

  function todayISO(date) {
    var d = date instanceof Date ? date : new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function isValidISODate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
    var parts = s.split('-').map(Number);
    var d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return (
      d.getUTCFullYear() === parts[0] &&
      d.getUTCMonth() === parts[1] - 1 &&
      d.getUTCDate() === parts[2]
    );
  }

  /**
   * Next sequential ID for a prefix, e.g. generateId('TC', ['TC-001','TC-003'])
   * -> 'TC-004'. IDs that do not match the prefix pattern are ignored.
   */
  function generateId(prefix, existingIds) {
    var max = 0;
    (existingIds || []).forEach(function (id) {
      var m = new RegExp('^' + prefix + '-(\\d+)$').exec(trim(id));
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return prefix + '-' + String(max + 1).padStart(3, '0');
  }

  function validateTestCase(input, existingCases) {
    var errors = [];
    input = input || {};
    var id = trim(input.id);
    var title = trim(input.title);
    var mod = trim(input.module);
    var priority = trim(input.priority) || 'Medium';

    if (id && !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id)) {
      errors.push('ID may only contain letters, numbers, hyphens and underscores.');
    }
    if (id && existingCases && existingCases.some(function (c) { return c.id === id; })) {
      errors.push('A test case with ID ' + id + ' already exists.');
    }
    if (!title) errors.push('Title is required.');
    if (title.length > 200) errors.push('Title must be 200 characters or fewer.');
    if (!mod) errors.push('Module is required.');
    if (PRIORITIES.indexOf(priority) === -1) {
      errors.push('Priority must be one of: ' + PRIORITIES.join(', ') + '.');
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function createTestCase(input, existingCases) {
    existingCases = existingCases || [];
    var check = validateTestCase(input, existingCases);
    if (!check.valid) throw new Error(check.errors.join(' '));
    var id = trim(input.id) ||
      generateId('TC', existingCases.map(function (c) { return c.id; }));
    return {
      id: id,
      title: trim(input.title),
      module: trim(input.module),
      priority: trim(input.priority) || 'Medium',
      status: 'Not Run',
      actualResult: '',
      remarks: '',
      executedOn: null,
      isSample: Boolean(input.isSample)
    };
  }

  function validateExecution(input) {
    var errors = [];
    input = input || {};
    var status = trim(input.status);
    if (EXECUTION_STATUSES.indexOf(status) === -1) {
      errors.push('Execution status must be one of: ' + EXECUTION_STATUSES.join(', ') + '.');
    }
    if (status === 'Fail' && !trim(input.actualResult)) {
      errors.push('Actual result is required when a test case fails (needed for the defect report).');
    }
    if (status === 'Blocked' && !trim(input.remarks)) {
      errors.push('Remarks are required when a test case is blocked (state the blocker).');
    }
    var date = trim(input.executedOn);
    if (!date) errors.push('Execution date is required.');
    else if (!isValidISODate(date)) errors.push('Execution date must be a valid YYYY-MM-DD date.');
    return { valid: errors.length === 0, errors: errors };
  }

  /** Returns a new test-case object; the original is not mutated. */
  function executeTestCase(testCase, execution) {
    var check = validateExecution(execution);
    if (!check.valid) throw new Error(check.errors.join(' '));
    return Object.assign({}, testCase, {
      status: trim(execution.status),
      actualResult: trim(execution.actualResult),
      remarks: trim(execution.remarks),
      executedOn: trim(execution.executedOn)
    });
  }

  function computeStats(cases) {
    cases = cases || [];
    var stats = {
      total: cases.length, pass: 0, fail: 0, blocked: 0, notRun: 0,
      executed: 0, passPercent: 0
    };
    cases.forEach(function (c) {
      if (c.status === 'Pass') stats.pass += 1;
      else if (c.status === 'Fail') stats.fail += 1;
      else if (c.status === 'Blocked') stats.blocked += 1;
      else stats.notRun += 1;
    });
    stats.executed = stats.pass + stats.fail + stats.blocked;
    // Pass % is of executed cases (not-run cases say nothing about quality yet).
    stats.passPercent = stats.executed === 0
      ? 0
      : Math.round((stats.pass / stats.executed) * 1000) / 10;
    return stats;
  }

  function dailyProgress(cases, target, dateStr) {
    var t = Number(target);
    if (!Number.isFinite(t) || t < 0) t = 0;
    t = Math.floor(t);
    var day = isValidISODate(dateStr) ? dateStr : todayISO();
    var executedToday = (cases || []).filter(function (c) {
      return c.executedOn === day && EXECUTION_STATUSES.indexOf(c.status) !== -1;
    }).length;
    return {
      date: day,
      target: t,
      executedToday: executedToday,
      remaining: Math.max(0, t - executedToday),
      percent: t === 0 ? 0 : Math.min(100, Math.round((executedToday / t) * 100)),
      met: t > 0 && executedToday >= t
    };
  }

  function filterCases(cases, filters) {
    filters = filters || {};
    var q = trim(filters.query).toLowerCase();
    return (cases || []).filter(function (c) {
      if (filters.status && filters.status !== 'All' && c.status !== filters.status) return false;
      if (filters.module && filters.module !== 'All' && c.module !== filters.module) return false;
      if (filters.priority && filters.priority !== 'All' && c.priority !== filters.priority) return false;
      if (q) {
        var hay = (c.id + ' ' + c.title + ' ' + c.module + ' ' + c.remarks).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function listModules(cases) {
    var seen = {};
    (cases || []).forEach(function (c) { if (c.module) seen[c.module] = true; });
    return Object.keys(seen).sort();
  }

  // ---- CSV ----

  function csvEscape(value) {
    var s = value === null || value === undefined ? '' : String(value);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  var CSV_HEADERS = ['ID', 'Title', 'Module', 'Priority', 'Status',
    'Actual Result', 'Remarks', 'Executed On', 'Sample Data'];

  function toCSV(cases) {
    var lines = [CSV_HEADERS.join(',')];
    (cases || []).forEach(function (c) {
      lines.push([
        c.id, c.title, c.module, c.priority, c.status,
        c.actualResult, c.remarks, c.executedOn || '',
        c.isSample ? 'SAMPLE' : ''
      ].map(csvEscape).join(','));
    });
    return lines.join('\n') + '\n';
  }

  /** Minimal RFC-4180-style parser: quoted fields, "" escapes, CRLF. */
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var s = String(text || '');
    for (var i = 0; i < s.length; i += 1) {
      var ch = s[i];
      if (inQuotes) {
        if (ch === '"') {
          if (s[i + 1] === '"') { field += '"'; i += 1; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field); field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && s[i + 1] === '\n') i += 1;
        row.push(field); field = '';
        rows.push(row); row = [];
      } else field += ch;
    }
    if (field !== '' || row.length > 0) { row.push(field); rows.push(row); }
    return rows.filter(function (r) {
      return r.some(function (cell) { return trim(cell) !== ''; });
    });
  }

  /**
   * Import test cases from CSV text. Expected header (case-insensitive):
   * id,title,module,priority — id and priority may be blank.
   * Bad rows are reported, good rows are still imported.
   */
  function importCases(csvText, existingCases) {
    var rows = parseCSV(csvText);
    var added = [];
    var errors = [];
    if (rows.length === 0) return { added: added, errors: ['No rows found in the CSV.'] };

    var header = rows[0].map(function (h) { return trim(h).toLowerCase(); });
    var idx = {
      id: header.indexOf('id'),
      title: header.indexOf('title'),
      module: header.indexOf('module'),
      priority: header.indexOf('priority')
    };
    if (idx.title === -1 || idx.module === -1) {
      return { added: [], errors: ['CSV header must include at least: title,module (id and priority optional).'] };
    }

    var pool = (existingCases || []).slice();
    rows.slice(1).forEach(function (r, n) {
      var input = {
        id: idx.id >= 0 ? trim(r[idx.id]) : '',
        title: trim(r[idx.title]),
        module: trim(r[idx.module]),
        priority: idx.priority >= 0 ? trim(r[idx.priority]) : ''
      };
      // Normalise priority casing, e.g. "high" -> "High".
      var match = PRIORITIES.filter(function (p) {
        return p.toLowerCase() === input.priority.toLowerCase();
      })[0];
      if (match) input.priority = match;
      try {
        var created = createTestCase(input, pool);
        pool.push(created);
        added.push(created);
      } catch (e) {
        errors.push('Row ' + (n + 2) + ': ' + e.message);
      }
    });
    return { added: added, errors: errors };
  }

  // ---- Defects ----

  function validateDefect(input, cases) {
    var errors = [];
    input = input || {};
    if (!trim(input.title)) errors.push('Defect title is required.');
    if (SEVERITIES.indexOf(trim(input.severity)) === -1) {
      errors.push('Severity must be one of: ' + SEVERITIES.join(', ') + '.');
    }
    if (PRIORITIES.indexOf(trim(input.priority) || 'Medium') === -1) {
      errors.push('Priority must be one of: ' + PRIORITIES.join(', ') + '.');
    }
    var linked = (cases || []).filter(function (c) { return c.id === trim(input.testCaseId); })[0];
    if (!linked) {
      errors.push('Defect must be linked to an existing test case.');
    } else if (linked.status !== 'Fail') {
      errors.push('Defect can only be raised against a failed test case (' +
        linked.id + ' is currently "' + linked.status + '").');
    }
    return { valid: errors.length === 0, errors: errors };
  }

  function createDefect(input, existingDefects, cases) {
    var check = validateDefect(input, cases);
    if (!check.valid) throw new Error(check.errors.join(' '));
    return {
      id: generateId('DEF', (existingDefects || []).map(function (d) { return d.id; })),
      testCaseId: trim(input.testCaseId),
      title: trim(input.title),
      severity: trim(input.severity),
      priority: trim(input.priority) || 'Medium',
      status: 'Open',
      isSample: Boolean(input.isSample)
    };
  }

  function canTransitionDefect(from, to) {
    return (DEFECT_TRANSITIONS[from] || []).indexOf(to) !== -1;
  }

  /** Returns a new defect object; throws on an illegal life-cycle jump. */
  function updateDefectStatus(defect, newStatus) {
    if (DEFECT_STATUSES.indexOf(newStatus) === -1) {
      throw new Error('Defect status must be one of: ' + DEFECT_STATUSES.join(', ') + '.');
    }
    if (defect.status === newStatus) return Object.assign({}, defect);
    if (!canTransitionDefect(defect.status, newStatus)) {
      throw new Error('Cannot move a defect from "' + defect.status + '" to "' +
        newStatus + '". Allowed next: ' +
        ((DEFECT_TRANSITIONS[defect.status] || []).join(', ') || 'none') + '.');
    }
    return Object.assign({}, defect, { status: newStatus });
  }

  function defectStats(defects) {
    var stats = { total: (defects || []).length, open: 0, fixed: 0, retest: 0, closed: 0 };
    (defects || []).forEach(function (d) {
      if (d.status === 'Open') stats.open += 1;
      else if (d.status === 'Fixed') stats.fixed += 1;
      else if (d.status === 'Retest') stats.retest += 1;
      else if (d.status === 'Closed') stats.closed += 1;
    });
    return stats;
  }

  /**
   * Eight clearly-labelled SAMPLE test cases (fictional e-commerce flows),
   * some already executed on `dateStr` so the dashboard and daily-target
   * bar show something on first open. Not real project data.
   */
  function sampleCases(dateStr) {
    var day = isValidISODate(dateStr) ? dateStr : todayISO();
    var base = [
      { id: 'TC-001', title: '[SAMPLE] Login with valid email and password', module: 'Login', priority: 'High' },
      { id: 'TC-002', title: '[SAMPLE] Login with wrong password shows error', module: 'Login', priority: 'High' },
      { id: 'TC-003', title: '[SAMPLE] Search returns matching products', module: 'Search', priority: 'Medium' },
      { id: 'TC-004', title: '[SAMPLE] Add item to cart updates cart count', module: 'Cart', priority: 'High' },
      { id: 'TC-005', title: '[SAMPLE] Apply valid coupon reduces total', module: 'Checkout', priority: 'Medium' },
      { id: 'TC-006', title: '[SAMPLE] Checkout with empty address is blocked', module: 'Checkout', priority: 'High' },
      { id: 'TC-007', title: '[SAMPLE] Order confirmation email is received', module: 'Orders', priority: 'Low' },
      { id: 'TC-008', title: '[SAMPLE] Profile picture upload accepts PNG under 2 MB', module: 'Profile', priority: 'Low' }
    ].map(function (c) {
      return createTestCase(Object.assign({}, c, { isSample: true }), []);
    });

    var executions = {
      'TC-001': { status: 'Pass', actualResult: 'Dashboard opened after login.', remarks: '', executedOn: day },
      'TC-002': { status: 'Pass', actualResult: '"Invalid credentials" error shown.', remarks: '', executedOn: day },
      'TC-003': { status: 'Pass', actualResult: 'Matching products listed.', remarks: '', executedOn: day },
      'TC-004': { status: 'Fail', actualResult: 'Cart count stayed at 0 after adding an item.', remarks: 'Reproduced twice on sample build.', executedOn: day },
      'TC-005': { status: 'Blocked', actualResult: '', remarks: 'Sample coupon code not available in test data.', executedOn: day }
      // TC-006, TC-007, TC-008 remain Not Run.
    };
    return base.map(function (c) {
      return executions[c.id] ? executeTestCase(c, executions[c.id]) : c;
    });
  }

  function sampleDefects(cases) {
    var failed = (cases || []).filter(function (c) { return c.id === 'TC-004'; })[0];
    if (!failed || failed.status !== 'Fail') return [];
    return [createDefect({
      testCaseId: 'TC-004',
      title: '[SAMPLE] Cart count does not update after adding an item',
      severity: 'Major',
      priority: 'High',
      isSample: true
    }, [], cases)];
  }

  return {
    PRIORITIES: PRIORITIES,
    STATUSES: STATUSES,
    EXECUTION_STATUSES: EXECUTION_STATUSES,
    SEVERITIES: SEVERITIES,
    DEFECT_STATUSES: DEFECT_STATUSES,
    DEFECT_TRANSITIONS: DEFECT_TRANSITIONS,
    todayISO: todayISO,
    isValidISODate: isValidISODate,
    generateId: generateId,
    validateTestCase: validateTestCase,
    createTestCase: createTestCase,
    validateExecution: validateExecution,
    executeTestCase: executeTestCase,
    computeStats: computeStats,
    dailyProgress: dailyProgress,
    filterCases: filterCases,
    listModules: listModules,
    csvEscape: csvEscape,
    toCSV: toCSV,
    parseCSV: parseCSV,
    importCases: importCases,
    validateDefect: validateDefect,
    createDefect: createDefect,
    canTransitionDefect: canTransitionDefect,
    updateDefectStatus: updateDefectStatus,
    defectStats: defectStats,
    sampleCases: sampleCases,
    sampleDefects: sampleDefects
  };
});
