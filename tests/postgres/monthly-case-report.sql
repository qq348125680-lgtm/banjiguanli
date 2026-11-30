-- Disposable PG17 only: real aggregate checks against generated synthetic V7 cases.
\set ON_ERROR_STOP on
begin;
set local role authenticated;
set local request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$
declare first_day date;lower timestamptz;upper timestamptz;created bigint;audited bigint;
    closings bigint;monthly_closings bigint;family_count bigint;monthly_family bigint;
begin
 first_day:=date_trunc('month',(now() at time zone 'Asia/Shanghai'))::date;
 lower:=first_day::timestamp at time zone 'Asia/Shanghai';
 upper:=(first_day+interval '1 month')::timestamp at time zone 'Asia/Shanghai';
 select count(*) into created from public.v7_event_cases where
  class_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  and created_at>=lower and created_at<upper;
 select coalesce(sum(amount),0) into audited
  from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',first_day)
  where metric='created';
 if created<>audited or created<2 then raise exception 'monthly created count not equal synthetic source % %',created,audited;end if;
 select coalesce(sum(amount),0) into audited
  from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',first_day)
  where metric='action' and item='创建';
 if audited<>created then raise exception 'monthly creation actions mismatch % %',audited,created;end if;
 select count(*) into closings from public.v7_event_case_history where
  class_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and action='结案'
  and created_at>=lower and created_at<upper;
 select coalesce(sum(amount),0) into monthly_closings
  from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',first_day)
  where metric='closed';
 if closings<>monthly_closings or closings<1 then raise exception 'monthly close actions mismatch % %',closings,monthly_closings;end if;
 select count(*) into family_count from public.v7_event_cases where
  class_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and kind='家校沟通'
  and created_at>=lower and created_at<upper;
 select coalesce(sum(amount),0) into monthly_family
  from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',first_day)
  where metric='created' and item='家校沟通';
 if monthly_family<>family_count or family_count<1 then raise exception 'monthly family followup mismatch';end if;
 begin
  perform * from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',first_day+1);
  raise exception 'non-first-day monthly start allowed';
 exception when invalid_parameter_value then null;end;
 if exists(select 1 from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',(first_day-1)::date - (extract(day from first_day-1)::int-1)))
 then raise exception 'empty synthetic previous month produced invented monthly events';end if;
end$$;
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub='33333333-3333-4333-8333-333333333333';
do $$
declare m date;
begin
 m:=date_trunc('month',(now() at time zone 'Asia/Shanghai'))::date;
 begin
  perform * from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',m);
  raise exception 'delegate can access teacher-only monthly report';
 exception when insufficient_privilege then null;end;
end$$;
commit;
begin;
set local role authenticated;
set local request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$
declare m date;
begin
 m:=date_trunc('month',(now() at time zone 'Asia/Shanghai'))::date;
 begin
  perform * from public.v7_monthly_case_report('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',m);
  raise exception 'other-class teacher can access unrelated monthly report';
 exception when insufficient_privilege then null;end;
end$$;
commit;
begin;
set local role anon;
do $$
begin
 begin
  perform * from public.v7_monthly_case_report(null,null);
  raise exception 'anonymous monthly report not blocked';
 exception when insufficient_privilege then null;end;
end$$;
commit;
