import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const script=readFileSync(new URL('../scripts/staging-readonly-check.mjs',import.meta.url),'utf8');
const guard=readFileSync(new URL('../src/lib/staging-target-guard.mjs',import.meta.url),'utf8');
const yml=readFileSync(new URL('../.github/workflows/staging-readonly-acceptance.yml',import.meta.url),'utf8');

test('staging job must use an explicit excluded-project list before connecting',()=>{
 assert.match(script,/excludedRefs:env\.V7_STAGING_EXCLUDED_REFS/);
 assert.match(guard,/if\(typeof config\.excludedRefs/);
 assert.match(guard,/exclusions\.includes\(projectRef\)/);
 assert.match(yml,/V7_STAGING_EXCLUDED_REFS:\s*\$\{\{ secrets\.V7_STAGING_EXCLUDED_REFS \}\}/);
 assert.match(guard,/knownProductionRef/);
});
test('must positively prove B-class synthetic fixtures before cross-class denial',()=>{
 const idx=script.indexOf('assertOwnerActiveStudents(bDirect,config.otherClassId)');
 const idxDeny=script.indexOf("assertRestrictedRead(ownerToB,'A 班班主任读取 B 班学生')");
 assert.ok(idx>0&&idxDeny>idx,'缺少独立 B 班正向样本或者验证顺序错误');
 assert.match(script,/outsiderClasses\.owned\.some\(c=>c\.id===config\.otherClassId\)/);
});
test('read-only staging covers all six class business categories and non-owner rejection',()=>{
 assert.match(script,/classSemesterCountsForOwner\(cid,startOn,through\)/);
 assert.match(script,/verifySemesterBusinessCounts\(raw,scope\)/);
 assert.match(script,/SEMESTER_BUSINESS_KINDS/);
 assert.match(script,/assert\.rejects\(\(\)=>cadreReader\.classSemesterCountsForOwner/);
 assert.match(script,/assert\.rejects\(\(\)=>ownerReader\.classSemesterCountsForOwner\(config\.otherClassId/);
});
test('staging is incapable of running a mutation or an auto-launch on test branch push',()=>{
 assert.doesNotMatch(script,/\.insert\(|\.upsert\(|\.update\(|\.delete\(|\.remove\(|v7_review_attendance/);
 assert.match(yml,/workflow_dispatch:/);
 assert.match(yml,/v7-staging-check-\*/);
 assert.doesNotMatch(yml,/\n\s+branches:/);
 assert.match(script,/PARTIAL ACCEPTANCE PASS/);
});

test('all six categories are directly tested with RLS using nonempty A/B fixtures',()=>{
 assert.match(script,/assertPositiveBusinessFixtures\(checked,who\+'班',SEMESTER_BUSINESS_KINDS\)/);
 assert.match(script,/const directNegative=/);
 assert.match(script,/\['A 班班主任读取 B 班',owner,bDirect\.data/);
 assert.match(script,/\['B 班班主任读取 A 班',outsider,ownerDirectStudents\.data/);
 assert.match(script,/\['匿名账号读取 A 班',anon,ownerDirectStudents\.data/);
 assert.match(script,/assertRestrictedExactCount\(await q,label\+' \/ '\+kind\)/);
});

test('four independent logins include a previously enabled now-disabled cadre, all without writes',()=>{
 assert.match(script,/\['revoked',env\.V7_STAGING_REVOKED_EMAIL,env\.V7_STAGING_REVOKED_PASSWORD\]/);
 assert.match(script,/new Set\(ids\)\.size,4/);
 assert.match(yml,/V7_STAGING_REVOKED_EMAIL:\s*\$\{\{ secrets\.V7_STAGING_REVOKED_EMAIL \}\}/);
 assert.match(yml,/V7_STAGING_REVOKED_PASSWORD:\s*\$\{\{ secrets\.V7_STAGING_REVOKED_PASSWORD \}\}/);
 const fixture=script.indexOf('assertDisabledDelegationFixture(disabledRows,config.classId,ids[3])');
 const rpc=script.indexOf("revoked.rpc('v7_cadre_roster'");
 const direct=script.indexOf("assertRestrictedRead(revokedDirectStudents,'已停用干部直接读取 A 班学生')");
 assert.ok(fixture>0&&rpc>fixture&&direct>rpc,'没有在真实停用授权样本之后核对服务端访问');
 assert.match(script,/String\(blockedRoster\.error\?\.code\),'42501'/);
 assert.match(script,/\['已停用干部读取 A 班',revoked,ownerDirectStudents\.data/);
 assert.match(script,/revokedReader\.classSemesterCountsForOwner\(config\.classId,startOn,through\)/);
 assert.doesNotMatch(script,/\.insert\(|\.upsert\(|\.update\(|\.delete\(|\.remove\(/);
});
