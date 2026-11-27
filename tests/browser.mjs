import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const snapshot=JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8'));
const browser=await chromium.launch({...(process.env.CI?{}:{channel:'chrome'}),headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],downloads=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('request',r=>{if(r.url().includes('/chart-data/'))downloads.push(r.url());});
await page.goto('http://127.0.0.1:4173');await page.waitForFunction(()=>!document.querySelector('#refresh-result').disabled);
assert.equal(await page.locator('h1').textContent(),'Sridevi Chart');assert.equal(await page.locator('#today time').getAttribute('datetime'),snapshot.at(-1).date);
await page.locator('#refresh-result').click();await page.waitForFunction(()=>!document.querySelector('#refresh-result').disabled);
const availableYears=await page.locator('#panel [data-year]').evaluateAll(nodes=>nodes.filter(n=>n.dataset.year!=='all').map(n=>Number(n.dataset.year)));
const currentYear=Math.max(...availableYears);
for(const type of ['panel','jodi']) {
  for(const year of availableYears) {await page.locator(`#${type} [data-year="${year}"]`).click();await page.waitForFunction(({type,year})=>document.querySelector(`#${type} caption`).textContent.includes(String(year)),{type,year});}
  await page.locator(`#${type} [data-year="all"]`).click();await page.waitForFunction(type=>document.querySelector(`#${type} caption`).textContent.includes('all years'),type);
  await page.locator(`#${type}-find`).fill('2021-01-01');await page.locator(`#${type} button[type=submit]`).click();await page.waitForSelector(`#${type}-2021-01-01.found`);
}
assert.equal(new Set(downloads).size,availableYears.length);assert.equal(downloads.length,availableYears.length);
await page.locator('#panel [data-year="'+currentYear+'"]').click();await page.waitForFunction(year=>document.querySelector('#panel caption').textContent.includes(String(year)),currentYear);
await page.locator('#jodi [data-year="'+currentYear+'"]').click();await page.waitForFunction(year=>document.querySelector('#jodi caption').textContent.includes(String(year)),currentYear);await page.locator('h1').click();await page.evaluate(()=>scrollTo(0,0));
await page.screenshot({path:'test-results/desktop.png',fullPage:true});
await page.setViewportSize({width:390,height:844});await page.goto('http://127.0.0.1:4173');await page.waitForSelector('#panel-find');
assert.equal(await page.locator('#panel-find').getAttribute('placeholder'),'YYYY-MM-DD');assert(await page.locator('label[for=panel-find]').isVisible());
assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
assert(await page.locator('#panel .sc-sheet').evaluate(e=>e.scrollWidth>e.clientWidth));
await page.screenshot({path:'test-results/mobile.png',fullPage:true});
for(const slug of ['about','contact','privacy-policy','disclaimer','terms-and-conditions']) {const response=await page.goto(`http://127.0.0.1:4173/${slug}/`);assert.equal(response.status(),200);assert.equal(await page.locator('h1').count(),1);assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),`https://sridevicharts.com/${slug}/`);}
const notfound=await page.goto('http://127.0.0.1:4173/unknown-route/');assert.equal(notfound.status(),404);assert.equal(await page.locator('meta[name=robots]').getAttribute('content'),'noindex,follow');
const filtered=errors.filter(x=>!x.includes('404 (Not Found)'));assert.deepEqual(filtered,[]);
// A failed archive download can be retried, and both charts retain a single cache.
await page.goto('http://127.0.0.1:4173');let first=true;
await page.route('**/chart-data/2018-*.json',route=>{if(first){first=false;route.abort();}else route.continue();});
await page.locator('#panel [data-year="2018"]').click();await page.locator('#panel .chart-message button').waitFor();await page.locator('#panel .chart-message button').click();await page.waitForFunction(()=>document.querySelector('#panel caption').textContent.includes('2018'));
await page.unroute('**/chart-data/2018-*.json');
// Clock-driven polling wakes on the window edge and keeps a pending close active.
await page.clock.install({time:new Date('2026-11-16T06:04:00Z')});await page.goto('http://127.0.0.1:4173');
let polls=0;await page.route('**/api/live',route=>{polls++;return route.fulfill({json:{rows:[{date:'2026-11-16',openPana:'279',jodi:null,closePana:null,status:'open'}],version:'open',sourceStatus:'checked',checkedAt:'2026-11-16T06:05:00Z'}});});
await page.clock.fastForward(61000);await page.waitForTimeout(100);assert(polls>=1);const before=polls;await page.clock.fastForward(121000);await page.waitForTimeout(100);assert(polls>before);
await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.waitForTimeout(100);assert(polls>before+1);
fs.writeFileSync('test-results/browser.json',JSON.stringify({passed:true,archiveDownloads:downloads.length,uniqueArchiveDownloads:new Set(downloads).size,errors:filtered},null,2));
console.log('Browser checks passed: years, All, date search, shared downloads, refresh, mobile, legal pages, 404 and CSP.');await browser.close();
