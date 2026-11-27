import {neon} from '@neondatabase/serverless';
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is missing.');
const sql=neon(process.env.DATABASE_URL);
try{
  const rows=await sql.query('SELECT 1 AS ok',[],{fetchOptions:{signal:AbortSignal.timeout(15000)}});
  console.log({connectionVerified:rows[0]?.ok===1});
  const tables=await sql.query("SELECT to_regclass('public.results') IS NOT NULL AS results_present,to_regclass('public.live_state') IS NOT NULL AS state_present,to_regclass('public.refresh_control') IS NOT NULL AS control_present",[],{fetchOptions:{signal:AbortSignal.timeout(15000)}});
  console.log(tables[0]);
}catch(error){
  const known={'28P01':'authentication','3D000':'database-not-found','42501':'permissions','42601':'syntax','42P01':'table-missing'};
  const code=error.sourceError?.cause?.code??error.sourceError?.code??error.cause?.code;
  const network=['ENOTFOUND','ECONNREFUSED','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'];
  const message=String(error.message??'');
  const category=known[error.code]??(network.includes(code)?'network-connectivity':/password|authentication/i.test(message)?'authentication':/endpoint.*(not found|disabled|invalid)/i.test(message)?'endpoint-unavailable':/certificate|TLS|SSL/i.test(message)?'tls':/connect|fetch|network/i.test(message)?'network-or-provider':'unclassified');
  console.log({connectionVerified:false,category,networkCode:network.includes(code)?code:null,sqlState:Object.hasOwn(known,error.code)?error.code:null});process.exitCode=1;
}
