// query(text, params) and transaction([{text,params}]) are deliberately small
// interfaces: production uses Neon's parameterized HTTP driver; local tests run
// the same SQL against PostgreSQL in PGlite.
export function createPostgresStore({query,transaction}) {
  return {
    async readState(){const rows=await query('SELECT body FROM live_state WHERE id=1');return rows[0]?.body??null;},
    async readControl(){const rows=await query('SELECT checked_at AS "checkedAt",next_check_ms AS "nextCheckMs" FROM refresh_control WHERE id=1');return rows[0]??null;},
    async readRecent(day){return (await query(`SELECT body FROM (
      SELECT body FROM results WHERE date >= $1::date - 3
      UNION ALL SELECT body FROM (SELECT body FROM results WHERE date < $1::date - 3 AND status='closed' ORDER BY date DESC LIMIT 1) baseline
      ) recent ORDER BY body->>'date'`,[day])).map(row=>row.body);},
    async readPublications(){return (await query('SELECT body FROM publications ORDER BY date')).map(row=>row.body);},
    async acquire(token,nowMs,leaseMs,force=false){return (await query('UPDATE refresh_control SET lease_token=$1,lease_until_ms=$2 WHERE id=1 AND lease_until_ms <= $3 AND (next_check_ms <= $3 OR $4::boolean) RETURNING id',[token,nowMs+leaseMs,nowMs,force])).length===1;},
    async publish({token,changes,state,checkedAt,nextCheckMs}){
      const rows=await query('SELECT publish_sridevi_results($1,$2::jsonb,$3::jsonb,$4,$5::bigint) AS published',[token,JSON.stringify(changes),state?JSON.stringify(state):null,checkedAt,nextCheckMs]);
      if(rows[0]?.published!==true)throw new Error('Publication lease lost');
    },
    async release(token,nextCheckMs){await query('UPDATE refresh_control SET lease_token=NULL,lease_until_ms=0,next_check_ms=$2 WHERE id=1 AND lease_token=$1',[token,nextCheckMs]);},
    async seed(rows,state){
      const commands=[];
      for(let i=0;i<rows.length;i+=200)commands.push({text:`INSERT INTO results(date,status,body) SELECT (item->>'date')::date,item->>'status',item FROM jsonb_array_elements($1::jsonb) item ON CONFLICT(date) DO NOTHING`,params:[JSON.stringify(rows.slice(i,i+200))]});
      commands.push({text:'INSERT INTO live_state(id,body) VALUES(1,$1::jsonb) ON CONFLICT(id) DO NOTHING',params:[JSON.stringify(state)]});
      await transaction(commands);
    }
  };
}
