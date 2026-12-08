import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {summarizeReleasePhases,RELEASE_REQUIRED_IDS,REAL_ACCOUNT_PILOT_IDS} from '../src/lib/release-phases.mjs';

const manifest=JSON.parse(readFileSync(new URL('../release-readiness.json',import.meta.url),'utf8'));
const root=fileURLToPath(new URL('..',import.meta.url));
const gate=(flag)=>spawnSync(process.execPath,['scripts/release-gate.mjs',flag],{cwd:root,encoding:'utf8'});

test('RC checklist distinguishes technical CI from real Supabase pilot and official production',()=>{
 const s=summarizeReleasePhases(manifest);
 assert.equal(s.total,10);
 assert.equal(s.passedCount,3);
 assert.equal(s.technicalBaseline,true);
 assert.equal(s.realAccountPilotEligible,false);
 assert.equal(s.evidenceLedgerComplete,false);
 assert.equal(s.productionAutomaticallyAuthorized,false);
 assert.equal(s.remaining.length,7);
 assert.equal(s.nextDependency.id,'supabase_staging');
 assert.equal(new Set(RELEASE_REQUIRED_IDS).size,10);
 assert.equal(REAL_ACCOUNT_PILOT_IDS.includes('formal_deployment'),false);
});
test('both pilot and production release commands must fail closed for this test branch',()=>{
 const pilot=gate('--require-pilot');
 assert.equal(pilot.status,1);
 assert.match(pilot.stderr,/PILOT BLOCKED/);
 const production=gate('--require-ready');
 assert.equal(production.status,1);
 assert.match(production.stderr,/RELEASE BLOCKED/);
 const status=gate('--status');
 assert.equal(status.status,0);
 assert.match(status.stdout,/下一项关键依赖/);
 assert.match(status.stdout,/技术/);
});
test('machine-readable status accurately identifies real blockers without authorization claims',()=>{
 const r=gate('--json');
 assert.equal(r.status,0,r.stderr);
 const j=JSON.parse(r.stdout);
 assert.equal(j.passedCount,3);
 assert.equal(j.asOf,manifest.as_of);
 assert.equal(j.technicalBaseline,true);
 assert.equal(j.realAccountPilotEligible,false);
 assert.equal(j.productionAutomaticallyAuthorized,false);
 assert.equal(j.remaining.length,7);
 assert.equal(j.nextDependency.id,'supabase_staging');
});
test('a complete ledger still requires human release approval; malformed ledgers never pass',()=>{
 const complete={schema_version:1,requirements:RELEASE_REQUIRED_IDS.map(id=>({
  id,status:'passed',name:id,evidence:['https://github.com/example/repo/actions/runs/1']
 }))};
 const s=summarizeReleasePhases(complete);
 assert.equal(s.realAccountPilotEligible,true);
 assert.equal(s.evidenceLedgerComplete,true);
 assert.equal(s.productionAutomaticallyAuthorized,false);
 assert.equal(s.nextDependency,null);
 const duplicate={...complete,requirements:[...complete.requirements,complete.requirements[0]]};
 assert.throws(()=>summarizeReleasePhases(duplicate),/重复|不合法/);
 const missing={...complete,requirements:complete.requirements.slice(1)};
 assert.throws(()=>summarizeReleasePhases(missing),/缺少/);
});
