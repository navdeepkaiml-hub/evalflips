/* EvalFlips | MIT | Shared by the static app and Node. All rates are fractions. */
(function (root, factory) {
  'use strict';
  const engine = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  else root.EvalFlips = engine;
})(globalThis, function () {
  'use strict';
  const MAX_BYTES = 10 * 1024 * 1024;
  const MAX_ROWS = 50000;
  const MAX_GROUPS = 500;
  const EPS = 1e-12;
  const outcomes = ['regressed', 'fixed', 'kept', 'failed'];

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  // Read one logical CSV record at a time, including quoted newlines and double quotes.
  function* records(text) {
    let field = '', row = [], quoted = false, closed = false;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (quoted) {
        check(c !== undefined, 'CSV has an unclosed quote.');
        if (c !== '"') field += c;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (c === ',' || c === '\r' || c === '\n' || c === undefined) {
        check(row.length < 256, 'CSV has more than 256 columns.');
        row.push(field);
        field = '';
        closed = false;
        if (c === ',') continue;
        if (c === '\r' && text[i + 1] === '\n') i++;
        if (row.length !== 1 || row[0].trim()) yield row;
        row = [];
      } else if (c === '"' && field === '' && !closed) {
        quoted = true;
      } else {
        check(!closed && c !== '"', 'Invalid CSV quoting. Escape quotes by doubling them.');
        field += c;
      }
    }
  }

  function* inputRows(text) {
    const first = text.trimStart()[0];
    if (first === '[') {
      let values;
      try { values = JSON.parse(text); } catch { throw new Error('Invalid JSON array.'); }
      check(Array.isArray(values), 'Expected a JSON array.');
      yield* values;
    } else if (first === '{') {
      let start = 0, line = 0;
      while (start < text.length) {
        const nl = text.indexOf('\n', start);
        const s = text.slice(start, nl < 0 ? text.length : nl).trim();
        start = nl < 0 ? text.length : nl + 1;
        line++;
        if (!s) continue;
        let value;
        try { value = JSON.parse(s); } catch { throw new Error('Invalid JSONL on line ' + line + '. Use one object per line or a JSON array.'); }
        yield value;
      }
    } else {
      let headers, index = 0;
      for (const row of records(text)) {
        if (!headers) {
          headers = row.map(k => k.trim().toLowerCase());
          check(headers.every(Boolean) && new Set(headers).size === headers.length, 'CSV headers must be nonempty and unique.');
          check(headers.includes('id') && headers.includes('passed'), 'CSV requires id and passed columns.');
          continue;
        }
        check(row.length === headers.length, 'CSV data row ' + (++index) + ' has the wrong column count.');
        yield Object.fromEntries(headers.map((k, i) => [k, row[i]]));
      }
    }
  }

  function parse(raw) {
    check(typeof raw === 'string', 'Expected input text.');
    check(raw.length <= MAX_BYTES && new TextEncoder().encode(raw).length <= MAX_BYTES, 'Limit is 10 MiB per file.');
    const rows = new Map();
    for (const obj of inputRows(raw.replace(/^\uFEFF/, ''))) {
      const n = rows.size + 1;
      check(n <= MAX_ROWS, 'Limit is 50,000 cases per file.');
      const msg = 'Row ' + n + ' needs ';
      check(obj && typeof obj === 'object' && !Array.isArray(obj), msg + 'an object.');
      check(typeof obj.id === 'string' || Number.isSafeInteger(obj.id), msg + 'a string or safe integer id.');
      const id = String(obj.id).trim();
      check(id && id.length <= 512 && !/[\u0000-\u001f\u007f]/.test(id), msg + 'a valid id (1–512 characters, no control characters).');
      check(!rows.has(id), 'Duplicate id at row ' + n + '. Use one result per case.');
      const value = typeof obj.passed === 'string' ? obj.passed.trim().toLowerCase() : obj.passed;
      check([true, false, 1, 0, '1', '0', 'true', 'false', 'pass', 'fail'].includes(value), msg + 'passed as true/false, 1/0 or pass/fail.');
      const passed = [true, 1, '1', 'true', 'pass'].includes(value);
      check(obj.group == null || typeof obj.group === 'string', msg + 'a text group.');
      const group = (obj.group || '').trim();
      check(group.length <= 128 && !/[\u0000-\u001f\u007f]/.test(group), msg + 'a group of at most 128 characters without control characters.');
      for (const key of ['input','output']) {
        check(obj[key] == null || typeof obj[key] === 'string', msg + 'text for ' + key + '.');
      }
      rows.set(id, {id, passed, group, input: obj.input ?? null, output: obj.output ?? null});
    }
    check(rows.size, 'No cases found. Provide id and passed for each case.');
    return rows;
  }

  // Exact two-sided McNemar test. Start at the smaller tail boundary in log
  // space and sum towards zero by ratios, avoiding large factorials.
  function mcnemar(a, b) {
    check([a,b].every(x => Number.isSafeInteger(x) && x >= 0) && a + b <= MAX_ROWS, 'Invalid discordant counts.');
    const n = a + b, k = Math.min(a,b);
    if (n - 2*k <= 1) return 1;
    let log = -n * Math.LN2;
    for (let i = 1; i <= k; i++) log += Math.log((n - k + i) / i);
    let term = 1, sum = 1;
    for (let i = k; i > 0; i--) {
      term *= i / (n - i + 1);
      sum += term;
      if (term < Number.EPSILON * sum) break;
    }
    return Math.min(1, Math.exp(log + Math.log(2 * sum)));
  }
  const empty = () => ({ kept: 0, regressed: 0, fixed: 0, failed: 0, n: 0 });
  function rates(c) {
    return {...c, before: (c.kept + c.regressed) / c.n, after: (c.kept + c.fixed) / c.n,
      delta: (c.fixed - c.regressed) / c.n, negativeFlipRate: c.regressed / c.n};
  }
  function compare(left, right, {allowUnmatched = false} = {}) {
    const groups = new Map(), rows = [], total = empty();
    const onlyLeft = [], onlyRight = [];
    for (const [id, a] of left) {
      const b = right.get(id);
      if (!b) { onlyLeft.push(id); continue; }
      check(!a.group || !b.group || a.group === b.group, 'Different groups for a paired id. Use the same group in both files.');
      check(a.input == null || b.input == null || a.input === b.input, 'Different input text for a paired id. Check the test sets.');
      const group = a.group || b.group;
      if (!groups.has(group)) groups.set(group, {...empty(), group});
      check(groups.size <= MAX_GROUPS, 'Limit is 500 groups.');
      const status = a.passed ? (b.passed ? 'kept' : 'regressed') : (b.passed ? 'fixed' : 'failed');
      for (const c of [groups.get(group), total]) { c[status]++; c.n++; }
      rows.push({id, group, status, input: a.input ?? b.input, before: a.output, after: b.output});
    }
    for (const id of right.keys()) if (!left.has(id)) onlyRight.push(id);
    check(total.n, 'The files have no matching ids.');
    check(allowUnmatched || !(onlyLeft.length + onlyRight.length),
      'Different id sets (' + onlyLeft.length + ' baseline only, ' + onlyRight.length + ' candidate only). Align files or explicitly compare the intersection.');
    const slices = [...groups.values()].map(rates).sort((a,b) => a.delta - b.delta || (a.group < b.group ? -1 : a.group > b.group ? 1 : 0));
    return {total: {...rates(total), p: mcnemar(total.fixed, total.regressed)}, groups: slices, rows, onlyLeft, onlyRight};
  }

  // Total variation = half L1. With fixed within-group rates, every unit of
  // mass earns its greatest decrease by moving from highest to lowest delta.
  function stress(report, budget = 0) {
    check(Number.isFinite(budget) && budget >= 0 && budget <= 1, 'Traffic shift must be between 0 and 1.');
    const {total, groups} = report;
    const mix = groups.map(g => ({group: g.group, weight: g.n / total.n, shifted: g.n / total.n, delta: g.delta}));
    const worst = mix[0];
    let remaining = budget, delta = total.delta, used = 0;
    let gain = total.delta, breakEven = gain <= 0 ? 0 : null, distance = 0;
    for (let i = mix.length - 1; i > 0; i--) {
      const donor = mix[i], slope = donor.delta - worst.delta;
      if (slope <= 0) break;
      if (breakEven === null && worst.delta <= 0 && gain <= slope * donor.weight + EPS) {
        breakEven = Math.min(1, distance + Math.min(donor.weight, gain / slope));
      }
      distance += donor.weight;
      gain -= slope * donor.weight;
      const moved = Math.min(remaining, donor.weight);
      remaining -= moved;
      used += moved;
      delta -= moved * slope;
      donor.shifted -= moved;
      worst.shifted += moved;
    }
    return {budget, used, delta: Math.abs(delta) < EPS ? 0 : delta, breakEven, mix};
  }

  function summary(r, budget) {
    const {delta, used, breakEven} = stress(r, budget);
    return {paired: r.total, baselineOnly: r.onlyLeft.length, candidateOnly: r.onlyRight.length,
      groups: r.groups.length, traffic: {budget, used, worstDelta: delta, breakEven}};
  }
  // Keep a nonzero change visible even when it is below one display unit.
  function percentNumber(n, compact, digits = 2) {
    const value = n * 100;
    if (value !== 0 && Math.abs(value) < .01) return String(Number(value.toPrecision(digits)));
    if (Math.abs(value) > 99.99 && Math.abs(value) < 100) digits = Math.max(digits, 4);
    const rounded = value.toFixed(digits);
    return compact || digits > 2 ? String(Number(rounded)) : rounded;
  }
  const pct = (n, compact = false) => percentNumber(n, compact) + '%';
  const pp = (n, compact = false) => (n > 0 ? '+' : '') + percentNumber(n, compact) + ' pp';

  // Distinguish close pass rates and a traffic budget near its break-even point.
  function ratePair(a, b, compact = false) {
    if (b === null) return [pct(a, compact), null];
    let left = pct(a, compact), right = pct(b, compact);
    for (let digits = 4; a !== b && left === right && digits <= 12; digits += 2) {
      left = percentNumber(a, true, digits) + '%';
      right = percentNumber(b, true, digits) + '%';
    }
    return [left, right];
  }
  const pvalue = p => p < .0001 ? '<0.0001' : p.toFixed(4);
  function markdown(report, budget, sample = false) {
    const {paired:t, baselineOnly:a, candidateOnly:b, groups, traffic:s} = summary(report, budget);
    const [before, after] = ratePair(t.before, t.after);
    const [shift, threshold] = ratePair(budget, s.breakEven);
    return [
      '## EvalFlips' + (sample ? ' · synthetic demo' : '') + ' · ' + t.n + ' paired cases',
      '', 'Pass rate **' + before + ' to ' + after + '** (' + pp(t.delta) + ').',
      '', '| Regressed | Fixed | Stayed passing | Stayed failing |', '| ---: | ---: | ---: | ---: |',
      '| ' + [t.regressed,t.fixed,t.kept,t.failed].join(' | ') + ' |', '',
      'Negative flip rate ' + pct(t.negativeFlipRate) + '. Two-sided exact McNemar p ' + pvalue(t.p) + '.',
      'Excluded ' + a + ' baseline-only and ' + b + ' candidate-only cases.',
      '', groups < 2 ? 'Traffic stress needs at least two groups.' :
        'Worst change with up to ' + shift + ' traffic reassigned across ' + groups + ' groups is **' + pp(s.worstDelta) + '**. ' +
        (s.breakEven === null ? 'Every observed group improved.' : s.breakEven === 0 ? 'No initial gain.' : 'Minimum shift to erase the gain is about ' + threshold + '.') +
        ' Assumes fixed pass rates within groups. This scenario is not a forecast.',
      '', '[EvalFlips](https://github.com/navdeepkaiml-hub/evalflips) · Aggregate counts and rates only.'
    ].join('\n');
  }
  return {parse, compare, mcnemar, stress, summary, markdown, outcomes, MAX_BYTES, pct, pp, ratePair, pvalue};
});
