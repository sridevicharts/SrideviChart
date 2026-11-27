import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { todayIST } from '../src/core.mjs';
const runtimeMode=process.argv.includes('--runtime');
const automaticMode=process.argv.includes('--auto');
const localAutomation=automaticMode?await(await import('./local-automation.mjs')).startLocalAutomation():null;
const runtimeHandler=runtimeMode?(await import('../src/vercel-handler.mjs')).default:null;
const headers={ 'X-Content-Type-Options':'nosniff', 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" };
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'), name=decodeURIComponent(url.pathname);
  const rows=JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8')),build=JSON.parse(fs.readFileSync('generated/build.json','utf8'));
  if(name.startsWith('/api/')){
    if(localAutomation){const response=await localAutomation.handle(new Request(new URL(req.url,'http://127.0.0.1:4173'),{method:req.method,headers:req.headers}));res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;}
    if(runtimeHandler){await runtimeHandler(req,res);return;}
    if(!['/api/live','/api/status','/api/archive'].includes(name)){res.writeHead(503,{'Content-Type':'application/json',...headers});res.end(JSON.stringify({error:'Snapshot preview: runtime automation is inactive'}));return;}
    res.writeHead(name==='/api/status'?503:200,{'Content-Type':'application/json','X-Robots-Tag':'noindex',...headers});
    res.end(JSON.stringify(name==='/api/status' ? {build:build.version,version:build.dataVersion,latest:rows.at(-1).date,storage:'local-snapshot',automation:'inactive',preview:true} : name==='/api/archive' ? {rows:[],preview:true} : {rows:rows.slice(-9),date:todayIST(),version:build.dataVersion,sourceStatus:'saved',checkedAt:null,preview:true}));return;
  }
  const root=path.resolve('dist');let target=path.resolve(root,'.'+name);
  if(target!==root && !target.startsWith(root+path.sep)) { res.writeHead(400);res.end();return; }
  if(fs.existsSync(target) && fs.statSync(target).isDirectory()) { if(!name.endsWith('/')) {res.writeHead(301,{Location:name+'/'});res.end();return;} target=path.join(target,'index.html'); }
  const found=fs.existsSync(target) && fs.statSync(target).isFile();
  if(!found) target=path.join(root,'404.html');
  const types={'.html':'text/html; charset=utf-8','.css':'text/css','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.txt':'text/plain','.xml':'application/xml','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
  res.writeHead(found?200:404,{...headers,'Content-Type':types[path.extname(target)]??'application/octet-stream',...(!found?{'X-Robots-Tag':'noindex'}:{})}); fs.createReadStream(target).pipe(res);
}).listen(4173,'127.0.0.1',()=>console.log(`Local preview: http://127.0.0.1:4173 (${automaticMode?'automatic source fetching ACTIVE locally; durable local PostgreSQL':runtimeMode?'Vercel handler; requires privately configured Neon database':'saved snapshot; automation inactive'})`));
if(localAutomation){
  const stop=()=>{server.close();localAutomation.close().then(()=>process.exit(0),()=>process.exit(1));};
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
