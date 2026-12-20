'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const grade = require('../examples/rag/grade.js');
const run = (...args) => spawnSync(process.execPath, args, {cwd:path.resolve(__dirname,'..'), encoding:'utf8'});

test('RAG example improves Hit@3 but fails the zero-regression policy', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'evalflips-rag-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const files = ['baseline','candidate'].map(side => {
    const result = run('examples/rag/grade.js', 'examples/rag/rankings.json', side);
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /returns-policy|tracking-faq|relevant/);
    const file = path.join(dir, side + '.jsonl');
    fs.writeFileSync(file, result.stdout);
    return file;
  });
  const report = run('cli.js', ...files, '--format', 'json', '--details');
  assert.equal(report.status, 0, report.stderr);
  const {paired, cases} = JSON.parse(report.stdout);
  assert.deepEqual([paired.before, paired.after], [3/6, 4/6]);
  assert.deepEqual(cases.filter(c => c.status === 'regressed').map(c => c.id), ['q-returns']);
  assert.deepEqual(cases.filter(c => c.status === 'fixed').map(c => c.id), ['q-tracking','q-cancel']);
  assert.equal(cases.find(c => c.id === 'q-delay').status, 'failed');
  assert.equal(run('cli.js', ...files, '--max-regressions', '0').status, 1);
});

test('RAG example distinguishes missing judgments and rankings from empty results', () => {
  const row = {id:'q', relevant:['doc'], baseline:['doc'], candidate:[]};
  assert.throws(() => grade([{...row, relevant:[]}], 'candidate'), /relevant/);
  assert.throws(() => grade([{...row, candidate:null}], 'baseline'), /candidate/);
  assert.throws(() => grade([{...row, baseline:[1]}], 'baseline'), /baseline/);
  assert.throws(() => grade([row,row], 'baseline'), /Duplicate/);
  assert.throws(() => grade([row], 'other'), /baseline or candidate/);
});
