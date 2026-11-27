import fs from 'node:fs';
import crypto from 'node:crypto';
import { build } from 'esbuild';
import { FIRST, todayIST, validateArchive, signature } from '../src/core.mjs';
import { home, document, pages } from '../src/render.mjs';
const rows=validateArchive(JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8').replace(/^\uFEFF/,''))).sort((a,b)=>a.date.localeCompare(b.date));
const dataVersion=crypto.createHash('sha256').update(rows.map(signature).join('|')).digest('hex').slice(0,16);
const sourceFiles=[];for(const root of ['src','api','public','data','migrations'])for(const name of fs.readdirSync(root).sort())if(fs.statSync(root+'/'+name).isFile())sourceFiles.push(root+'/'+name);
sourceFiles.push('vercel.json','package.json','package-lock.json','scripts/build.mjs');
const buildHash=crypto.createHash('sha256');for(const file of sourceFiles.sort())buildHash.update(file).update(fs.readFileSync(file));
const version=buildHash.digest('hex').slice(0,16);
const out='dist'; fs.mkdirSync(`${out}/chart-data`,{recursive:true});
for(const file of ['dist/_headers','dist/_redirects','dist/core.mjs','dist/render.mjs','generated/seed.sql'])if(fs.existsSync(file))fs.unlinkSync(file);
const write=(path,text)=>{ fs.mkdirSync(`${out}/${path.split('/').slice(0,-1).join('/')}`,{recursive:true}); fs.writeFileSync(`${out}/${path}`,text); };
const manifest={},year=Number(todayIST().slice(0,4));
for(let y=2018;y<=year+1;y++) {
  const body=JSON.stringify({year:y,rows:rows.filter(r=>r.date.startsWith(String(y)) || (r.date>=`${y-1}-12-26` && r.date<=`${y+1}-01-06`))});
  const hash=crypto.createHash('sha256').update(body).digest('hex').slice(0,16),url=`/chart-data/${y}-${hash}.json`; manifest[y]=url; write(url.slice(1),body);
}
// The next-year asset is prebuilt for rollover, but not shown as available history.
const visible=Object.fromEntries(Object.entries(manifest).filter(([y])=>Number(y)<=year));
write('index.html',home(rows,visible,dataVersion));
for(const [slug,[title,description,content]] of Object.entries(pages)) write(`${slug}/index.html`,document({title:`${title} | Sridevi Charts`,description,path:`/${slug}/`,body:`<main id="main" class="sc-in legal sc-sec"><p class="sc-kick">Sridevi Charts / Information</p><h1 class="sc-h2">${title}</h1><article>${content}</article></main>`}));
write('404.html',document({title:'Page not found | Sridevi Charts',description:'This address does not match a page in the Sridevi Charts archive.',path:'/404/',noindex:true,body:'<main id="main" class="sc-in legal sc-sec"><p class="sc-kick">404 / Page not found</p><h1 class="sc-h2">Off the chart.</h1><p>This address is not in the archive.</p><p><a href="/">Return to the Sridevi Chart</a></p></main>'}));
for(const file of fs.readdirSync('public')) if(fs.statSync(`public/${file}`).isFile()) fs.copyFileSync(`public/${file}`,`${out}/${file}`);
if(fs.existsSync('public/favicons.ico'))fs.copyFileSync('public/favicons.ico',`${out}/favicon.ico`);
fs.copyFileSync('public/icons.svg',`${out}/favicon.svg`);
write('style.css',fs.readFileSync('public/style.css','utf8')+'\n'+fs.readFileSync('public/extra.css','utf8'));
await build({entryPoints:['src/client.mjs'],bundle:true,minify:true,format:'esm',outfile:'dist/client.mjs',target:'es2022'});
write('robots.txt','User-agent: *\nAllow: /\nAllow: /api/live\nAllow: /api/archive\nDisallow: /api/\nSitemap: https://sridevicharts.com/sitemap.xml\n');
write('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['',...Object.keys(pages)].map(p=>`<url><loc>https://sridevicharts.com/${p ? p+'/' : ''}</loc></url>`).join('')}</urlset>`);
const payload={rows:rows.slice(-9),version:dataVersion,sourceStatus:'saved',checkedAt:null,error:null};
fs.mkdirSync('generated',{recursive:true});
fs.writeFileSync('generated/live-seed.json',JSON.stringify(payload));
fs.writeFileSync('generated/build.json',JSON.stringify({version,dataVersion,latest:rows.at(-1).date,manifest},null,2));
const sizes={records:rows.length,first:rows[0].date,latest:rows.at(-1).date,version,htmlBytes:fs.statSync('dist/index.html').size,jsBytes:fs.statSync('dist/client.mjs').size,liveBytes:Buffer.byteLength(JSON.stringify(payload)),archiveBytes:Object.values(manifest).reduce((n,p)=>n+fs.statSync('dist'+p).size,0)};
fs.writeFileSync('generated/measurements.json',JSON.stringify(sizes,null,2)); console.log(sizes);
