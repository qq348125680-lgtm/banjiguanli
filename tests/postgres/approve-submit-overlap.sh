#!/usr/bin/env bash
set -euo pipefail
# Ephemeral PostgreSQL 17 only: invented account/student UUIDs.
# Reproduce an approval/INSERT crossing WHILE approval has posted but not committed.
# Without a shared student/day advisory lock the INSERT may pass its trigger
# before COMMIT and then win the pending-index race after the approval commits.
student='aaaaaaaa-0000-4000-8000-000000000001'
class='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
submission='cccccccc-cccc-4ccc-8ccc-000000000005'
day='2026-12-05'
psql -X -v ON_ERROR_STOP=1 <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
insert into public.cadre_submissions
 (id,class_id,student_id,submitted_by,entry_type,occurred_on,details,status)
values
 ('cccccccc-cccc-4ccc-8ccc-000000000005',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'aaaaaaaa-0000-4000-8000-000000000001',
  '33333333-3333-4333-8333-333333333333',
  '考勤','2026-12-05','{"status":"迟到"}','待审核');
commit;
SQL

cat >/tmp/v7-overlap-owner.sql <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
select public.v7_review_attendance(
 'cccccccc-cccc-4ccc-8ccc-000000000005','approve','同步事务交叉测试');
\echo OWNER_HAS_UNCOMMITTED_APPROVAL
select pg_sleep(3);
commit;
SQL
psql -X -v ON_ERROR_STOP=1 -f /tmp/v7-overlap-owner.sql >/tmp/v7-overlap-owner.log 2>&1 &
owner_pid=$!
# The explicit psql echo proves approval RPC has returned, but the owner
# transaction is sleeping before COMMIT. No arbitrary startup sleep guesses.
signaled=0
for i in $(seq 1 50); do
 if grep -q 'OWNER_HAS_UNCOMMITTED_APPROVAL' /tmp/v7-overlap-owner.log;then
  signaled=1;break
 fi
 if ! kill -0 "$owner_pid" 2>/dev/null;then break;fi
 sleep 0.05
done
if [[ "$signaled" != "1" ]];then
 echo 'Owner approval did not reach the uncommitted barrier' >&2
 cat /tmp/v7-overlap-owner.log >&2
 wait "$owner_pid" || true
 exit 1
fi

# Cadre attempts INSERT of the SAME student/day during that uncommitted
# approval; it must wait, then read the committed official attendance row.
set +e
psql -X -v ON_ERROR_STOP=1 <<'SQL' >/tmp/v7-overlap-cadre.log 2>&1
begin;
set local role authenticated;
set local request.jwt.claim.sub='66666666-6666-4666-8666-666666666666';
insert into public.cadre_submissions
 (class_id,student_id,submitted_by,entry_type,occurred_on,details,status)
values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'aaaaaaaa-0000-4000-8000-000000000001',
  '66666666-6666-4666-8666-666666666666',
  '考勤','2026-12-05','{"status":"缺勤"}','待审核');
commit;
SQL
cadre_code=$?
wait "$owner_pid"
owner_code=$?
set -e
if [[ "$owner_code" -ne 0 || "$cadre_code" -eq 0 ]] ||
  ! grep -q '已有正式考勤' /tmp/v7-overlap-cadre.log;then
 echo "Interleaved approval/INSERT must COMMIT only approval. owner=$owner_code cadre=$cadre_code" >&2
 cat /tmp/v7-overlap-owner.log /tmp/v7-overlap-cadre.log >&2
 exit 1
fi
check="$(psql -X -v ON_ERROR_STOP=1 -At -c "
select
 (select count(*) from public.attendance where student_id='$student' and on_date='$day')::text
 || ':' ||
 (select count(*) from public.cadre_submissions where student_id='$student' and occurred_on='$day'
    and entry_type='考勤' and status='待审核')::text
 || ':' ||
 (select count(*) from public.cadre_submissions where id='$submission' and status='已通过')::text
")"
if [[ "$check" != "1:0:1" ]];then
 echo "Expected 1 posted : 0 pending : 1 approved, got $check" >&2;exit 1
fi

# Remove ONLY the fixture created by THIS test from the disposable database.
# Existing rollback baseline and the rest of the suite remain unchanged.
psql -X -v ON_ERROR_STOP=1 -c "
delete from public.attendance where student_id='$student' and on_date='$day';
delete from public.cadre_submissions where id='$submission';" >/dev/null
echo 'PASS: owner approval and competing cadre INSERT overlapped; one official row and zero duplicate pending rows.'
