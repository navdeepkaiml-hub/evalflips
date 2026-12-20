'use strict';
const fs = require('node:fs');
const path = require('node:path');
const [baseline, candidate] = require('../docs/demo.js')();
for (const [file,data] of [['baseline.csv',baseline], ['candidate.jsonl',candidate]]) {
  fs.writeFileSync(path.join(__dirname,'../examples',file), data);
}
