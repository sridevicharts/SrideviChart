import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const entries=['live','archive','status','cron'].map(name=>`api/${name}.js`);
await build({entryPoints:entries,outdir:'test-results/vercel-functions',bundle:true,packages:'external',platform:'node',target:'node22',format:'esm'});
const original=process.env.DATABASE_URL;delete process.env.DATABASE_URL;
const result=[];
try {
  for(const name of ['live','archive','status','cron']){
    const file=path.resolve(`test-results/vercel-functions/${name}.js`);
    const {default:handler}=await import(pathToFileURL(file).href);
    let body;const headers={},response={setHeader:(k,v)=>{headers[k]=v;},end:s=>{body=JSON.parse(s);}};
    await handler({url:`/api/${name}`,method:'GET',headers:{}},response);
    assert.equal(response.statusCode,name==='status'?503:name==='cron'?401:200);
    if(name==='live')assert.equal(body.storage,'unconfigured');
    result.push({endpoint:`/api/${name}`,bundleBytes:fs.statSync(file).size,statusWithoutSettings:response.statusCode});
  }
}finally{if(original===undefined)delete process.env.DATABASE_URL;else process.env.DATABASE_URL=original;}
fs.writeFileSync('test-results/vercel-bundles.json',JSON.stringify(result,null,2));
console.log('All four Node 22-targeted API bundles compile and run. Missing database/cron settings fail safely; no external database was contacted.');
console.log(result);
