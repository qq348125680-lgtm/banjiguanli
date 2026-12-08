-- STAGING ONLY: safe removal of read-only monthly aggregation function.
begin;
drop function if exists public.v7_monthly_case_report(uuid,date);
commit;
