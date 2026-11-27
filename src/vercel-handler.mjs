import snapshot from '../generated/live-seed.json' with { type:'json' };
import build from '../generated/build.json' with { type:'json' };
import { createNeonStore } from './neon-store.mjs';
import { createResultService } from './result-service.mjs';
let service;
function application(){
  service??=createResultService({store:process.env.DATABASE_URL?createNeonStore(process.env.DATABASE_URL):null,seedRows:snapshot.rows,seedVersion:snapshot.version,buildVersion:build.version,cronSecret:process.env.CRON_SECRET});
  return service;
}
export default async function handler(req,res){
  try {
    // Never trust Host when constructing canonical redirects or database URLs.
    const request=new Request(new URL(req.url,'https://sridevicharts.com'),{method:req.method,headers:req.headers});
    const response=await application().handle(request);
    for(const [key,value]of response.headers)res.setHeader(key,value);
    res.statusCode=response.status;res.end(await response.text());
  }catch{res.statusCode=503;res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex');res.setHeader('Content-Type','application/json');res.end(JSON.stringify({error:'Result service unavailable'}));}
}
