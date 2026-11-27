import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base='http://127.0.0.1:4173',canonical='https://sridevicharts.com';
const paths=['/','/about/','/contact/','/privacy-policy/','/disclaimer/','/terms-and-conditions/'];
const report={checkedAt:new Date().toISOString(),pages:[],checks:[],warnings:[],production:{databaseInProcess:Boolean(process.env.DATABASE_URL),cronSecretInProcess:Boolean(process.env.CRON_SECRET),localSettingsFile:fs.existsSync('.env.local'),vercelProjectLinked:fs.existsSync('.vercel/project.json')},errors:[]};
const browser=await chromium.launch({...(process.env.CI?{}:{channel:'chrome'}),headless:true});
const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:1280,height:900}});
const page=await context.newPage();const titles=new Set(),descriptions=new Set(),links=new Set();
try{
  for(const path of paths){
    const response=await page.goto(base+path);assert.equal(response.status(),200,`${path} status`);
    const title=await page.title(),description=await page.locator('meta[name=description]').getAttribute('content');
    assert(title&&description);assert(!titles.has(title));assert(!descriptions.has(description));titles.add(title);descriptions.add(description);
    assert.equal(await page.locator('html').getAttribute('lang'),'en');assert.equal(await page.locator('h1').count(),1);
    assert.equal(await page.locator('link[rel=canonical]').count(),1);assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),canonical+path);
    assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'),canonical+path);
    for(const [selector,value]of [['meta[property="og:title"]',title],['meta[property="og:description"]',description],['meta[name="twitter:title"]',title],['meta[name="twitter:description"]',description]])assert.equal(await page.locator(selector).getAttribute('content'),value);
    const robotsTag=page.locator('meta[name=robots]'),robots=await robotsTag.count()?await robotsTag.getAttribute('content'):null;assert(!/noindex/i.test(robots??''));
    const schemas=JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());assert.equal(schemas[0].url,canonical+path);
    assert.equal(schemas[0]['@type'],path==='/about/'?'AboutPage':path==='/contact/'?'ContactPage':'WebPage');
    if(path==='/'){
      assert(schemas.some(s=>s['@type']==='WebSite'));const faq=schemas.find(s=>s['@type']==='FAQPage');const text=await page.locator('main').textContent();
      assert.equal(faq.mainEntity.length,await page.locator('details').count());
      for(const q of faq.mainEntity){assert(text.includes(q.name));assert(text.includes(q.acceptedAnswer.text));}
      assert.equal(await page.locator('#panel table').count(),1);assert.equal(await page.locator('#jodi table').count(),1);
      assert((await page.locator('#panel tbody tr').count())>0,'Current chart must exist without JavaScript');
    }
    const levels=await page.locator('main h1,main h2,main h3').evaluateAll(nodes=>nodes.map(n=>Number(n.tagName[1])));for(let i=1;i<levels.length;i++)assert(levels[i]<=levels[i-1]+1,`${path} heading jump`);
    for(const href of await page.locator('a[href]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))))if(href.startsWith('/'))links.add(new URL(href,base).pathname);
    for(const image of await page.locator('img').evaluateAll(nodes=>nodes.map(n=>({src:n.getAttribute('src'),alt:n.getAttribute('alt')})))){assert(image.alt);links.add(image.src);}
    report.pages.push({path,status:response.status(),title,titleCharacters:title.length,descriptionCharacters:description.length,canonical:canonical+path,headingLevels:levels,structuredData:schemas.map(s=>s['@type'])});
  }
  const robotsResponse=await context.request.get(base+'/robots.txt'),robots=await robotsResponse.text();assert.equal(robotsResponse.status(),200);assert(robotsResponse.headers()['content-type'].includes('text/plain'));
  assert(robots.includes('Allow: /api/live'));assert(robots.includes('Allow: /api/archive'));assert(robots.includes('Disallow: /api/'));assert(robots.includes(`Sitemap: ${canonical}/sitemap.xml`));assert(!robots.includes('Disallow: /\n'));
  const sitemapResponse=await context.request.get(base+'/sitemap.xml');assert.equal(sitemapResponse.status(),200);const xml=await sitemapResponse.text();
  const urls=await page.evaluate(xml=>{const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.querySelector('parsererror'))throw new Error('Invalid sitemap XML');return [...doc.querySelectorAll('loc')].map(n=>n.textContent);},xml);
  assert.deepEqual([...urls].sort(),paths.map(p=>canonical+p).sort());assert.equal(new Set(urls).size,6);
  for(const link of links){const response=await context.request.get(base+link);assert(response.status()<400,`Broken internal link/asset: ${link}`);}
  for(const asset of ['/icons.svg','/favicon.ico','/favicon.svg','/apple-touch-icon.png','/icons-192.png','/icons-512.png','/social.png','/site.webmanifest','/navigation.mjs','/client.mjs','/style.css']){const response=await context.request.get(base+asset);assert.equal(response.status(),200,asset);}
  const notFound=await page.goto(base+'/audit-route-that-does-not-exist/');assert.equal(notFound.status(),404);assert((await page.locator('meta[name=robots]').getAttribute('content')).includes('noindex'));assert.equal(await page.locator('link[rel=canonical]').count(),0);
  const config=JSON.parse(fs.readFileSync('vercel.json','utf8'));assert(config.redirects.some(r=>r.source==='/index.html'&&r.permanent));assert(config.redirects.some(r=>r.source.includes('/index.html')&&r.source.includes(':page')));assert(config.redirects.some(r=>r.has?.some(h=>h.type==='host'&&h.value==='www.sridevicharts.com')));assert(!config.rewrites.some(r=>r.destination==='/index.html'));
  report.checks.push('Six indexable pages have unique metadata, self canonicals and matching social metadata','One H1 per page and ordered headings','Current charts, articles and FAQ content render without JavaScript','Structured data matches visible content','robots.txt permits public rendering data and blocks administrative API routes','Sitemap XML contains exactly six canonical HTTPS non-www pages','All discovered internal links and supplied assets respond successfully','Unknown route returns HTTP 404 and noindex','Canonical redirects and no-SPA-fallback verified in Vercel configuration');
  const liveContext=await browser.newContext({viewport:{width:390,height:844}}),mobile=await liveContext.newPage(),browserErrors=[];mobile.on('pageerror',e=>browserErrors.push(e.message));mobile.on('console',m=>{if(m.type()==='error')browserErrors.push(m.text());});await mobile.goto(base);await mobile.waitForFunction(()=>!document.querySelector('#refresh-result').disabled);
  for(const width of [320,390,760]){await mobile.setViewportSize({width,height:844});assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px body overflow`);}
  await mobile.setViewportSize({width:390,height:844});assert.equal(await mobile.locator('h1').evaluate(e=>getComputedStyle(e).textAlign),'center');
  const menu=mobile.locator('.menu-toggle');await menu.click();assert(await mobile.locator('#main-nav').isVisible());await mobile.keyboard.press('Escape');assert.equal(await mobile.locator('#main-nav').isVisible(),false);assert.deepEqual(browserErrors,[]);
  const api=await liveContext.request.get(base+'/api/live?read_saved=1');assert.equal(api.headers()['x-robots-tag'],'noindex');const state=await(await liveContext.request.get(base+'/api/status')).json();assert.equal(state.build,JSON.parse(fs.readFileSync('generated/build.json','utf8')).version);report.localAutomation={mode:state.automation,lastAutomaticTick:state.lastAutomaticTick,storage:state.storage};
  report.checks.push('Mobile 320/390/760px has no body overflow; menu and centered H1 work','No JavaScript exceptions or CSP/browser console errors on normal homepage load','Public JSON response is noindex');
  report.warnings.push('Production database/cron settings, deployed Vercel routes/cache, DNS/HTTPS and Search Console submission still require verification','FAQPage markup describes visible FAQs; it does not promise a Google FAQ rich result','33 unresolved historical gaps remain; corroborating sources do not guarantee perfect accuracy','7,000 daily visits are not certified to fit Vercel Hobby/Neon Free quotas');
}catch(error){report.errors.push(error.message);process.exitCode=1;}
finally{await browser.close();fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync('test-results/launch-audit.json',JSON.stringify(report,null,2));}
console.log(JSON.stringify({pages:report.pages.length,checksPassed:report.checks.length,errors:report.errors,localAutomation:report.localAutomation,production:report.production,warnings:report.warnings},null,2));
