import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const migration=readFileSync(new URL('../sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql',import.meta.url),'utf8');
const workflow=readFileSync(new URL('../.github/workflows/alpha47-postgres-contract.yml',import.meta.url),'utf8');
const race=readFileSync(new URL('./postgres/approve-submit-overlap.sh',import.meta.url),'utf8');
test('cadre trigger and approval RPC acquire identical transaction-level student/date lock',()=>{
 const locks=[...migration.matchAll(/pg_catalog\.pg_advisory_xact_lock\(\s*pg_catalog\.hashtextextended\(([^)]*)\)\s*\)/g)];
 assert.equal(locks.length,2,'both competing write paths must acquire a lock');
 assert.match(locks[0][1],/new\.student_id::text \|\| ':' \|\| new\.occurred_on::text, 47117/);
 assert.match(locks[1][1],/v_lock_student::text \|\| ':' \|\| v_lock_day::text, 47117/);
 const approval=migration.slice(migration.indexOf('create or replace function public.v7_review_attendance'));
 assert.ok(approval.indexOf('select * into v_row from public.cadre_submissions where id=p_submission_id;') <
  approval.indexOf('pg_catalog.pg_advisory_xact_lock('));
 assert.ok(approval.indexOf('pg_catalog.pg_advisory_xact_lock(') <
  approval.indexOf('from public.cadre_submissions where id=p_submission_id for update'),
  'approval MUST take student/day advisory lock before row lock to avoid deadlocks');
 assert.match(approval,/v_row\.student_id is distinct from v_lock_student/);
 assert.match(approval,/v_row\.occurred_on is distinct from v_lock_day/);
 assert.ok(migration.indexOf('pg_catalog.pg_advisory_xact_lock(')<migration.indexOf('select 1 from public.attendance a'),
  'cadre trigger must lock BEFORE checking posted attendance');
 assert.ok(migration.lastIndexOf('pg_catalog.pg_advisory_xact_lock(')<migration.indexOf('insert into public.attendance('),
  'owner must acquire lock before inserting official attendance');
 assert.match(migration,/on public\.cadre_submissions\(class_id,student_id,occurred_on\)/);
 assert.match(migration,/where status='待审核' and entry_type='考勤'/);
});
test('isolated PostgreSQL workflow runs real overlapping approve/INSERT transaction check',()=>{
 assert.match(workflow,/run: bash tests\/postgres\/approve-submit-overlap\.sh/);
 assert.match(race,/OWNER_HAS_UNCOMMITTED_APPROVAL/);
 assert.match(race,/select pg_sleep\(3\)/);
 assert.match(race,/cadre_code=\$\?/);
 assert.match(race,/grep -q '已有正式考勤'/);
 assert.match(race,/if \[\[ "\$check" != "1:0:1" \]\]/);
 assert.match(race,/delete from public\.attendance where student_id='\$student' and on_date='\$day'/);
 assert.match(race,/delete from public\.cadre_submissions where id='\$submission'/);
 assert.doesNotMatch(race,/SUPABASE_URL|SERVICE_ROLE|PRODUCTION_URL/);
});
