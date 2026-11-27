import { FIRST, todayIST, minutesIST, validDate, pollDelay, signature } from './core.mjs';
import { chartTable, resultCard } from './render.mjs';
const initial = JSON.parse(document.getElementById('initial-data').textContent);
const rows = new Map(initial.rows.map(r => [r.date,r])), requests = new Map(), active = { panel:Number(todayIST().slice(0,4)), jodi:Number(todayIST().slice(0,4)) };
let day = todayIST(), fetching = false, lastPoll = 0, lastMinute = minutesIST(), version = '', sourceStatus = 'saved';
function updateCalendarBounds(){for(const input of document.querySelectorAll('input[type=date]'))input.max=day;}
updateCalendarBounds();
const allRows = () => [...rows.values()].sort((a,b)=>a.date.localeCompare(b.date));
async function loadYear(year) {
  const url = initial.manifest[year]; if (!url) throw new Error('This year is outside archive coverage.');
  if(url==='overlay') return;
  if (!requests.has(url)) requests.set(url, fetch(url).then(async r => { if (!r.ok) throw new Error('Archive download failed.'); const data = await r.json(); if (data.year !== Number(year) || !Array.isArray(data.rows)) throw new Error('Archive format is invalid.'); for (const x of data.rows) if (!rows.has(x.date)) rows.set(x.date,x); }).catch(e=>{requests.delete(url);throw e;}));
  return requests.get(url);
}
function renderChart(type, date = '') {
  const section = document.getElementById(type);
  section.querySelector('.sc-sheet').innerHTML = chartTable(type,active[type],allRows(),day,date);
  for (const a of section.querySelectorAll('[data-year]')) { const on = String(active[type]) === a.dataset.year; a.classList.toggle('sc-tab-on',on); if(on) a.setAttribute('aria-current','true'); else a.removeAttribute('aria-current'); }
}
async function select(type, year, date = '') {
  const s = document.getElementById(type), message = s.querySelector('.chart-message'); message.textContent = 'Loading archive…';
  try {
    if (year === 'all') await Promise.all(Object.keys(initial.manifest).map(loadYear)); else await loadYear(year);
    active[type] = year === 'all' ? 'all' : Number(year); renderChart(type,date); message.textContent = date ? `Found ${date}. A dash means the result remains unverified.` : '';
    if (date) { const cell = document.getElementById(`${type}-${date}`); cell?.scrollIntoView({ block:'center',inline:'center',behavior:'smooth' }); cell?.setAttribute('tabindex','-1'); cell?.focus({preventScroll:true}); }
  } catch (e) { message.textContent = e.message + ' '; const b = document.createElement('button'); b.textContent = 'Retry'; b.onclick = () => select(type,year,date); message.append(b); }
}
for (const section of document.querySelectorAll('.chart')) {
  const type = section.dataset.type;
  section.addEventListener('click',e=> { const a = e.target.closest('[data-year]'); if (!a) return; e.preventDefault(); history.replaceState(null,'',a.getAttribute('href')); select(type,a.dataset.year); });
  const form = section.querySelector('form');
  form.elements.calendar.addEventListener('change',()=>{form.elements.date.value=form.elements.calendar.value;});
  form.addEventListener('submit',e=> { e.preventDefault(); const value = form.elements.date.value.trim(); if (!validDate(value) || value < FIRST || value > day) { section.querySelector('.chart-message').textContent='Choose a real date between 2018-03-05 and today (IST).'; return; } select(type,Number(value.slice(0,4)),value); });
}
function hashChange() { const match = location.hash.match(/^#(panel|jodi)-(\d{4}|all)$/); if (match) select(match[1],match[2]); }
window.addEventListener('hashchange',hashChange); hashChange();
function paintCard() { const el = document.getElementById('today'); el.innerHTML=resultCard(allRows(),day,sourceStatus); el.querySelector('#refresh-result').onclick=()=>refresh(true); }
async function refresh(manual = false) {
  if (fetching) return; fetching=true; lastPoll=Date.now();
  const message=document.getElementById('live-message'), button=document.getElementById('refresh-result'); button.disabled=true; message.textContent='Checking saved live results…';
  try {
    const response=await fetch('/api/live'); if(!response.ok) throw new Error('Live endpoint unavailable');
    const data=await response.json(); if(!Array.isArray(data.rows)) throw new Error('Invalid live response');
    let changed=day !== todayIST(); day=todayIST(); sourceStatus=data.sourceStatus;
    for(const r of data.rows) { if(r.date>day) continue; if(signature(rows.get(r.date))!==signature(r)) { rows.set(r.date,r); changed=true; } }
    if(data.version!==version) changed=true; version=data.version;
    paintCard(); if(changed) for(const type of ['panel','jodi']) renderChart(type);
    message.textContent=data.sourceStatus==='unavailable' ? 'Could not verify new results. Showing the saved result.' : ''; 
  } catch { message.textContent='Could not refresh. Showing the last saved declaration. You can retry.'; }
  finally { fetching=false; const b=document.getElementById('refresh-result'); if(b) b.disabled=false; }
}
paintCard(); refresh();
// One durable overlay catches all results saved after the static deployment,
// including records older than the compact live window. It is shared by charts.
async function loadOverlay() {
  const response=await fetch('/api/archive');if(!response.ok)throw new Error('Saved archive updates unavailable.');
  const data=await response.json();for(const r of data.rows)if(r.date<=day)rows.set(r.date,r);
  for(let year=Number(initial.date.slice(0,4))+1;year<=Number(day.slice(0,4));year++) {
    if(initial.manifest[year])continue;initial.manifest[year]='overlay';
    for(const type of ['panel','jodi']){const tabs=document.querySelector(`#${type} .sc-tabs`),a=document.createElement('a');a.href=`#${type}-${year}`;a.dataset.year=String(year);a.className='sc-tab';a.textContent=String(year);tabs.prepend(a);}
  }
  for(const type of ['panel','jodi'])renderChart(type);paintCard();
}
function overlayFailure(){const message=document.getElementById('live-message'),retry=document.createElement('button');retry.textContent='Retry archive updates';retry.onclick=()=>loadOverlay().then(()=>retry.remove()).catch(()=>{});message.append(' Saved archive updates unavailable. ',retry);}
loadOverlay().catch(overlayFailure);
setInterval(()=>{
  if(document.hidden) return;
  const now=new Date(), nextDay=todayIST(now), minute=minutesIST(now), rollover=nextDay!==day, windowOpened=lastMinute<695 && minute>=695;
  lastMinute=minute;
  if(rollover) { day=nextDay;updateCalendarBounds();loadOverlay().catch(overlayFailure); const year=Number(day.slice(0,4)); for(const type of ['panel','jodi']) { if(active[type]===year-1) active[type]=year; renderChart(type); } paintCard(); }
  if(rollover || windowOpened || Date.now()-lastPoll>=pollDelay(allRows(),now)) refresh();
},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
