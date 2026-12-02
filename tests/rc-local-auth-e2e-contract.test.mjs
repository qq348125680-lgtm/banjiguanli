import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseLocalStatus,checkLocalStatus} from '../scripts/local-supabase-rc-e2e.mjs';

const local='http://127.0.0.1:54321';
test('ephemeral CLI status parser reads only explicit local environment values',()=>{
 const status=parseLocalStatus('API_URL="'+local+'"\nANON_KEY="fake-public"\nSERVICE_ROLE_KEY=fake-admin\n');
 assert.equal(status.API_URL,local);
 assert.equal(status.ANON_KEY,'fake-public');
 assert.equal(status.SERVICE_ROLE_KEY,'fake-admin');
 assert.equal(checkLocalStatus(status).url,local);
});
test('ephemeral Supabase e2e refuses all cloud and non-loopback endpoints',()=>{
 for(const url of ['https://project.supabase.co','http://10.0.0.5:54321',
  'http://localhost.evil.com:54321/','http://127.0.0.1:54321/anything','http://localhost/']){
  assert.throws(()=>checkLocalStatus({API_URL:url,ANON_KEY:'public',SERVICE_ROLE_KEY:'admin'}),undefined,url);
 }
 assert.throws(()=>checkLocalStatus({API_URL:local,ANON_KEY:'same',SERVICE_ROLE_KEY:'same'}));
 assert.throws(()=>checkLocalStatus({API_URL:local,ANON_KEY:'public'}));
});
test('ephemeral drill uses Supabase CLI-generated migrations and never invokes cloud mutations',()=>{
 const script=readFileSync(new URL('../scripts/local-supabase-rc-e2e.mjs',import.meta.url),'utf8');
 const schema=readFileSync(new URL('../tests/local-supabase/real-auth-schema.sql',import.meta.url),'utf8');
 assert.match(script,/mkdtempSync/);
 assert.match(script,/\['migration','new',label\]/);
 assert.match(script,/\['stop','--no-backup'\]/);
 assert.match(script,/runLocalReadOnlyAcceptance\(config\)/);
 assert.match(script,/businessTransactionSmoke\(status,accounts\)/);
 assert.match(script,/auth\.admin\.createUser/);
 assert.doesNotMatch(script,/\['(?:link|login|db','push|db','pull|projects|remote)'.*\]/);
 assert.doesNotMatch(schema,/create (?:or replace )?function auth\.uid\s*\(/i);
 assert.doesNotMatch(schema,/create role authenticated|create role anon/i);
 assert.match(schema,/alter table public\.cadre_submissions enable row level security/);
 assert.match(schema,/create policy submissions_cadre_insert/);
});
