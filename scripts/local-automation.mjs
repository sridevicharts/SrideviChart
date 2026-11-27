import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { createPostgresStore } from '../src/postgres-store.mjs';
import { createResultService,resultVersion } from '../src/result-service.mjs';
import { todayIST } from '../src/core.mjs';

export async function startLocalAutomation(){
  const directory=path.resolve('.local/results');fs.mkdirSync(directory,{recursive:true});
  const db=new PGlite(directory);
  await db.exec(fs.readFileSync('migrations/001-results.sql','utf8'));
  const store=createPostgresStore({query:async(text,params=[]) => (await db.query(text,params)).rows,transaction:commands=>db.transaction(async tx=>{for(const c of commands)await tx.query(c.text,c.params);})});
  const rows=JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8'));
  const build=JSON.parse(fs.readFileSync('generated/build.json','utf8'));
  await store.seed(rows,{rows:rows.slice(-9),version:resultVersion(rows),sourceStatus:'saved',checkedAt:null,error:null});
  const service=createResultService({store,seedRows:rows,buildVersion:build.version});
  let running=false,lastCatchupDay=null,lastTick=null,lastError=null;
  async function tick(){
    if(running)return;running=true;
    try{
      const day=todayIST(),catchup=lastCatchupDay!==day;
      const result=await service.update({catchup});
      if(catchup&&!result.skipped&&result.sourceStatus==='checked')lastCatchupDay=day;
      lastError=null;
    }catch{lastError='Automatic check could not complete; saved results retained.';}
    finally{lastTick=new Date().toISOString();running=false;}
  }
  // The service's database cooldown limits actual source fetches. The minute
  // timer also runs without browser visitors and resumes dated catch-up daily.
  await tick();
  const timer=setInterval(tick,60000);
  return {
    async handle(request){
      const response=await service.handle(request);
      if(new URL(request.url).pathname==='/api/status'&&response.ok){
        const state=await response.json();
        return new Response(JSON.stringify({...state,storage:'local-postgres',automation:'active-local',lastAutomaticTick:lastTick,automaticError:lastError,scope:'This computer, while preview:automatic is running'}),{status:response.status,headers:response.headers});
      }
      return response;
    },
    async close(){clearInterval(timer);while(running)await new Promise(resolve=>setTimeout(resolve,50));await db.close();}
  };
}
