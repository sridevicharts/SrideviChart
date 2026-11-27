import fs from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { createNeonStore } from '../src/neon-store.mjs';
import { validateArchive } from '../src/core.mjs';
import { resultVersion } from '../src/result-service.mjs';
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is required. Set it privately; do not paste it into chat.');
const rows=validateArchive(JSON.parse(fs.readFileSync('data/sridevi-day.json','utf8')));
const schema=fs.readFileSync('migrations/001-results.sql','utf8');
// Split ordinary DDL while preserving the dollar-quoted PL/pgSQL body.
const boundary=schema.indexOf('CREATE OR REPLACE FUNCTION');
const ddl=schema.slice(0,boundary).split(';').map(s=>s.trim()).filter(Boolean);
const sql=neon(process.env.DATABASE_URL);
try {
  await sql.transaction([...ddl.map(text=>sql.query(text,[])),sql.query(schema.slice(boundary),[])]);
  const store=createNeonStore(process.env.DATABASE_URL);
  const state={rows:rows.slice(-9),version:resultVersion(rows),sourceStatus:'saved',checkedAt:null,error:null};
  await store.seed(rows,state);
  const saved=await store.readState();if(!saved?.version)throw new Error('Read-back failed');
  console.log(`PostgreSQL schema and non-overwriting seed verified. Seed records: ${rows.length}; latest saved date: ${saved.rows.at(-1)?.date}.`);
}catch(error){
  const knownCodes={ '42601':'schema-syntax','42501':'permissions','28P01':'authentication','3D000':'database-not-found','42P01':'table-missing','42703':'column-missing','23505':'duplicate-record' };
  const networkCodes=['ENOTFOUND','ECONNREFUSED','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT'];
  const network=error.sourceError?.cause?.code??error.sourceError?.code??error.cause?.code;
  console.error('Database initialization failed.',{category:knownCodes[error.code]??(networkCodes.includes(network)?'network-connectivity':'unclassified'),sqlState:Object.hasOwn(knownCodes,error.code)?error.code:null});
  console.error('No credentials were printed.');process.exitCode=1;
}
