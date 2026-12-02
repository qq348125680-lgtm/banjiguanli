import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateLocalReadOnlyConfig} from '../scripts/local-pilot-readonly-check.mjs';

const safe={
 V7_LOCAL_MODE:'SYNTHETIC_READ_ONLY',
 VITE_SUPABASE_URL:'http://127.0.0.1:54321/',
 V7_LOCAL_PUBLISHABLE_KEY:'sb_publishable_local_test_not_a_real_key',
 VITE_V7_CORE_PILOT:'true',
 VITE_ENABLE_WORKFLOW_WRITES:'false',
 VITE_V7_WRITE_GATE_ACKNOWLEDGED:'false',
 VITE_V7_ENABLE_CASE_WRITES:'false',
 VITE_V7_ENABLE_GUARDIAN_WRITES:'false',
 V7_LOCAL_CLASS_A_ID:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 V7_LOCAL_CLASS_B_ID:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
 ...Object.fromEntries(['OWNER','CADRE','OUTSIDER','REVOKED'].flatMap((r,i)=>[
  ['V7_LOCAL_'+r+'_EMAIL',r.toLowerCase()+'@synthetic.test'],
  ['V7_LOCAL_'+r+'_PASSWORD','fake-only-pass-'+i]
 ]))
};
test('local read-only Auth config accepts explicit synthetic local-only values',()=>{
 const c=validateLocalReadOnlyConfig(safe);
 assert.equal(c.accounts.length,4);
 assert.equal(c.url,safe.VITE_SUPABASE_URL);
});
test('local read-only rejects remote, dangerous keys, disabled core and identity collision',()=>{
 const rejects=[
  {VITE_SUPABASE_URL:'https://different.supabase.co/'},
  {V7_LOCAL_MODE:'PRODUCTION'},
  {V7_LOCAL_PUBLISHABLE_KEY:'sb_secret_this_is_forbidden'},
  {V7_LOCAL_PUBLISHABLE_KEY:'service_role'},
  {V7_LOCAL_PUBLISHABLE_KEY:''},
  {VITE_ENABLE_WORKFLOW_WRITES:'true'},
  {VITE_V7_ENABLE_CASE_WRITES:'true'},
  {V7_LOCAL_CLASS_B_ID:safe.V7_LOCAL_CLASS_A_ID},
  {V7_LOCAL_REVOKED_EMAIL:safe.V7_LOCAL_OWNER_EMAIL},
  {V7_LOCAL_CADRE_PASSWORD:''}
 ];
 for(const change of rejects)assert.throws(()=>validateLocalReadOnlyConfig({...safe,...change}),undefined,JSON.stringify(Object.keys(change)));
});
test('local read-only runner contains no write, admin or auto-creation operations',()=>{
 const src=readFileSync(new URL('../scripts/local-pilot-readonly-check.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(src,/\.((?:insert|update|upsert|delete|createUser|deleteUser|inviteUserByEmail|rpc\('v7_review_attendance'))\s*\(/);
 assert.match(src,/assertDisabledDelegationFixture/);
 assert.match(src,/assertOwnerActiveStudents/);
 assert.match(src,/assertOwnedSubmissionRows/);
 assert.match(src,/scope:'local'/);
});
