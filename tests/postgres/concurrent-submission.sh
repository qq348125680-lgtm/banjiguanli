#!/usr/bin/env bash
set -uo pipefail
# Disposable PostgreSQL 17 only. Synthetic people/classes, no Supabase.
# Two independent authorized cadre sessions race INSERTs for one student/day.
# The partial UNIQUE index must permit exactly one pending attendance row.
sql_prefix="BEGIN; SET LOCAL ROLE authenticated; "
sql_body="INSERT INTO public.cadre_submissions(class_id,student_id,submitted_by,entry_type,occurred_on,details,status) VALUES "
sql_common="'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','aaaaaaaa-0000-4000-8000-000000000001'"
cmd_a="${sql_prefix}SET LOCAL request.jwt.claim.sub='33333333-3333-4333-8333-333333333333'; ${sql_body}(${sql_common},'33333333-3333-4333-8333-333333333333','考勤','2026-12-03','{\"status\":\"出勤\"}','待审核'); COMMIT;"
cmd_b="${sql_prefix}SET LOCAL request.jwt.claim.sub='66666666-6666-4666-8666-666666666666'; ${sql_body}(${sql_common},'66666666-6666-4666-8666-666666666666','考勤','2026-12-03','{\"status\":\"迟到\"}','待审核'); COMMIT;"
psql -X -v ON_ERROR_STOP=1 -c "$cmd_a" >/tmp/v7-submission-a.log 2>&1 &
pid_a=$!
psql -X -v ON_ERROR_STOP=1 -c "$cmd_b" >/tmp/v7-submission-b.log 2>&1 &
pid_b=$!
wait "$pid_a"; code_a=$?
wait "$pid_b"; code_b=$?
if ! { { [[ "$code_a" -eq 0 ]] && [[ "$code_b" -ne 0 ]]; } || { [[ "$code_b" -eq 0 ]] && [[ "$code_a" -ne 0 ]]; }; }; then
 echo "Concurrent same-day pending INSERT: exactly one must succeed. codes $code_a / $code_b" >&2
 cat /tmp/v7-submission-a.log /tmp/v7-submission-b.log >&2
 exit 1
fi
pending="$(psql -X -v ON_ERROR_STOP=1 -At -c "select count(*) from public.cadre_submissions where student_id='aaaaaaaa-0000-4000-8000-000000000001' and occurred_on='2026-12-03' and entry_type='考勤' and status='待审核'")"
if [[ "$pending" != "1" ]];then
 echo "Pending rows for concurrent duplicate must equal exactly one: $pending" >&2
 exit 1
fi
echo "PASS: parallel authorized cadre INSERTs serialized; one pending row, one rejected duplicate."
