'use strict';
const fs = require('node:fs');
const {parse} = require('../../docs/engine.js');

function grade(rows, side) {
  if (!['baseline', 'candidate'].includes(side)) throw new Error('Choose baseline or candidate.');
  if (!Array.isArray(rows)) throw new Error('Expected a JSON array of queries.');
  const grades = rows.map((row, index) => {
    for (const key of ['relevant', 'baseline', 'candidate']) {
      const ids = row?.[key];
      if (!Array.isArray(ids) || (key === 'relevant' && !ids.length) ||
          ids.some(id => typeof id !== 'string' || !id.trim() || id !== id.trim())) {
        throw new Error('Check the ' + key + ' document IDs in row ' + (index + 1) + '.');
      }
    }
    const passed = row[side].slice(0, 3).some(id => row.relevant.includes(id));
    return JSON.stringify({id: row.id, group: row.group, passed});
  });
  const jsonl = grades.join('\n') + '\n';
  parse(jsonl); // Validate the whole run, including duplicate query IDs, before writing.
  return jsonl;
}

if (require.main === module) {
  try {
    const [file, side] = process.argv.slice(2);
    if (process.argv.length !== 4) throw new Error('Usage: node grade.js rankings.json baseline|candidate');
    const raw = new TextDecoder('utf-8', {fatal:true}).decode(fs.readFileSync(file));
    process.stdout.write(grade(JSON.parse(raw), side));
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid rankings JSON.' : error.message);
    process.exitCode = 2;
  }
}
module.exports = grade;
