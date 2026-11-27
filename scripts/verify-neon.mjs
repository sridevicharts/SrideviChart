import fs from 'node:fs';
import {createNeonStore} from '../src/neon-store.mjs';
import {createResultService} from '../src/result-service.mjs';
if(!process.env.DATABASE_URL||!process.env.CRON_SECRET)throw new Error('Private DATABASE_URL and CRON_SECRET are required.');
const build=JSON.parse(fs.readFileSync('generated/build.json','utf8')),seed=JSON.parse(fs.readFileSync('generated/live-seed.json','utf8'));
const database=createNeonStore(process.env.DATABASE_URL);
// Report the failing operation and a safe error code, never driver messages
// (which can contain connection details).
const store=Object.fromEntries(Object.entries(database).map(([operation,run])=>[operation,async(...args)=>{
  try{return await run(...args);}catch(error){
    const code=error?.cause?.code??error?.code;
    console.error('Database operation failed.',{operation,code:typeof code==='string'&&/^(?:[0-9A-Z]{5}|UND_ERR_[A-Z_]+|E[A-Z]+)$/.test(code)?code:'unclassified'});
    throw error;
  }
}]));
const service=createResultService({store,seedRows:seed.rows,seedVersion:seed.version,buildVersion:build.version,cronSecret:process.env.CRON_SECRET});
let stage='readiness',httpStatus=null,reason=null;
try{
  const status=await service.handle(new Request('https://sridevicharts.com/api/status'));
  httpStatus=status.status;
  if(status.status!==200)throw new Error('Readiness check failed');
  stage='authenticated-source-update';
  const update=await service.handle(new Request('https://sridevicharts.com/api/cron',{headers:{Authorization:`Bearer ${process.env.CRON_SECRET}`}}));
  httpStatus=update.status;const updateState=await update.json();
  if(!update.ok){reason=updateState.error==='Result persistence failed'?'database-persistence':updateState.sourceStatus==='unavailable'?'source-verification':'updater';throw new Error('Approved source update could not be verified');}
  if(updateState.skipped){reason='another-update-holds-lease';throw new Error('Update skipped; fresh verification required');}
  stage='saved-publication-readback';
  const live=await service.handle(new Request('https://sridevicharts.com/api/live?read_saved=1'));
  const state=await live.json(),saved=await store.readState();
  if(state.version!==saved?.version||state.sourceStatus!=='checked'||!state.checkedAt)throw new Error('Persisted source check did not verify');
  console.log({remoteDatabaseVerified:true,authenticatedUpdaterVerified:true,sourceCheck:state.sourceStatus,checkedAt:state.checkedAt,latestSavedDate:state.rows.at(-1)?.date,publicDeploymentAttempted:false});
}catch{console.error('Neon end-to-end check did not complete.',{stage,httpStatus,reason});console.error('Saved records were retained; no credentials were printed.');process.exitCode=1;}
