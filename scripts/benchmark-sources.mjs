import fs from 'node:fs';
import { stripUnsafe,parseHero,parsePanels } from '../src/sources.mjs';
import { SOURCES } from '../src/core.mjs';
const bodies=[1,2].map(i=>fs.readFileSync(`fixtures/source-${i}.html`,'utf8')),samples=[];
for(let n=0;n<30;n++){const start=performance.now();for(const [i,body] of bodies.entries()){const clean=stripUnsafe(body);parseHero(clean,SOURCES[i],true);if(i)parsePanels(clean,new Date().toISOString(),'2026-11-14','2026-11-16',true);}samples.push(performance.now()-start);}
const sorted=[...samples].sort((a,b)=>a-b),report={localNodeWallMs:samples,median:sorted[15],p95:sorted[28],note:'Local Node wall-clock parsing only. Measure actual Vercel function CPU, memory, duration and account usage after approved deployment.'};
fs.writeFileSync('generated/parser-benchmark.json',JSON.stringify(report,null,2));console.log({median:report.median,p95:report.p95});
