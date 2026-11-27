import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {parseEnv} from 'node:util';
import {prepareLocalSettings} from '../scripts/prepare-env.mjs';
import {inspectSettings} from '../scripts/check-ready.mjs';

test('private setup generates a strong secret once and preserves existing settings',()=>{
  fs.mkdirSync('test-results',{recursive:true});const directory=fs.mkdtempSync(path.resolve('test-results/setup-'));
  const first=prepareLocalSettings(directory),file=path.join(directory,'.env.local'),original=fs.readFileSync(file,'utf8'),values=parseEnv(original);
  assert(first.cronSecretGenerated);assert.match(values.CRON_SECRET,/^[a-f0-9]{64}$/);assert.equal(values.DATABASE_URL,'');
  const second=prepareLocalSettings(directory);assert.equal(second.cronSecretGenerated,false);assert.equal(fs.readFileSync(file,'utf8'),original);
  fs.writeFileSync(file,original.replace('DATABASE_URL=','DATABASE_URL=postgresql://test:local-only@example.neon.tech/new-site?sslmode=require'));
  prepareLocalSettings(directory);assert.equal(parseEnv(fs.readFileSync(file,'utf8')).DATABASE_URL,'postgresql://test:local-only@example.neon.tech/new-site?sslmode=require');
  fs.unlinkSync(file);fs.rmdirSync(directory);
});
test('readiness validation does not return credentials and rejects incomplete connection settings',()=>{
  const value='postgresql://test:local-only@example.neon.tech/new-site?sslmode=require';
  const state=inspectSettings({DATABASE_URL:value,CRON_SECRET:'a'.repeat(64),PUBLIC_SITE_URL:'https://sridevicharts.com'});
  assert(Object.values(state).every(Boolean));assert(!JSON.stringify(state).includes('local-only'));
  assert.equal(inspectSettings({DATABASE_URL:'not-a-url'}).databaseUrlValid,false);assert.equal(inspectSettings({DATABASE_URL:'postgresql://test:pass@example.neon.tech/db'}).databaseUrlValid,false);
});
