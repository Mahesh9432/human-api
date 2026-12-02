-- Run against a freshly migrated disposable Supabase database.
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('fc000000-0000-4000-8000-000000000001','author@example.invalid','{"display_name":"Test author"}'),
 ('fc000000-0000-4000-8000-000000000002','near@example.invalid','{"display_name":"Nearby responder"}'),
 ('fc000000-0000-4000-8000-000000000003','far@example.invalid','{"display_name":"Distant responder"}'),
 ('fc000000-0000-4000-8000-000000000004','viewer@example.invalid','{"display_name":"Other community member"}');

do $$
declare
  asker constant uuid:='fc000000-0000-4000-8000-000000000001';
  near_member constant uuid:='fc000000-0000-4000-8000-000000000002';
  far_member constant uuid:='fc000000-0000-4000-8000-000000000003';
  outside_member constant uuid:='fc000000-0000-4000-8000-000000000004';
  cid uuid; lid uuid; qid uuid; aid uuid; version_current bigint; result jsonb; invitation text;
  observation_id constant uuid:='fc000000-0000-4000-8000-000000000005';
begin
  if (select role from public.profiles where id=asker)<>'member' then raise exception 'Signup failed to initialize a member profile'; end if;
  result=public.human_command(asker,'create-community','{"name":"Fictional Library Club","description":"Disposable test community","type":"Campus","visibility":"private"}');
  cid=(result->>'id')::uuid;
  invitation=result->>'invite';
  begin
    perform public.human_command(outside_member,'join',jsonb_build_object('id',cid,'code','invalid'));
    raise exception 'Invalid invite joined a private community';
  exception when sqlstate 'PT403' then null;
  end;
  perform public.human_command(near_member,'join',jsonb_build_object('id',cid,'code',invitation));
  perform public.human_command(far_member,'join',jsonb_build_object('id',cid,'code',invitation));
  result=public.human_command(asker,'create-location',jsonb_build_object('communityId',cid,'name','Fictional Central Library','address','Pune','category','campus','lat',18.52,'lng',73.85));
  lid=(result->>'id')::uuid;
  perform public.human_command(near_member,'profile','{"availability_status":true}');
  perform public.human_command(far_member,'profile','{"availability_status":true}');
  perform public.human_command(near_member,'presence','{"lat":18.519,"lng":73.851}');
  perform public.human_command(far_member,'presence','{"lat":19.30,"lng":74.50}');
  result=public.human_command(asker,'create-question',jsonb_build_object('locationId',lid,'text','Are there free library seats?',
    'normalized','are there free library seats','category','campus','language','en','urgency','normal'));
  qid=(result#>>'{question,id}')::uuid;
  if result#>>'{question,status}' <> 'awaiting' then raise exception 'Question dispatch did not advance'; end if;
  if (select count(*) from public.question_assignments where question_id=qid)<>1 then raise exception 'Expected exactly one opted-in, nearby match'; end if;
  select id into aid from public.question_assignments where question_id=qid and responder_id=near_member;
  if aid is null then raise exception 'Expected nearer member to receive assignment'; end if;
  if jsonb_array_length(public.human_command(outside_member,'snapshot')->'questions')<>0 then raise exception 'Private question leaked to outsider'; end if;
  begin
    perform public.human_command(outside_member,'question',jsonb_build_object('id',qid));
    raise exception 'Outsider could read a private question';
  exception when sqlstate 'PT404' then null;
  end;
  begin
    perform public.human_command(asker,'respond',jsonb_build_object('id',qid));
    raise exception 'Asker could respond to their own question';
  exception when sqlstate 'PT403' then null;
  end;
  perform public.human_command(near_member,'accept',jsonb_build_object('id',aid));
  perform public.human_command(near_member,'respond',jsonb_build_object('id',qid,'responseId',observation_id,'text','Seven seats are free.','verdict','yes','count',7,'language','en',
    'storagePath',near_member::text||'/fixture','mime','image/jpeg','analysis',jsonb_build_object('context','Fixture photo.')));
  if public.human_command(asker,'evidence-read',jsonb_build_object('id',qid,'observationId',observation_id))->>'storage_path' is null then
    raise exception 'Authorized viewer could not locate stored evidence';
  end if;
  result=public.human_command(asker,'synthesis-source',jsonb_build_object('id',qid));
  if jsonb_array_length(result->'observations')<>1 then raise exception 'Source observations were not returned'; end if;
  version_current=(result->>'version')::bigint;
  if public.human_commit_answer(asker,qid,version_current+1,'{}') then raise exception 'Stale synthesis write should fail'; end if;
  if not public.human_commit_answer(asker,qid,version_current,jsonb_build_object('answer_text','Seven seats are free.','confidence_level','Low confidence',
    'confidence_explanation','One report.','source_response_ids',jsonb_build_array(observation_id),'generated_at',now(),'expires_at',now()+interval '15 minutes','method','observations'))
    then raise exception 'Grounded answer failed to commit'; end if;
  result=public.human_command(asker,'question',jsonb_build_object('id',qid));
  if result#>>'{answer,answer_text}'<>'Seven seats are free.' then raise exception 'Grounded answer missing'; end if;
  if (result#>'{observations,0}') ? 'responder_id' then raise exception 'Responder identity leaked'; end if;
  perform public.human_command(asker,'rate',jsonb_build_object('id',observation_id,'rating',5));
  if (select contribution_points from public.profiles where id=near_member)<>10 then raise exception 'Helpful points were not awarded'; end if;
  result=public.human_command(asker,'create-question',jsonb_build_object('locationId',lid,'text','Are there free library seats?',
    'normalized','are there free library seats','category','campus','language','en','urgency','normal'));
  if not (result->>'reused')::boolean then raise exception 'Equivalent fresh question was not reused'; end if;
  perform public.human_command(near_member,'profile','{"availability_status":false}');
  if exists(select 1 from public.responder_presence where user_id=near_member) then raise exception 'Presence did not clear'; end if;
  begin
    perform public.human_command(outside_member,'admin-stats');
    raise exception 'Member could run an administrator command';
  exception when sqlstate 'PT403' then null;
  end;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000004',true);
do $$
begin
  if exists(select 1 from public.activity_signals) then raise exception 'Private realtime signals leaked'; end if;
  if has_table_privilege(current_user,'public.responder_presence','select') then raise exception 'Responder presence is directly readable'; end if;
  if has_table_privilege(current_user,'public.profiles','update') then raise exception 'Profiles are directly mutable'; end if;
  if has_function_privilege(current_user,'public.human_command(uuid,text,jsonb)','execute') then raise exception 'Protected RPC is directly callable'; end if;
end $$;
reset role;
do $$
declare qid uuid;
begin
  select id into qid from public.questions where author_id='fc000000-0000-4000-8000-000000000001';
  perform public.human_command('fc000000-0000-4000-8000-000000000001','delete',jsonb_build_object('id',qid));
  if not ('fc000000-0000-4000-8000-000000000002/fixture'=any(public.human_pending_evidence_cleanup())) then
    raise exception 'Cascading deletion skipped evidence cleanup';
  end if;
  perform public.human_ack_evidence_cleanup(array['fc000000-0000-4000-8000-000000000002/fixture']);
  if cardinality(public.human_pending_evidence_cleanup())<>0 then raise exception 'Cleanup persisted after acknowledgment'; end if;
end $$;
rollback;
