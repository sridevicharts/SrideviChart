import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {parseEnv} from 'node:util';
import {fileURLToPath} from 'node:url';

export function prepareLocalSettings(directory=process.cwd()){
  const file=path.join(directory,'.env.local');
  let text=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';
  const values=parseEnv(text);let generated=false;
  function set(key,value){const pattern=new RegExp(`^${key}\\s*=.*$`,'m');if(pattern.test(text))text=text.replace(pattern,`${key}=${value}`);else text+=(text.endsWith('\n')||!text?'':'\n')+`${key}=${value}\n`;}
  if(!Object.hasOwn(values,'DATABASE_URL'))set('DATABASE_URL','');
  if(!values.CRON_SECRET){set('CRON_SECRET',randomBytes(32).toString('hex'));generated=true;}
  if(!Object.hasOwn(values,'PUBLIC_SITE_URL'))set('PUBLIC_SITE_URL','https://sridevicharts.com');
  fs.writeFileSync(file,text,{mode:0o600});
  const prepared=parseEnv(text);
  return {file:'.env.local',cronSecretGenerated:generated,cronSecretValid:Boolean(prepared.CRON_SECRET?.length>=32),databaseConfigured:Boolean(prepared.DATABASE_URL),existingValuesPreserved:true};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  console.log(prepareLocalSettings());
  console.log('Private settings saved locally; no secret value was printed. Add only the new site\'s Neon connection string as DATABASE_URL, then run npm run db:setup.');
}
