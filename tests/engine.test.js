'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../docs/engine.js');
const demo = require('../docs/demo.js');
const pair = (a,b,opts) => E.compare(E.parse(a),E.parse(b),opts);
const approx = (a,b,tol=1e-10) => assert.ok(Math.abs(a-b)<tol, a+' != '+b);
const raw = (id,passed=true,fields={}) => JSON.stringify({id,passed,...fields});

test('one flip in 50,000 remains visible in reports and compact browser labels', () => {
  const flip = 1/50000;
  for (const compact of [true,false]) {
    assert.equal(E.pp(-flip,compact),'-0.002 pp');
    assert.equal(E.pp(flip,compact),'+0.002 pp');
    assert.equal(E.pct(flip,compact),'0.002%');
    assert.equal(E.pct(1-flip,compact),'99.998%');
  }
  assert.deepEqual(E.ratePair(.5,.5-flip,true),['50%','49.998%']);
  assert.deepEqual(E.ratePair(.5,null),['50.00%',null]);
  assert.equal(E.pp(0),'0.00 pp');
  assert.equal(E.pp(0,true),'0 pp');
  assert.equal(E.pct(1),'100.00%');
  assert.equal(E.pp(-.005,true),'-0.5 pp');
});

test('the committed examples reproduce the browser demo', () => {
  const files = ['baseline.csv','candidate.jsonl'].map(f=>fs.readFileSync(path.join(__dirname,'../examples',f),'utf8'));
  assert.deepEqual(files,demo());
  const r = pair(...files);
  assert.deepEqual(E.outcomes.map(k=>r.total[k]),[7,10,75,8]);
  assert.equal(r.total.before,.82);
  assert.equal(r.total.after,.85);
  assert.equal(r.total.negativeFlipRate,.07);
  const s = E.stress(r,.1);
  approx(s.breakEven,3/35);
  approx(s.delta,-.005);
  approx(E.stress(r,s.breakEven).delta,0);
  approx(s.mix.find(x=>x.group==='Refunds').shifted,.3);
});
test('handles quoted CRLF, escaped quotes, BOM, extra columns and ID reordering',()=>{
  const a = '\ufeffid,passed,group,output,other\r\n"one,1", PASS,अ, "bad",x'.replace(' "bad"', '"a""b\r\nc"') + '\r\n2,0,d,,x\r\n';
  const r = pair(a, '[{"id":2,"passed":true},{"id":"one,1","passed":0}]');
  assert.equal(r.rows[0].before,'a"b\r\nc');
  assert.equal(r.rows[0].group,'अ');
  assert.equal(r.rows[0].status,'regressed');
  assert.equal(r.rows[1].status,'fixed');
});
test('preserves string ids, normalizes safe integers and handles object-key names',()=>{
  const data = ['001','1','__proto__','constructor','toString'].map(id=>raw(id,false,{group:id})).join('\n');
  assert.equal(pair(data,data).groups.length,5);
  assert.throws(()=>E.parse(raw(1)+'\n'+raw(' 1 ')),/Duplicate/);
});
test('invalid input fails explicitly',()=>{
  for (const x of ['','[]','id,passed\na,no','id,passed\na','id,passed\n"a,pass','id,passed\na",1','id,passed\n"a"b,1',
    'id,passed,PASSED\na,1,1','uuid,passed\nb,1','{}','[}','{bad}',raw('  '),raw(null),raw(2**54),raw('b',null),
    raw('x',{}),raw('y',[true]),raw('abc',true,{input:[]}),raw('aa',true,{group:2}),raw('aa',true,{group:'X\nY'})]) {
    assert.throws(()=>E.parse(x));
  }
});
test('limits both UTF-8 bytes and cases',()=>{
  assert.throws(()=>E.parse('é'.repeat(E.MAX_BYTES/2 + 1)),/10 MiB/);
  assert.throws(()=>E.parse('id,passed\n'+Array.from({length:50001},(_,i)=>i+',0').join('\n')),/50,000/);
  const many = 'id,passed,group\n'+Array.from({length:501},(_,i)=>[i,1,i].join(',')).join('\n');
  assert.throws(()=>pair(many,many),/500 groups/);
});
test('does not silently mix different sample sets or prompts',()=>{
  const a = raw('a')+'\n'+raw('b'), b = raw('b')+'\n'+raw('c');
  assert.throws(()=>pair(a,b),/Different id sets/);
  const r = pair(a,b,{allowUnmatched:true});
  assert.deepEqual(r.onlyLeft,['a']);
  assert.deepEqual(r.onlyRight,['c']);
  assert.equal(r.total.n,1);
  assert.throws(()=>pair(raw(1),raw(2),{allowUnmatched:true}),/no matching/);
  for (const key of ['input','group']) assert.throws(()=>pair(raw('s',true,{[key]:'s'}),raw('s',true,{[key]:'t'})),/Different/);
});
test('exact binomial tails agree with integer enumeration and handle large n',()=>{
  for (let n=0;n<=50;n++) {
    let choose=1, sum=0;
    for (let k=0;k<=n/2;k++) {
      sum+=choose;
      approx(E.mcnemar(k,n-k),Math.min(1,2*sum/2**n));
      approx(E.mcnemar(n-k,k),E.mcnemar(k,n-k));
      choose*= (n-k)/(k+1);
    }
  }
  assert.equal(E.mcnemar(25000,25000),1);
  approx(E.mcnemar(24999,25001),.9964317690,1e-7);
  assert.ok(E.mcnemar(0,50000)<1e-20);
});
test('minimum shift when donors run out, ties, all positive and no variation',()=>{
  const make = (ds,weights) => ({total:{n:100,delta:ds.reduce((s,d,i)=>s+d*weights[i]/100,0)},groups:ds.map((d,i)=>({delta:d,n:weights[i],group:i}))});
  const r = make([-.1,.2,.5],[20,70,10]);
  approx(E.stress(r).breakEven,.1+.11/.3);
  assert.equal(E.stress(make([0,.25],[20,80])).breakEven,.8);
  assert.equal(E.stress(make([.1,.25],[20,80])).breakEven,null);
  assert.equal(E.stress(make([-.1,0],[20,80])).breakEven,0);
  assert.equal(E.stress(make([.3],[100]),1).used,0);
  assert.equal(E.stress(make([-.2,-.2,.3],[20,20,60]),1).used,.6);
  for (const x of [NaN,-.1,1.01]) assert.throws(()=>E.stress(r,x));
});
test('greedy optimum matches exhaustive enumeration of all feasible three-group mixes',()=>{
  const n=8;
  const mixes=[];
  for(let i=0;i<=n;i++) for(let j=0;j<=n-i;j++) mixes.push([i,j,n-i-j]);
  for (const w of mixes.filter(w=>w.every(Boolean))) {
    for (const d of [[-1,0,1],[-.5,.25,.75],[0,.5,.5],[-.75,-.25,-.1],[.1,.2,.3]]) {
      const value = m => m.reduce((s,x,i)=>s+x*d[i]/n,0);
      const r={total:{n,delta:value(w)},groups:w.map((x,i)=>({group:i,n:x,delta:d[i]}))};
      for(let k=0;k<=n;k++){
        const feasible = mixes.filter(m=>m.reduce((s,x,i)=>s+Math.abs(x-w[i]),0)<=2*k);
        const s = E.stress(r,k/n);
        approx(s.delta,Math.min(...feasible.map(value)));
        approx(s.mix.reduce((a,b)=>a+b.shifted,0),1);
        approx(s.mix.reduce((a,b)=>a+b.shifted*b.delta,0),s.delta);
        assert.ok(s.used <= k/n + 1e-12);
        if (s.breakEven !== null && s.breakEven>0) {
          approx(E.stress(r,s.breakEven).delta,0);
          assert.ok(E.stress(r,s.breakEven-1e-5).delta>0);
        }
      }
    }
  }
});
test('the aggregate formats omit private values',()=>{
  const a=raw('not-for-export',true,{input:'hidden-input',output:'hidden-output',group:'hidden-group'});
  const r=pair(a,a);
  assert.doesNotMatch(JSON.stringify(E.summary(r,.5))+E.markdown(r,.5),/not-for-export|hidden-/);
});
test('digits experiment reproduces all paired changes',()=>{
  require('../docs/digits.js');
  const r = pair(...[2,3].map(c=>JSON.stringify(globalThis.digitData.map(d=>({id:d[0],group:'Digit '+d[1],passed:d[1]===d[c]})))));
  assert.deepEqual(E.outcomes.map(k=>r.total[k]),[2,3,531,4]);
  assert.deepEqual(r.rows.filter(x=>x.status==='regressed').map(x=>x.id),['1573','1660']);
  assert.equal(r.total.p,1);
  approx(E.stress(r,.1).breakEven,(1/540)/(2/52+1/54));
});
