import test,{before,beforeEach,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { createPostgresStore } from '../src/postgres-store.mjs';
import { createResultService,resultVersion,checkInterval,untilBoundary,liveCacheSeconds } from '../src/result-service.mjs';
import { SOURCES,record,signature } from '../src/core.mjs';
import { HISTORY_SOURCES } from '../src/sources.mjs';
import { neonConfig } from '@neondatabase/serverless';
import { createNeonStore } from '../src/neon-store.mjs';

let db,store;
const date='2026-11-16',start=new Date(date+'T06:30:00Z'),stamp=start.toISOString(),secret='s'.repeat(48);
const baseline=()=>record('2026-11-15','699','41','560',stamp);
const observations=(now,closed=true)=>SOURCES.map(source=>({source,hero:{open:'279',jodi:closed?'81':'8*',close:closed?'236':'***'},dated:[],observedAt:now.toISOString()}));
before(async()=>{
  db=new PGlite();await db.exec(fs.readFileSync('migrations/001-results.sql','utf8'));
  store=createPostgresStore({query:async(text,params=[]) => (await db.query(text,params)).rows,transaction:commands=>db.transaction(async tx=>{for(const c of commands)await tx.query(c.text,c.params);})});
});
beforeEach(async()=>{await db.exec('TRUNCATE publications,results,live_state,refresh_control CASCADE; INSERT INTO refresh_control(id) VALUES(1);');await store.seed([baseline()],{rows:[baseline()],version:resultVersion([baseline()]),sourceStatus:'saved',checkedAt:null});});
after(async()=>{await db?.close();});
function application(observer=now=>Promise.resolve(observations(now)),options={}){
  let now=start;
  const service=createResultService({store,seedRows:[baseline()],buildVersion:'reviewed-build',cronSecret:secret,observer,catchupObserver:async()=>HISTORY_SOURCES.map(source=>({source,dated:[]})),clock:()=>now,...options});
  return {...service,setTime:date=>{now=date;}};
}
const request=(path,headers={})=>new Request('https://sridevicharts.com'+path,{headers});

test('live request persists corroborated result and serves exactly the saved version',async()=>{
  const app=application(),response=await app.handle(request('/api/live')),live=await response.json();
  assert.equal(response.status,200);assert.equal(live.rows.at(-1).jodi,'81');assert.equal((await store.readState()).version,live.version);
  assert.equal((await store.readPublications()).at(-1).date,date);assert.equal(response.headers.get('Vercel-CDN-Cache-Control'),'max-age=10');
  const status=await(await app.handle(request('/api/status'))).json();assert.equal(status.build,'reviewed-build');assert.equal(status.version,live.version);
});
test('shared database lease suppresses concurrent checks and respects next-check time',async()=>{
  let calls=0;const app=application(async now=>{calls++;return observations(now);});
  await Promise.all(Array.from({length:8},()=>app.handle(request('/api/live'))));assert.equal(calls,1);
  await app.handle(request('/api/live'));assert.equal(calls,1);
  app.setTime(new Date(start.getTime()+1800001));await app.handle(request('/api/live'));assert.equal(calls,2);
});
test('open publishes without invented close, then progresses to full result',async()=>{
  let closed=false;const app=application(async now=>observations(now,closed));
  const open=await(await app.handle(request('/api/live'))).json();assert.equal(open.rows.at(-1).status,'open');assert.equal(open.rows.at(-1).closePana,null);
  closed=true;app.setTime(new Date(start.getTime()+61000));
  const full=await(await app.handle(request('/api/live'))).json();assert.equal(full.rows.at(-1).jodi,'81');assert.notEqual(full.version,open.version);
});
test('source outage retains saved numbers and subsequent checks recover',async()=>{
  let failure=true;const app=application(async now=>{if(failure)throw new Error('Timeout');return observations(now);});
  const old=await(await app.handle(request('/api/live'))).json();assert.equal(old.sourceStatus,'unavailable');assert.equal(old.rows.at(-1).date,'2026-11-15');
  failure=false;app.setTime(new Date(start.getTime()+61000));const next=await(await app.handle(request('/api/live'))).json();assert.equal(next.sourceStatus,'checked');assert.equal(next.rows.at(-1).date,date);
});
test('cron requires the configured bearer secret and verifies the public durable state',async()=>{
  const app=application();assert.equal((await app.handle(request('/api/cron'))).status,401);
  assert.equal((await app.handle(request('/api/cron',{Authorization:'Bearer wrong'}))).status,401);
  const accepted=await app.handle(request('/api/cron',{Authorization:`Bearer ${secret}`}));assert.equal(accepted.status,200);
  assert.equal((await accepted.json()).version,(await store.readState()).version);
});
test('status and archive routes do not run the expensive source pipeline',async()=>{
  let calls=0;const app=application(async()=>{calls++;throw new Error('Should not run');});
  await app.handle(request('/api/status'));await app.handle(request('/api/archive'));await app.handle(request('/api/live?read_saved=1'));assert.equal(calls,0);
});
test('stale lease owner cannot overwrite a replacement owner or publish partial state',async()=>{
  assert(await store.acquire('old',0,100));assert(await store.acquire('new',101,100));
  await assert.rejects(()=>store.publish({token:'old',changes:[record(date,'279','81','236',stamp)],state:{version:'bad'},checkedAt:stamp,nextCheckMs:1000}),/lease/i);
  assert.equal((await store.readPublications()).length,0);assert.equal((await store.readState()).rows.at(-1).date,'2026-11-15');
});
test('database transaction rejects a settled conflict without changing result, overlay or state',async()=>{
  assert(await store.acquire('owner',0,100));const original=await store.readState();
  await assert.rejects(()=>store.publish({token:'owner',changes:[record('2026-11-15','279','81','236',stamp)],state:{version:'bad'},checkedAt:stamp,nextCheckMs:1000}),/conflict/i);
  assert.equal(signature((await store.readRecent(date))[0]),signature(baseline()));assert.deepEqual(await store.readState(),original);assert.equal((await store.readPublications()).length,0);
});
test('rerunning the seed preserves newer published results',async()=>{
  const app=application();await app.update();const before=await store.readState();await store.seed([baseline()],{rows:[baseline()],version:'old'});assert.deepEqual(await store.readState(),before);assert.equal((await store.readRecent(date)).at(-1).date,date);
});
test('all historical records seed into PostgreSQL with a compact saved publication',async()=>{
  const rows=JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8'));
  await db.exec('TRUNCATE publications,results,live_state CASCADE;');
  const snapshot={rows:rows.slice(-9),version:resultVersion(rows),sourceStatus:'saved',checkedAt:null};
  await store.seed(rows,snapshot);
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM results')).rows[0].n,rows.length);
  assert.equal((await store.readState()).rows.at(-1).date,rows.at(-1).date);assert(Buffer.byteLength(JSON.stringify(await store.readState()))<8192);
});
test('unconfigured database serves a transparent seed fallback and fails readiness/cron checks',async()=>{
  const app=application(undefined,{store:null});const live=await(await app.handle(request('/api/live'))).json();assert.equal(live.storage,'unconfigured');assert.equal(live.sourceStatus,'unavailable');assert.equal((await app.handle(request('/api/status'))).status,503);assert.equal((await app.handle(request('/api/cron',{Authorization:`Bearer ${secret}`}))).status,503);
});
test('pending close outranks completion and missing yesterday prevents completion shortcut',()=>{
  const today=record(date,'279','81','236',stamp),pending=record('2026-11-15','699','4*','***',stamp);
  assert.equal(checkInterval([pending,today],start),60000);assert.equal(checkInterval([today],start),60000);assert.equal(checkInterval([baseline(),today],start),1800000);
});
test('pre-window cooldown and CDN TTL cannot hide the next IST publication window',()=>{
  const before=new Date('2026-11-16T06:04:45Z');assert.equal(untilBoundary(before),15000);assert.equal(liveCacheSeconds([baseline()],before),15);
  assert.equal(liveCacheSeconds([baseline()],start),10);assert.equal(untilBoundary(new Date('2026-11-16T18:29:45Z')),15000);
});
test('authenticated daily job recovers a dated missing day before reconciling an undated live hero',async()=>{
  const recovered=record('2026-11-14','288','82','679',stamp);
  const app=application(undefined,{catchupObserver:async()=>HISTORY_SOURCES.map(source=>({source,dated:[recovered]}))});
  await app.handle(request('/api/cron',{Authorization:`Bearer ${secret}`}));
  assert((await store.readPublications()).some(r=>r.date==='2026-11-14'&&r.jodi==='82'));
});
test('Vercel configuration is Hobby-compatible and contains no Cloudflare dependencies',()=>{
  const config=JSON.parse(fs.readFileSync('vercel.json','utf8'));assert.equal(config.crons.length,1);assert.equal(config.crons[0].schedule,'15 10 * * *');assert.equal(config.outputDirectory,'dist');assert(!fs.existsSync('wrangler.jsonc'));assert(!JSON.parse(fs.readFileSync('package.json')).devDependencies.wrangler);
  for(const page of ['about','contact','privacy-policy','disclaimer','terms-and-conditions'])assert(config.rewrites.some(r=>r.source===`/${page}/`&&r.destination===`/${page}/index.html`));
  assert(!config.rewrites.some(r=>r.destination==='/index.html'));assert(fs.existsSync('dist/404.html'));
});
test('production Neon HTTP adapter executes parameterized SQL and seed transactions against PostgreSQL',async()=>{
  const original=neonConfig.fetchFunction;let calls=0;
  neonConfig.fetchFunction=async(_url,options)=>{
    calls++;const payload=JSON.parse(options.body);
    async function execute(tx,item){const result=await tx.query(item.query,item.params??[]);return {command:'SELECT',rowCount:result.affectedRows??result.rows.length,fields:result.fields.map(f=>({name:f.name,dataTypeID:f.dataTypeID})),rows:result.rows.map(row=>result.fields.map(f=>row[f.name]===null?null:typeof row[f.name]==='object'?JSON.stringify(row[f.name]):String(row[f.name]))),rowAsArray:true};}
    const result=payload.queries?await db.transaction(async tx=>{const out=[];for(const item of payload.queries)out.push(await execute(tx,item));return out;}):await execute(db,payload);
    return new Response(JSON.stringify(payload.queries?{results:result}:result),{status:200,headers:{'Content-Type':'application/json'}});
  };
  try{
    const production=createNeonStore('postgresql://test:local-only@ep-test.us-east-2.aws.neon.tech/test?sslmode=require');
    assert.equal((await production.readState()).rows[0].jodi,'41');
    assert(await production.acquire('transport-test',0,90000));await production.release('transport-test',0);
    await production.seed([baseline()],{rows:[baseline()],version:'ignored-old-seed'});
    assert.equal((await production.readRecent(date))[0].jodi,'41');assert(calls>=4);
    const oldUrl=process.env.DATABASE_URL,oldSecret=process.env.CRON_SECRET;
    try{
      process.env.DATABASE_URL='postgresql://test:local-only@ep-test.us-east-2.aws.neon.tech/test?sslmode=require';process.env.CRON_SECRET=secret;
      const {default:handler}=await import('../src/vercel-handler.mjs');let body='';const headers={};
      const response={setHeader:(key,value)=>{headers[key]=value;},end:value=>{body=value;}};
      await handler({url:'/api/status',method:'GET',headers:{}},response);
      assert.equal(response.statusCode,200);assert.equal(JSON.parse(body).storage,'postgres');assert(!body.includes('local-only'));
    }finally{if(oldUrl===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=oldUrl;if(oldSecret===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=oldSecret;}
  }finally{neonConfig.fetchFunction=original;}
});
