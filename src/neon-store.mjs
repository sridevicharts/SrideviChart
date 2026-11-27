import { neon } from '@neondatabase/serverless';
import { createPostgresStore } from './postgres-store.mjs';
export function createNeonStore(connectionString) {
  const sql=neon(connectionString);
  // A fresh timeout for every query: never reuse an already-aborted signal.
  const query=(text,params=[])=>sql.query(text,params,{fetchOptions:{signal:AbortSignal.timeout(15000)}});
  const transaction=commands=>sql.transaction(commands.map(c=>sql.query(c.text,c.params)),{fetchOptions:{signal:AbortSignal.timeout(30000)}});
  return createPostgresStore({query,transaction});
}
