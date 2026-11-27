import fs from 'node:fs';
import { SOURCES,todayIST,addDays } from '../src/core.mjs';
import { parseHero,parsePanels,reconcile,compact,stripUnsafe } from '../src/sources.mjs';
const now=new Date(),obs=[];fs.mkdirSync('fixtures',{recursive:true});
for(const [i,source] of SOURCES.entries()) {
  const response=await fetch(source,{signal:AbortSignal.timeout(20000),headers:{'User-Agent':'SrideviCharts/1.0'}});
  if(!response.ok) throw new Error(`Source ${i+1}: HTTP ${response.status}`);
  const body=await response.text();fs.writeFileSync(`fixtures/source-${i+1}.html`,body);
  const start=performance.now(),clean=stripUnsafe(body),hero=parseHero(clean,source,true),dated=i===0?[]:parsePanels(clean,now.toISOString(),addDays(todayIST(now),-2),todayIST(now),true),cpuMs=performance.now()-start;
  obs.push({source,hero,dated,observedAt:now.toISOString()});console.log({source,bytes:Buffer.byteLength(body),hero,datedRecords:dated.length,parserWallMs:cpuMs});
}
const rows=JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8')),next=reconcile(compact(obs,now),rows,now);
const report={checkedAt:now.toISOString(),observations:compact(obs,now),compactBytes:Buffer.byteLength(JSON.stringify(compact(obs,now))),changed:next.length!==rows.length,latestAccepted:next.at(-1),note:'Read-only source check; no result file was changed. Local wall time is not a Vercel usage/billing measurement.'};
fs.writeFileSync('generated/source-check.json',JSON.stringify(report,null,2));console.log(report);
