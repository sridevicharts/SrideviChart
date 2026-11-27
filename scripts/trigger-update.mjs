const base=process.env.PUBLIC_SITE_URL,secret=process.env.CRON_SECRET;
if(base!=='https://sridevicharts.com')throw new Error('PUBLIC_SITE_URL must be exactly https://sridevicharts.com.');
if(!secret||secret.length<32)throw new Error('A private CRON_SECRET of at least 32 characters is required.');
try{
  const response=await fetch(`${base}/api/cron`,{headers:{Authorization:`Bearer ${secret}`},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});
  if(!response.ok)throw new Error(`HTTP ${response.status}`);
  const data=await response.json();
  console.log({completed:true,skipped:data.skipped===true,changedRecords:Number.isInteger(data.changed)?data.changed:null,sourceStatus:['checked','unavailable'].includes(data.sourceStatus)?data.sourceStatus:null,version:typeof data.version==='string'&&/^[a-f0-9]{16}$/.test(data.version)?data.version:null});
}catch{console.error('The approved production result check could not be verified. Check deployment, private CRON_SECRET and runtime logs. No secret values were printed.');process.exitCode=1;}
