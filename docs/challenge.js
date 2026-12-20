'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const digits = window.digitData.filter(row => row[2] !== row[3]);
  let guesses = [], answered = false;
  const count = () => guesses.filter((g,i)=>g===digits[i][1]).length;

  function bitmap(row, label) {
    const image = document.createElement('img');
    image.alt = label;
    const pixels = Array.from(row[4],(v,i) =>
      '<rect width="1" height="1" x="'+i%8+'" y="'+Math.floor(i/8)+'" fill="white" opacity="'+parseInt(v,17)/16+'"/>'
    ).join('');
    image.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8">'+pixels+'</svg>');
    return image;
  }
  function turn() {
    answered = false;
    $('progress').textContent = 'Digit ' + (guesses.length+1) + ' of ' + digits.length;
    $('picture').replaceChildren(bitmap(digits[guesses.length],'Handwritten digit '+(guesses.length+1)));
    $('answer').hidden=true;
    for (const id of ['keys','keyboard','question']) $(id).hidden=false;
  }
  function guess(n) {
    if (answered || guesses.length===digits.length) return;
    answered=true;
    const [,truth,a,b] = digits[guesses.length];
    guesses.push(n);
    $('score').textContent=count()+' correct';
    for (const id of ['keys','keyboard','question']) $(id).hidden=true;
    $('answer').hidden=false;
    $('feedback').textContent = (n===truth ? 'Correct! ' : 'You picked '+n+'. ') + 'The label is '+truth+'.';
    $('models').textContent='5-NN guessed '+a+'. The SVC guessed '+b+'. '+(a===truth?'This is a regression.':b===truth?'The SVC fixed this case.':'Both models missed it.');
    $('advance').textContent=guesses.length===digits.length?'See results':'Next digit';
    $('advance').focus({preventScroll:true});
  }
  function finish() {
    $('progress').textContent='Your results';
    $('round').hidden=true;
    $('finish').hidden=false;
    $('result').textContent='You got '+count()+' of '+digits.length+' right. 5-NN got 2 and the SVC got 3.';
    $('picks').replaceChildren();
    digits.forEach((row,i)=>{
      const tr=document.createElement('tr');
      const img=document.createElement('td');
      img.append(bitmap(row,'Digit '+row[1]));
      tr.append(img);
      for (const value of [row[1],guesses[i],row[2],row[3]]) {
        const td=document.createElement('td');
        td.textContent=value===row[1]?String(value):value+' ×';
        if(value!==row[1]) td.className='wrong';
        tr.append(td);
      }
      $('picks').append(tr);
    });
    $('again').focus({preventScroll:true});
  }
  for(const n of [1,2,3,4,5,6,7,8,9,0]){
    const btn=document.createElement('button');
    btn.className='btn';
    btn.textContent=String(n);
    btn.onclick=()=>guess(n);
    $('keys').append(btn);
  }
  document.addEventListener('keydown',ev=>{
    if (!ev.repeat && !ev.altKey && !ev.ctrlKey && !ev.metaKey && /^[0-9]$/.test(ev.key)) guess(Number(ev.key));
  });
  $('advance').onclick=()=>{
    if (guesses.length===digits.length) finish();
    else { turn(); $('keys').firstChild.focus({preventScroll:true}); }
  };
  $('again').onclick=()=>{
    guesses=[];
    $('round').hidden=false;
    $('finish').hidden=true;
    $('score').textContent='0 correct';
    $('notice').textContent='';
    turn();
    $('keys').firstChild.focus({preventScroll:true});
  };
  $('share').onclick=async()=>{
    const url='https://navdeepkaiml-hub.github.io/evalflips/challenge.html';
    try { await navigator.clipboard.writeText(url); $('notice').textContent='Challenge link copied. Your guesses are private.'; }
    catch { $('notice').textContent=url; }
  };
  turn();
})();
