'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const run = (...args)=>spawnSync(process.execPath,['cli.js',...args],{cwd:path.join(__dirname,'..'),encoding:'utf8'});
const compare = (...args)=>run('examples/baseline.csv','examples/candidate.jsonl',...args);
test('supports text, markdown, machine-readable summaries and opt-in IDs',()=>{
  assert.equal(run('--help').status,0);
  assert.match(compare().stdout,/7 regressed/);
  assert.match(compare('--format','md').stdout,/\| 7 \| 10 \| 75 \| 8 \|/);
  const j=compare('--format','json');
  assert.equal(JSON.parse(j.stdout).paired.regressed,7);
  assert.doesNotMatch(j.stdout,/REF-001|Refunds/);
  const d=compare('--format','json','--details');
  assert.equal(JSON.parse(d.stdout).cases.length,100);
  assert.match(d.stdout,/REF-001/);
  assert.doesNotMatch(d.stdout,/returned the item/);
});
test('returns 1 only when an explicit policy fails',()=>{
  assert.equal(compare('--max-regressions','7').status,0);
  assert.equal(compare('--max-regressions','6').status,1);
  assert.equal(compare('--require-gain','--shift','8.5').status,0);
  const r=compare('--require-gain','--shift','8.6','--format','json');
  assert.equal(r.status,1);
  assert.equal(JSON.parse(r.stdout).gateFailures.length,1);
});
test('near break-even, reports show the sign that decided the gain gate',()=>{
  const pass=compare('--require-gain','--shift','8.57');
  assert.equal(pass.status,0);
  assert.match(pass.stdout,/Worst change \+0\.0005 pp at up to 8\.57%/);
  assert.match(pass.stdout,/About 8\.5714%/);
  const fail=compare('--require-gain','--shift','8.572','--format','md');
  assert.equal(fail.status,1);
  assert.match(fail.stdout,/8\.572%.*-0\.0002 pp/);
  assert.match(fail.stdout,/about 8\.5714%/);
});
test('rejects invalid CLI usage and file errors',()=>{
  for (const args of [['--shift','120'],['--shift',''],['--format','csv'],['--max-regressions','2.5'],['--details'],['--bad']]) {
    assert.equal(compare(...args).status,2);
  }
  assert.equal(run('missing.csv','missing2.csv').status,2);
  assert.equal(run().status,2);
});
