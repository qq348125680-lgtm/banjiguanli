import test from 'node:test';
import assert from 'node:assert/strict';
import {isLoopbackSupabaseUrl,checkPilotEnvironment} from '../scripts/local-pilot-preflight.mjs';

const safe={
  VITE_SUPABASE_URL:'http://127.0.0.1:54321/',
  VITE_V7_CORE_PILOT:'true',
  VITE_ENABLE_WORKFLOW_WRITES:'false',
  VITE_V7_WRITE_GATE_ACKNOWLEDGED:'false',
  VITE_V7_ENABLE_CASE_WRITES:'false',
  VITE_V7_ENABLE_GUARDIAN_WRITES:'false'
};
test('local RC pilot allows a loopback Supabase URL only',()=>{
  for(const value of ['http://127.0.0.1:54321/','http://localhost:54321/','http://[::1]:54321/']) {
    assert.equal(isLoopbackSupabaseUrl(value),true,value);
  }
  for(const value of ['https://abc.supabase.co','http://192.168.1.4:54321/','http://127.0.0.1.evil.com:54321/',
    'http://localhost:54321/path','http://localhost/','file:///tmp/db',
    'http://user:pass@localhost:54321/','http://localhost:54321/?token=x','']) {
    assert.equal(isLoopbackSupabaseUrl(value),false,value);
  }
});
test('local RC pilot fails closed on missing or enabled write flags',()=>{
 assert.equal(checkPilotEnvironment(safe).ok,true);
 assert.equal(checkPilotEnvironment({...safe,VITE_ENABLE_WORKFLOW_WRITES:'true'}).ok,false);
 assert.equal(checkPilotEnvironment({...safe,VITE_V7_CORE_PILOT:'false'}).ok,false);
 assert.equal(checkPilotEnvironment({...safe,VITE_V7_ENABLE_CASE_WRITES:undefined}).ok,false);
 assert.equal(checkPilotEnvironment({...safe,VITE_SUPABASE_URL:'https://abc.supabase.co'}).ok,false);
 assert.equal(checkPilotEnvironment({...safe,SUPABASE_SERVICE_ROLE_KEY:'dummy'}).ok,false);
 assert.equal(checkPilotEnvironment({...safe,VITE_SUPABASE_SECRET_KEY:'dummy'}).ok,false);
});
