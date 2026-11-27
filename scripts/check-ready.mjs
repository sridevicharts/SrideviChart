import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

export function inspectSettings(env=process.env){
  let validDatabase=false;
  if(env.DATABASE_URL)try{const url=new URL(env.DATABASE_URL);validDatabase=['postgres:','postgresql:'].includes(url.protocol)&&Boolean(url.hostname&&url.username&&url.password)&&url.searchParams.get('sslmode')==='require';}catch{}
  return {databaseConfigured:Boolean(env.DATABASE_URL),databaseUrlValid:validDatabase,cronSecretValid:Boolean(env.CRON_SECRET?.length>=32),publicSiteCorrect:env.PUBLIC_SITE_URL==='https://sridevicharts.com'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const settings=inspectSettings(),missing=[];
  if(!settings.databaseUrlValid)missing.push('Add the NEW site\'s Neon connection string with sslmode=require privately as DATABASE_URL in .env.local.');
  if(!settings.cronSecretValid)missing.push('Run npm run setup:local to create a private CRON_SECRET; existing nonempty values are preserved.');
  if(!settings.publicSiteCorrect)missing.push('Set PUBLIC_SITE_URL=https://sridevicharts.com.');
  for(const file of ['vercel.json','migrations/001-results.sql','dist/robots.txt','dist/sitemap.xml','generated/build.json','generated/live-seed.json'])if(!fs.existsSync(file))missing.push(`Missing ${file}; run npm run build.`);
  if(process.argv.includes('--database')&&settings.databaseUrlValid){
    try{const {createNeonStore}=await import('../src/neon-store.mjs');const store=createNeonStore(process.env.DATABASE_URL),saved=await store.readState();if(!saved?.rows?.length||!saved.version||!await store.readControl())throw new Error();console.log('Read-only Neon check passed: schema and saved publication exist.');}
    catch{missing.push('Neon schema/seed could not be verified. Check private settings and run npm run db:setup for the correct new database.');}
  }
  console.log({settings,localCodePrepared:fs.existsSync('vercel.json'),externalDeploymentAttempted:false});
  if(missing.length){for(const item of missing)console.log('- '+item);process.exitCode=1;}
  else console.log('Private settings and local build are present. Hosted deployment, scheduler and public verification still require the approved Vercel setup.');
}
