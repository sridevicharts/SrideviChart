import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { todayIST, minutesIST, addDays, signature, validPana, ank } from './core.mjs';
import { observe, reconcile, observeCatchup, reconcileCatchup } from './sources.mjs';

const validComplete = r => r && (r.status === 'holiday' || (r.status === 'closed' && validPana(r.openPana) && validPana(r.closePana) && r.jodi === `${ank(r.openPana)}${ank(r.closePana)}`));
export function untilBoundary(now){
  const midnight=Date.parse(todayIST(now)+'T00:00:00Z')-330*60000,opening=midnight+695*60000;
  return Math.max(1000,(now.getTime()<opening?opening:midnight+86400000)-now.getTime());
}
export function liveCacheSeconds(rows,now){
  const minute=minutesIST(now),pending=rows.some(r=>r.status==='open'&&r.date>=addDays(todayIST(now),-2));
  const ttl=pending||(minute>=695&&minute<=900)?10:300;
  return Math.max(1,Math.min(ttl,Math.floor(untilBoundary(now)/1000)));
}
export function checkInterval(rows, now = new Date()) {
  const day=todayIST(now), minute=minutesIST(now);
  // A pending close, even yesterday's, takes precedence over a completed today.
  if(rows.some(r=>r.status==='open' && r.date>=addDays(day,-2)))return 60000;
  if(validComplete(rows.find(r=>r.date===day)) && validComplete(rows.find(r=>r.date===addDays(day,-1))))return 1800000;
  return minute>=695 && minute<=900 ? 60000 : 900000;
}
export const resultVersion = rows => createHash('sha256').update(rows.map(signature).join('|')).digest('hex').slice(0,16);
export const json = (body,status=200,ttl=0) => new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':ttl?'public, max-age=0, must-revalidate':'no-store','Vercel-CDN-Cache-Control':ttl?`max-age=${ttl}`:'no-store','CDN-Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
export function validCron(request,secret) {
  if(!secret || secret.length<32)return false;
  const expected=Buffer.from(`Bearer ${secret}`),actual=Buffer.from(request.headers.get('authorization')??'');
  return expected.length===actual.length && timingSafeEqual(expected,actual);
}
export function createResultService({store,seedRows,seedVersion,buildVersion,observer=observe,catchupObserver=observeCatchup,clock=()=>new Date(),cronSecret}) {
  const seed={rows:seedRows.slice(-9),version:seedVersion??resultVersion(seedRows),sourceStatus:'saved',checkedAt:null,error:null};
  async function saved() {return store ? await store.readState() ?? seed : seed;}
  async function update({catchup=false}={}) {
    if(!store)throw new Error('Database not configured');
    const started=clock(),token=randomUUID();
    // The PostgreSQL lease is shared across regions/instances. No in-memory
    // cache or process lock is treated as the publication authority.
    if(!await store.acquire(token,started.getTime(),90000,catchup))return {skipped:true};
    let committed=false;
    try {
      const existing=await store.readRecent(todayIST(started)),old=await store.readState();
      if(!old)throw new Error('Database seed is not initialized');
      let rows=existing,sourceStatus='checked',failure=null;
      try {
        const checks=await Promise.allSettled([observer(started),...(catchup?[catchupObserver(started)]:[])]);
        if(catchup&&checks[1].status==='fulfilled')rows=reconcileCatchup(checks[1].value,rows,clock());
        if(checks[0].status==='rejected')throw new Error('Live source verification failed');
        rows=reconcile(checks[0].value,rows,clock());
      }
      catch {sourceStatus='unavailable';failure='Approved source verification failed; saved results retained.';}
      const finished=clock(),changed=rows.filter(r=>signature(existing.find(x=>x.date===r.date))!==signature(r));
      let version=changed.length?resultVersion(rows):old.version;
      const next={rows:rows.slice(-9),version,sourceStatus,checkedAt:finished.toISOString(),error:failure};
      const meaningful=changed.length>0 || old.sourceStatus!==sourceStatus || old.rows.length===0;
      if(Buffer.byteLength(JSON.stringify(next))>8192)throw new Error('Compact publication exceeds 8 KB');
      // A change already present in results must still repair an old saved
      // snapshot (for example after a seed migration or interrupted old setup).
      const savedRowsDiffer=JSON.stringify(old.rows.map(signature))!==JSON.stringify(next.rows.map(signature));
      if(savedRowsDiffer && !changed.length){version=resultVersion(rows);next.version=version;}
      const delay=Math.min(sourceStatus==='unavailable'?60000:checkInterval(rows,finished),untilBoundary(finished));
      await store.publish({token,changes:changed,state:meaningful||savedRowsDiffer?next:null,checkedAt:finished.toISOString(),nextCheckMs:finished.getTime()+delay});
      committed=true;
      const persisted=await saved();
      if((meaningful||savedRowsDiffer) && persisted.version!==version)throw new Error('Publication read-back failed');
      return {skipped:false,changed:changed.length,version:persisted.version,sourceStatus};
    } finally {if(!committed)await store.release(token,clock().getTime()+60000);}
  }
  async function handle(request) {
    const url=new URL(request.url),path=url.pathname.replace(/\/$/,'');
    if(request.method!=='GET')return json({error:'Method not allowed'},405);
    if(path==='/api/cron') {
      if(!validCron(request,cronSecret))return json({error:'Unauthorized'},401);
      if(!store)return json({error:'Database not configured'},503);
      try {const result=await update({catchup:true});return json(result,result.sourceStatus==='unavailable'?503:200);}catch{return json({error:'Result persistence failed'},503);}
    }
    if(path==='/api/status') {
      if(!store)return json({build:buildVersion,version:seed.version,latest:seed.rows.at(-1)?.date??null,storage:'unconfigured',automation:'inactive'},503);
      try {const current=await store.readState();if(!current)return json({error:'Database seed is not initialized',build:buildVersion},503);return json({build:buildVersion,version:current.version,latest:current.rows.at(-1)?.date??null,storage:'postgres',cronConfigured:Boolean(cronSecret&&cronSecret.length>=32),automation:'visitor-checks-and-daily-catch-up'});}catch{return json({error:'Database unavailable',build:buildVersion},503);}
    }
    if(path==='/api/live') {
      if(!store)return json({...seed,date:todayIST(clock()),sourceStatus:'unavailable',storage:'unconfigured'},200,0);
      let refreshFailed=false;
      const savedOnly=url.searchParams.get('read_saved')==='1';
      if(!savedOnly)try {await update();}catch{refreshFailed=true;}
      try {const current=await saved(),control=await store.readControl();const failed=refreshFailed||current.sourceStatus==='unavailable';return json({...current,date:todayIST(clock()),checkedAt:control?.checkedAt??current.checkedAt,...(refreshFailed?{sourceStatus:'unavailable'}:{})},200,failed||savedOnly?0:liveCacheSeconds(current.rows,clock()));}
      catch {return json({...seed,date:todayIST(clock()),sourceStatus:'unavailable',storage:'unavailable'},200,0);}
    }
    if(path==='/api/archive') {
      if(!store)return json({rows:[],storage:'unconfigured'},200,0);
      try {return json({rows:await store.readPublications()},200,30);}catch{return json({error:'Saved archive updates unavailable'},503);}
    }
    return json({error:'Not found'},404);
  }
  return {handle,update};
}
