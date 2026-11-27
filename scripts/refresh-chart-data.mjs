import fs from 'node:fs';
import crypto from 'node:crypto';
import { FIRST, SOURCES, todayIST, signature, validateArchive, addDays } from '../src/core.mjs';
import { stripUnsafe, parseHero, parsePanels, reconcile } from '../src/sources.mjs';

// Public documents are data only. Keep their raw evidence outside dist/.
const urls=[...SOURCES,'https://suratmatka.in/sridevi-satta-panel-chart.php','https://mydpboss.com/sridevi-day-panel-chart.php','https://sattamatkaoffice.com/sridevi-matka-chart'];
const now=new Date(),today=todayIST(now),stamp=now.toISOString();
const directory=`audit/chart-refresh-${stamp.replace(/[:.]/g,'-')}`;
fs.mkdirSync(directory,{recursive:true});
const observations=await Promise.all(urls.map(async(url,index)=>{
  try {
    const response=await fetch(url,{headers:{'User-Agent':'SrideviCharts/1.0','Cache-Control':'no-cache'},signal:AbortSignal.timeout(25000)});
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    const html=await response.text();if(html.length>3000000)throw new Error('Unexpected page size');
    const title=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]??'';
    if(!/sridevi/i.test(title)||/night|morning/i.test(title))throw new Error('Day source identity not verified');
    fs.writeFileSync(`${directory}/source-${index+1}.html`,html);
    const clean=stripUnsafe(html),dated=parsePanels(clean,stamp,FIRST,today,true),hero=index<2?parseHero(clean,url,true):null;
    console.log(JSON.stringify({source:url,datedRecords:dated.length,hero}));
    return {source:url,hero,dated,observedAt:new Date().toISOString(),sha256:crypto.createHash('sha256').update(html).digest('hex')};
  }catch(error){console.log(JSON.stringify({source:url,error:error.message}));return {source:url,error:error.message,dated:[]};}
}));
const original=validateArchive(JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8'))),known=new Map(original.map(r=>[r.date,r]));
const pending=[],disputed=[],existingDisagreements=[],singleSource=[];
const allDates=[...new Set(observations.flatMap(o=>o.dated.map(r=>r.date)))].sort();
for(const date of allDates){
  if(date<FIRST||date>today)continue;
  const candidates=observations.flatMap(o=>o.dated.filter(r=>r.date===date).map(r=>({record:r,source:o.source})));
  const signatures=new Set(candidates.map(c=>signature(c.record)));
  if(known.has(date)){
    const mismatches=candidates.filter(c=>signature(c.record)!==signature(known.get(date)));
    if(mismatches.length)existingDisagreements.push({date,saved:known.get(date),observations:candidates});
    continue; // Never overwrite a settled imported record automatically.
  }
  if(signatures.size!==1){disputed.push({date,observations:candidates});continue;}
  const sources=[...new Set(candidates.map(c=>c.source))];
  if(sources.length<2){singleSource.push({date,observations:candidates});continue;}
  pending.push({...candidates[0].record,provenance:{dateBasis:'dated-source-agreement',observedAt:stamp,sources}});
}
let rows=[...original,...pending].sort((a,b)=>a.date.localeCompare(b.date));
// The two approved live sources can corroborate a dated recent panel even
// when one source's historical jodi table has no explicit dates.
const approved=observations.slice(0,2);
let liveError=null;
if(approved.every(o=>!o.error)){
  try{rows=reconcile(approved.map(o=>({...o,dated:o.dated.filter(r=>r.date>=addDays(today,-2))})),rows,new Date());}
  catch(e){liveError=e.message;}
}
validateArchive(rows);
const added=rows.filter(r=>!known.has(r.date)),changes=rows.filter(r=>known.has(r.date)&&signature(r)!==signature(known.get(r.date)));
if(changes.length)throw new Error('Unexpected overwrite; no file written');
const missing=[];for(let d=FIRST;d<=today;d=addDays(d,1))if(!rows.some(r=>r.date===d))missing.push(d);
const report={checkedAt:stamp,todayIST:today,before:original.length,after:rows.length,added,existingDisagreements,disputed,singleSource,missing,liveError,sources:observations.map(({source,error,sha256,dated,hero})=>({source,error,sha256,datedRecords:dated.length,hero})),applied:process.argv.includes('--apply')};
fs.writeFileSync(`${directory}/report.json`,JSON.stringify(report,null,2));
fs.writeFileSync('generated/chart-refresh.json',JSON.stringify(report,null,2));
if(process.argv.includes('--apply')&&added.length){
  fs.writeFileSync(`${directory}/before.json`,JSON.stringify(original,null,2)+'\n');
  fs.writeFileSync('data/sridevi-day.json.tmp',JSON.stringify(rows,null,2)+'\n');
  fs.renameSync('data/sridevi-day.json.tmp','data/sridevi-day.json');
}
console.log(JSON.stringify({before:original.length,after:rows.length,added:added.map(r=>({date:r.date,open:r.openPana,jodi:r.jodi,close:r.closePana})),disputedDates:disputed.length,existingDisagreements:existingDisagreements.length,missingDates:missing.length,liveError,evidence:directory,applied:report.applied},null,2));
