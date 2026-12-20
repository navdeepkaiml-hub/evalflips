#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const { parseArgs } = require('node:util');
const {parse, compare, stress, summary, markdown, MAX_BYTES, pp, pct, ratePair, pvalue} = require('./docs/engine.js');

const help = `EvalFlips · compare paired evaluations
Usage: node cli.js BASELINE CANDIDATE [options]
Accepts CSV, JSON arrays or JSONL. Each row needs id and passed.
  --shift PERCENT       Worst-case traffic reassignment, 0–100 (default 10)
  --max-regressions N   Exit 1 when more than N cases regress
  --require-gain        Exit 1 unless the worst-case change is positive
  --allow-unmatched     Compare the intersection and report exclusions
  --format text|md|json Aggregate output (default text)
  --details             Add groups and case IDs to JSON, never inputs/outputs
  -h, --help            Show this help
Exit: 0 success, 1 policy failure, 2 invalid input or usage.`;

function read(file, side) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) throw new Error('Expected a regular file.');
    if (stat.size > MAX_BYTES) throw new Error('Limit is 10 MiB per file.');
    return parse(new TextDecoder('utf-8', {fatal:true}).decode(fs.readFileSync(file)));
  } catch (err) {
    throw new Error(side + ' — ' + (err.code ? 'Cannot read file as UTF-8 (' + err.code + ').' : err.message));
  }
}
function main(args) {
  const {values:v, positionals:files} = parseArgs({args, allowPositionals:true, options:{
    help:{type:'boolean',short:'h'}, shift:{type:'string',default:'10'}, format:{type:'string',default:'text'},
    'max-regressions':{type:'string'}, 'require-gain':{type:'boolean'}, 'allow-unmatched':{type:'boolean'}, details:{type:'boolean'}
  }});
  if (v.help) { console.log(help); return 0; }
  if (files.length !== 2) throw new Error('Specify two input files. Run with --help for usage.');
  if (!['text','md','json'].includes(v.format)) throw new Error('Choose text, md or json.');
  if (v.details && v.format !== 'json') throw new Error('--details needs --format json.');
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(v.shift) || Number(v.shift) > 100) throw new Error('--shift must be 0 to 100.');
  const limit = v['max-regressions'];
  if (limit !== undefined && (!/^\d+$/.test(limit) || !Number.isSafeInteger(+limit))) throw new Error('Invalid --max-regressions count.');
  const budget = Number(v.shift) / 100;
  const r = compare(read(files[0],'Baseline'),read(files[1],'Candidate'),{allowUnmatched:v['allow-unmatched']});
  const t = r.total, s = stress(r,budget), reasons = [];
  if (v['require-gain'] && budget > 0 && r.groups.length < 2) throw new Error('Traffic stress needs multiple groups. Use --shift 0 to gate the observed change.');
  if (limit !== undefined && t.regressed > +limit) reasons.push('Regression count exceeds ' + limit + '.');
  if (v['require-gain'] && s.delta <= 0) reasons.push('Worst-case change is not positive.');
  if (v.format === 'json') {
    const result = {...summary(r,budget),gateFailures:reasons};
    if (v.details) Object.assign(result, {groupsByRate:r.groups, mix:s.mix, baselineOnlyIds:r.onlyLeft,
      candidateOnlyIds:r.onlyRight, cases:r.rows.map(({id,status,group})=>({id,status,group}))});
    console.log(JSON.stringify(result,null,2));
  } else if (v.format === 'md') {
    console.log(markdown(r,budget));
    if (reasons.length) console.log('\n**Gate failed** — ' + reasons.join(' '));
  } else {
    const [before, after] = ratePair(t.before, t.after);
    const [shift, threshold] = ratePair(budget, s.breakEven);
    console.log([
      'EvalFlips   ' + t.n + ' matched cases   ' + r.groups.length + ' groups',
      'Pass rate   ' + before + ' to ' + after + ' (' + pp(t.delta) + ')',
      'Outcomes    ' + t.regressed + ' regressed, ' + t.fixed + ' fixed, ' + t.kept + ' kept passing, ' + t.failed + ' kept failing',
      'Paired      Negative flip rate ' + pct(t.negativeFlipRate) + '   Exact McNemar p ' + pvalue(t.p),
      'Excluded    ' + r.onlyLeft.length + ' baseline only, ' + r.onlyRight.length + ' candidate only',
      r.groups.length < 2 ? 'Traffic     Add a group column with at least two groups to stress the mix.' :
        'Traffic     Worst change ' + pp(s.delta) + ' at up to ' + shift + ' reassigned (fixed group rates)',
      r.groups.length < 2 ? '' : s.breakEven === null ? '            All groups improved.' :
        s.breakEven === 0 ? '            No initial gain.' : '            About ' + threshold + ' reassigned can erase the gain.',
      ...reasons.map(msg => 'Gate failed ' + msg)
    ].filter(Boolean).join('\n'));
  }
  return reasons.length ? 1 : 0;
}
try { process.exitCode = main(process.argv.slice(2)); }
catch (err) { console.error('EvalFlips: ' + err.message.replace(/[\r\n\x1b]/g,' ')); process.exitCode = 2; }
