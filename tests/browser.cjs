// Optional, separate from the dependency-free core tests. See CONTRIBUTING.md.
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const fs = require('node:fs/promises');

(async () => {
  const browser = await chromium.launch({channel:'chrome'});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const issues = [];
    page.on('pageerror',e=>issues.push(e.message));
    page.on('console',m=>{if (m.type()==='error') issues.push(m.text());});
    page.on('request',r=>{if (/^https?:/i.test(r.url())) issues.push('Unexpected network request');});
    const loc = id => page.locator('#'+id);
    const value = id => loc(id).innerText();
    const click = id => loc(id).click();
    const close = () => page.keyboard.press('Escape');
    await page.goto(pathToFileURL(path.resolve('docs/index.html')).href);
    assert.equal(await value('before'),'82%');
    assert.equal(await value('after'),'85%');
    assert.equal(await value('worst'),'-0.5 pp');
    for (const width of [1440,1024,920,768,390,320]) {
      await page.setViewportSize({width,height:940});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page overflow at '+width);
      if([390,1440].includes(width)) await page.screenshot({path:'out/'+width+'.png',fullPage:true});
    }
    await loc('budget').press('Home');
    assert.equal(await value('worst'),'+3 pp');
    await page.locator('#legend .fixed').click();
    assert.equal(await value('showing'),'10 of 100 cases');
    await loc('query').fill('REF-');
    assert.equal(await value('showing'),'1 of 100 cases');
    await click('switch');
    assert.equal(await value('showing'),'2 of 540 cases');
    await page.locator('details.case summary').first().click();
    assert.ok(await page.locator('details[open] .digit').isVisible());
    await page.locator('#tabs button').first().click();
    await click('next');
    assert.equal(await value('page'),'Page 2 of 45');
    await click('prev');
    await click('open');
    await loc('a').fill('id,passed\nX,1\nX,0');
    await loc('b').fill('id,passed\nX,1');
    await click('compare');
    assert.match(await value('error'),/Duplicate/);
    await loc('a').fill('id,passed,output\nX,1,<b>secret</b>\nY,0,hello');
    await loc('b').fill('id,passed\nX,0');
    await click('compare');
    assert.match(await value('error'),/Different id/);
    await loc('partial').check();
    await click('compare');
    await page.locator('details.case summary').first().click();
    assert.match(await value('rows'),/<b>secret<\/b>/);
    assert.equal(await page.locator('.detail b b').count(),0);
    assert.ok(await loc('nogroups').isVisible());
    await click('export');
    assert.doesNotMatch(await loc('report').inputValue(),/secret/);
    for (const ext of ['json','png']) {
      const [download] = await Promise.all([page.waitForEvent('download'),click(ext)]);
      const data = await fs.readFile(await download.path());
      if(ext==='json') assert.equal(JSON.parse(data).paired.regressed,1);
      else assert.equal(data.subarray(1,4).toString(),'PNG');
    }
    await close();
    await click('open');
    await loc('left').setInputFiles('examples/baseline.csv');
    await loc('right').setInputFiles('examples/candidate.jsonl');
    await click('compare');
    await loc('upload').waitFor({state:'hidden'});
    assert.equal(await value('showing'),'7 of 100 cases');
    // A single regression at the row limit must remain visible on a small screen.
    const rows = 'id,passed\n' + Array.from({length:50000},(_,i)=>i+',1').join('\n');
    const csv = text => ({name:'run.csv',mimeType:'text/csv',buffer:Buffer.from(text)});
    await click('open');
    await loc('left').setInputFiles(csv(rows));
    await loc('right').setInputFiles(csv(rows.slice(0,-1)+'0'));
    await click('compare');
    await loc('upload').waitFor({state:'hidden'});
    assert.equal(await value('before'),'100%');
    assert.equal(await value('after'),'99.998%');
    assert.equal(await value('delta'),'-0.002 pp');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.goto(pathToFileURL(path.resolve('docs/challenge.html')).href);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:'out/challenge.png',fullPage:true});
    for(const n of [8,9,9,0,4,8]) {
      await page.keyboard.press(String(n));
      assert.match(await value('feedback'),/Correct/);
      await click('advance');
    }
    assert.match(await value('result'),/6 of 6/);
    assert.equal(await page.locator('#picks tr').count(),6);
    await page.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('#picks img'),img=>img.decode())));
    await click('again');
    assert.equal(await value('score'),'0 correct');
    await page.locator('#keys button').first().click();
    assert.match(await value('feedback'),/picked 1/);
    assert.deepEqual(issues,[]);
    console.log('Browser checks passed: offline use, six widths, filters, paging, digits, validation, exports and file import.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
