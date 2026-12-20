'use strict';
(() => {
  const E = window.EvalFlips;
  const $ = id => document.getElementById(id);
  const labels = {regressed:'Regressed', fixed:'Fixed', kept:'Kept passing', failed:'Still failing'};
  const colors = {regressed:'#f36d70', fixed:'#20b993', kept:'#7c73ed', failed:'#a6aec3'};
  const pageSize = 12;
  const digitPixels = new Map();
  let report, source, selected, page, visible;
  const format = n => E.pct(n, true);
  const points = n => E.pp(n, true);
  const groupName = g => g || '(ungrouped)';
  const budget = () => +$('budget').value / 100;
  function node(tag, value, css) {
    const el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    if (css) el.className = css;
    return el;
  }
  function svg(parent,tag,attrs) {
    const el = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,val] of Object.entries(attrs)) el.setAttribute(key,val);
    parent.append(el);
    return el;
  }
  function tone(n) { return n < 0 ? 'minus' : n > 0 ? 'plus' : ''; }
  function moveToCases(status) {
    selected = status;
    $('group').value = '*';
    $('query').value = '';
    filterRows();
    $('cases').scrollIntoView({block:'start'});
    $('tabs').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  }

  // Flow width encodes count. Maintain the same vertical scale on both ends.
  function drawFlow(t) {
    const chart = $('flow');
    chart.replaceChildren();
    const defs = svg(chart,'defs',{});
    const height = 118, u = height/t.n, gap = 32;
    const top = 3;
    const yA = top + (t.kept+t.regressed)*u, yB = top + (t.kept+t.fixed)*u;
    const arcs = [
      ['kept',top,top], ['failed',yA+gap+t.fixed*u,yB+gap+t.regressed*u],
      ['regressed',top+t.kept*u,yB+gap], ['fixed',yA+gap,top+t.kept*u]
    ];
    for (const [status,a,b] of arcs) {
      if (t[status]===0) continue;
      const h = t[status]*u, color = colors[status], same = status==='kept'||status==='failed';
      const grad = svg(defs,'linearGradient',{id:'g-'+status,x1:'0%',y1:'0%',x2:'100%',y2:'0%'});
      for (const [offset,opacity] of [[0,.73],[.5,.34],[1,.73]]) {
        svg(grad,'stop',{offset,'stop-color':color,'stop-opacity':same?opacity:Math.min(1,opacity+.42)});
      }
      const curve = 'M5 '+a+' C285 '+a+' 315 '+b+' 595 '+b+' v'+h+
        ' C315 '+(b+h)+' 285 '+(a+h)+' 5 '+(a+h)+' Z';
      const path = svg(chart,'path',{d:curve,fill:'url(#g-'+status+')'});
      svg(path,'title',{}).textContent = labels[status] + ' · ' + t[status];
      for (const [x,y] of [[0,a],[594,b]]) svg(chart,'rect',{x,y,width:6,height:h,rx:Math.min(h/2,2),fill:color});
    }
    chart.setAttribute('aria-label',E.outcomes.map(k=>labels[k]+' '+t[k]).join(', '));
  }

  function updateStress() {
    const s = E.stress(report,budget());
    $('percent').textContent = format(budget());
    $('budget').setAttribute('aria-valuetext',format(budget())+' of total traffic');
    $('worst').className = tone(s.delta);
    $('worst').textContent = points(s.delta);
    $('insight').replaceChildren();
    if (s.breakEven === null) $('insight').textContent = 'Every observed group improved. Reweighting these groups alone cannot erase the gain.';
    else if (s.breakEven === 0) $('insight').textContent = 'There is no overall gain to erase. Move the slider to test how much the gap could widen.';
    else $('insight').append('Shifting about ',node('b',E.ratePair(s.budget,s.breakEven,true)[1]+' of traffic'),' between groups could erase the gain.');
    $('mix').replaceChildren();
    for (const g of s.mix) {
      const row = node('tr');
      row.append(node('td',groupName(g.group)),node('td',format(g.weight)),node('td',format(g.shifted)),node('td',points(g.delta),tone(g.delta)));
      $('mix').append(row);
    }
    $('assumption').textContent = 'Moves up to ' + format(budget()) + ' of requests. Group pass rates stay fixed.';
  }

  function render() {
    const t=report.total;
    const isDemo = source === 'demo', isDigits = source === 'digits';
    $('source').textContent = isDemo ? 'Synthetic demo' : isDigits ? 'Real example' : 'Local files';
    $('context').textContent = isDemo ? 'Support ticket routing' : isDigits ? 'Digits · 5-NN vs SVC' : 'Processed in this browser';
    $('switch').textContent = isDigits ? 'Try support demo' : 'Try real data';
    $('credit').hidden = !isDigits;
    $('headline').textContent = (t.delta > 0 ? 'The pass rate rose' : t.delta < 0 ? 'The pass rate fell' : 'The pass rate stayed flat') +
      '. ' + t.regressed + (t.regressed===1 ? ' case regressed' : ' cases regressed') + ' and ' + t.fixed + (t.fixed===1 ? ' was fixed.' : ' were fixed.');
    $('excluded').hidden = !(report.onlyLeft.length + report.onlyRight.length);
    $('excluded').textContent = 'Only matched cases count. Excluded ' + report.onlyLeft.length+' baseline-only and '+report.onlyRight.length+' candidate-only cases.';
    const [before,after] = E.ratePair(t.before,t.after,true);
    $('before').textContent = before;
    $('after').textContent = after;
    $('delta').textContent = points(t.delta);
    $('delta').className = tone(t.delta);
    $('matched').textContent = t.n.toLocaleString('en-US') + (t.n===1?' paired case':' paired cases');
    $('nfr').textContent = format(t.negativeFlipRate);
    $('pval').textContent = E.pvalue(t.p);
    drawFlow(t);
    $('legend').replaceChildren();
    $('tabs').replaceChildren();
    selected = t.regressed ? 'regressed' : t.fixed ? 'fixed' : 'all';
    for (const status of ['all',...E.outcomes]) {
      const btn = node('button', labels[status] || 'All cases');
      btn.dataset.status = status;
      btn.onclick = () => { selected = status; filterRows(); };
      $('tabs').append(btn);
      if (status === 'all') continue;
      const key = node('button', undefined, status);
      key.append(node('b',t[status]),node('span',labels[status]));
      key.dataset.status = status;
      key.onclick = () => moveToCases(status);
      $('legend').append(key);
    }
    $('group').replaceChildren(new Option('All groups','*'));
    report.groups.forEach((g,i) => $('group').append(new Option(groupName(g.group),String(i))));
    $('query').value='';
    $('stressContent').hidden=report.groups.length<2;
    $('nogroups').hidden=report.groups.length>=2;
    $('budget').value=report.groups.length<2 ? '0' : '10';
    updateStress();
    filterRows();
  }

  function filterRows() {
    const name = $('group').value;
    const q = $('query').value.toLowerCase().trim();
    visible = report.rows.filter(r => (selected==='all' || r.status===selected) &&
      (name==='*' || r.group===report.groups[+name].group) &&
      (!q || [r.id,r.input,r.before,r.after,r.group].some(x=>x?.toLowerCase().includes(q))));
    for(const button of document.querySelectorAll('[data-status]')) button.setAttribute('aria-pressed',String(selected===button.dataset.status));
    page=0;
    showPage();
  }

  function showPage() {
    const count = visible.length, max=Math.max(1,Math.ceil(count/pageSize));
    const start=page*pageSize;
    $('showing').textContent=count+' of '+report.total.n+' cases';
    $('rows').replaceChildren();
    for (const r of visible.slice(start,start+pageSize)) {
      const row = node('details',undefined,'case '+r.status);
      const head = node('summary');
      head.append(node('code',r.id),node('span',groupName(r.group)),node('span',r.input || r.after || 'View outcome'),node('span',labels[r.status],'tag'));
      const detail = node('div',undefined,'detail');
      const beforePass = ['kept','regressed'].includes(r.status), afterPass = ['kept','fixed'].includes(r.status);
      for (const [label,value] of [['Input · '+r.id+' · '+groupName(r.group),r.input],['Baseline · '+(beforePass?'Pass':'Fail'),r.before],['Candidate · '+(afterPass?'Pass':'Fail'),r.after]]) {
        const cell=node('div');
        cell.append(node('b',label),value ?? 'No text supplied');
        if(source==='digits' && label.startsWith('Input')) {
          const image = svg(cell,'svg',{viewBox:'0 0 8 8',class:'digit',role:'img','aria-label':'Handwritten '+r.group});
          Array.from(digitPixels.get(r.id)).forEach((v,i) => svg(image,'rect',{x:i%8,y:Math.floor(i/8),width:1,height:1,fill:'white',opacity:parseInt(v,17)/16}));
        }
        detail.append(cell);
      }
      row.append(head,detail);
      $('rows').append(row);
    }
    if (!count) $('rows').append(node('p','No cases match these filters. Try All cases or clear the search.'));
    $('page').textContent = 'Page '+(page+1)+' of '+max;
    $('prev').disabled = page<=0;
    $('next').disabled = page+1>=max;
    $('page').parentElement.hidden = max===1;
  }
  function apply(a,b,kind,allowUnmatched=false) {
    const parsed = [a,b].map((s,i)=>{
      try { return E.parse(s); } catch(err){ throw new Error((i?'Candidate':'Baseline')+' — '+err.message); }
    });
    report = E.compare(...parsed,{allowUnmatched});
    source = kind;
    render();
  }
  function loadSample(useDigits=false) {
    if(useDigits) {
      const files = [2,3].map(col => JSON.stringify(window.digitData.map(row => {
        const id = 'D-'+row[0];
        digitPixels.set(id,row[4]);
        return {id, group:'Digit '+row[1], input:'Expected digit '+row[1], output:String(row[col]), passed:row[1]===row[col]};
      })));
      apply(...files,'digits');
    } else apply(...window.demoRuns(),'demo');
    window.scrollTo(0,0);
  }
  function clearInputs() {
    for (const field of ['a','b','left','right']) $(field).value = '';
    $('partial').checked=false;
    $('error').textContent='';
  }
  for (const [file,box] of [['left','a'],['right','b']]) {
    $(file).onchange = () => {
      if ($(file).files.length) $(box).value = '';
      $(box).placeholder = $(file).files.length ? 'Using selected file. Paste here to replace.' : 'Paste rows';
    };
    $(box).oninput=()=>{ $(file).value=''; $(box).placeholder='Paste rows'; };
  }
  async function read(file,box) {
    const f = $(file).files[0];
    if(!f) return $(box).value;
    if (f.size > E.MAX_BYTES) throw new Error('Files must be 10 MiB or smaller.');
    try { return new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()); }
    catch { throw new Error('Could not read file. Choose a UTF-8 text file.'); }
  }
  $('compare').onclick = async () => {
    $('compare').disabled=true;
    $('error').textContent='';
    try {
      const inputs=await Promise.all([read('left','a'),read('right','b')]);
      if(!$('upload').open) return;
      apply(...inputs,'local',$('partial').checked);
      $('upload').close();
      clearInputs();
      window.scrollTo(0,0);
    } catch(err) { $('error').textContent=err.message; }
    finally { $('compare').disabled=false; }
  };
  $('clear').onclick=clearInputs;
  $('fill').onclick=()=>{
    clearInputs();
    const [a,b]=window.demoRuns();
    $('a').value=a; $('b').value=b;
  };
  $('open').onclick=()=>$('upload').showModal();
  $('export').onclick=()=>{
    $('report').value=E.markdown(report,budget(),source==='demo')+(source==='digits'?'\n\nDigits · 5-NN vs SVC · [UCI data](https://doi.org/10.24432/C50P49)':'');
    $('saved').textContent='';
    $('save').showModal();
  };
  $('copy').onclick=async()=>{
    try {await navigator.clipboard.writeText($('report').value);$('saved').textContent='Markdown copied.';}
    catch { $('report').select(); $('saved').textContent='Clipboard unavailable. Copy the selected text manually.'; }
  };
  function download(blob,ext) {
    const a=node('a');
    a.href=URL.createObjectURL(blob);
    a.download='evalflips.'+ext;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  $('json').onclick=()=>download(new Blob([JSON.stringify({source,...E.summary(report,budget())},null,2)+'\n'],{type:'application/json'}),'json');

  // The exported chart deliberately includes no user-supplied strings.
  $('png').onclick=()=>{
    const c = node('canvas');
    c.width=1200; c.height=630;
    const ctx=c.getContext('2d'), t=report.total, s=E.stress(report,budget());
    const write=(str,x,y,size,color='#161934',weight=600,maxWidth=1135-x)=>{
      ctx.fillStyle=color;ctx.font=weight+' '+size+'px Arial, sans-serif';ctx.fillText(str,x,y,maxWidth);
    };
    ctx.fillStyle='#f3f4ff';ctx.fillRect(0,0,1200,630);
    write('EvalFlips',65,83,42,'#493ae5',700);
    write(source==='demo'?'SYNTHETIC DEMO':source==='digits'?'DIGITS · 5-NN VS SVC':'PAIRED EVALUATION',65,141,22,'#535876');
    write(E.ratePair(t.before,t.after,true).join(' to '),65,242,84,undefined,600,715);
    write(points(t.delta),810,239,50,'#493ae5');
    let x=66;
    for(const k of E.outcomes) {
      ctx.fillStyle=colors[k];ctx.fillRect(x,301,245,10);
      write(String(t[k]),x,389,60);
      write(labels[k],x,435,28,'#535876');
      x+=270;
    }
    if(report.groups.length>1) write('Worst change with up to '+format(budget())+' traffic shifted: '+points(s.delta),65,521,32);
    else write(t.n+' paired cases · Negative flip rate '+format(t.negativeFlipRate),65,521,32);
    write('github.com/navdeepkaiml-hub/evalflips',65,583,24,'#493ae5');
    write('Matched cases only · '+t.n,808,583,22,'#535876');
    c.toBlob(blob=>{if(blob) download(blob,'png');else $('saved').textContent='Image export failed.';});
  };
  $('group').onchange=filterRows;
  $('query').oninput=filterRows;
  $('budget').oninput=updateStress;
  $('prev').onclick=()=>{page--;showPage();$('cases').scrollIntoView();};
  $('next').onclick=()=>{page++;showPage();$('cases').scrollIntoView();};
  $('reset').onclick=$('loadGrouped').onclick=()=>loadSample();
  $('switch').onclick=()=>loadSample(source!=='digits');
  for (const id of ['how','math','stats']) $(id).onclick=()=>$('guide').showModal();
  for (const el of document.querySelectorAll('.close')) el.onclick=()=>el.closest('dialog').close();
  loadSample(location.hash==='#digits');
})();
