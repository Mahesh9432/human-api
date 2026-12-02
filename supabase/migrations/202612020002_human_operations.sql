begin;
set local search_path=public,extensions;

create function human_rate(bucket_key text, maximum integer, seconds integer) returns boolean
language sql security definer set search_path=public as $$
  insert into api_rate_limits(bucket,hits,reset_at) values(bucket_key,1,now()+make_interval(secs=>seconds))
  on conflict(bucket) do update set hits=case when api_rate_limits.reset_at<=now() then 1 else api_rate_limits.hits+1 end,
    reset_at=case when api_rate_limits.reset_at<=now() then excluded.reset_at else api_rate_limits.reset_at end
  returning hits<=maximum;
$$;

create function human_expire() returns integer language plpgsql security definer set search_path=public as $$
declare total integer;
begin
  with expired as (
    update questions set status='expired',updated_at=clock_timestamp(),version=version+1
      where expires_at<=now() and status in ('draft','open','matching','awaiting','synthesizing')
      returning id,author_id
  ) insert into notifications(user_id,notification_type,title,message,question_id)
     select author_id,'question_expiration','Question expired','The window for current observations has closed.',id from expired;
  get diagnostics total=row_count;
  delete from responder_presence where expires_at<=now();
  delete from api_rate_limits where reset_at<now()-interval '1 day';
  delete from activity_signals where created_at<now()-interval '1 day';
  return total;
end $$;

create function human_pending_evidence_cleanup() returns text[] language sql stable security definer set search_path=public as $$
  select coalesce(array_agg(v.storage_path),array[]::text[]) from (select storage_path from evidence_cleanup order by created_at limit 100) v;
$$;
create function human_ack_evidence_cleanup(paths text[]) returns void language sql security definer set search_path=public as $$
  delete from evidence_cleanup where storage_path=any(paths);
$$;

create function human_observations(me uuid,qid uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'question_id',r.question_id,'response_text',r.response_text,
    'observation_time',r.observation_time,'language',r.language,'verdict',coalesce(r.structured_observation->>'verdict','note'),
    'count',r.structured_observation->'count','evidence',e.id is not null,'evidence_context',e.ai_analysis->>'context','rating',rr.rating)
    order by r.observation_time), '[]'::jsonb)
  from responses r left join response_evidence e on e.response_id=r.id
    left join response_ratings rr on rr.response_id=r.id and rr.user_id=me
  where r.question_id=qid and r.moderation_status='visible' and not human_blocked(me,r.responder_id);
$$;
create function human_question_json(me uuid,q questions) returns jsonb language sql stable security definer set search_path=public as $$
  select to_jsonb(q)||jsonb_build_object(
    'status',case when q.expires_at<=now() and q.status in ('open','awaiting','matching','synthesizing') then 'expired' else q.status end,
    'observations',human_observations(me,q.id),
    'answer', (select to_jsonb(s) - 'id' - 'question_id' from synthesized_answers s where s.question_id=q.id and not exists(
      select 1 from responses r where r.id=any(s.source_response_ids) and (r.moderation_status<>'visible' or human_blocked(me,r.responder_id)))),
    'events',(select coalesce(jsonb_agg(jsonb_build_object('stage',e.stage,'at',e.at,'count',e.event_count) order by e.id),'[]'::jsonb) from network_events e where e.question_id=q.id),
    'saved', exists(select 1 from saved_items s where s.user_id=me and s.question_id=q.id));
$$;
create function human_dispatch(qid uuid) returns integer language plpgsql security definer set search_path=public,extensions as $$
declare q questions; target geography; cr app_configuration; total integer; local_hour integer;
begin
  select * into q from questions where id=qid for update;
  if not found or q.expires_at<=now() or q.status not in ('open','matching','awaiting') then return 0; end if;
  select * into cr from app_configuration;
  select geographic_coordinates into target from public_locations where id=q.location_id;
  local_hour=extract(hour from now() at time zone 'Asia/Kolkata');
  with candidates as (
    select p.id,
      coalesce(35.0/(1+st_distance(rp.approximate_location,target)/1000),0) + least(p.reputation_score,100)*.2
      + least(rx.recent,10)*1.5 + least(rx.relevant,10)*3 - ns.sent*5 as score
    from community_members m join profiles p on p.id=m.user_id
    left join responder_presence rp on rp.user_id=p.id and rp.availability_status and rp.expires_at>now()
    left join user_preferences up on up.user_id=p.id
    cross join lateral (select count(*) as sent from question_assignments a where a.responder_id=p.id and a.assigned_at>now()-interval '1 hour') ns
    cross join lateral (select count(*) filter(where r.created_at>now()-interval '7 days') as recent,
          count(*) filter(where oldq.category=q.category) as relevant from responses r join questions oldq on oldq.id=r.question_id where r.responder_id=p.id and r.moderation_status='visible') rx
    where m.community_id=q.community_id and p.id<>q.author_id and p.availability_status and not p.suspended
      and not human_blocked(p.id,q.author_id) and ns.sent<cr.notification_limit
      and (rp.user_id is null or st_dwithin(rp.approximate_location,target,cr.matching_radius_m))
      and coalesce((up.notification_preferences->>'enabled')::boolean,true)
      and not coalesce(case when (up.quiet_hours->>'start')::int < (up.quiet_hours->>'end')::int then
        local_hour >= (up.quiet_hours->>'start')::int and local_hour < (up.quiet_hours->>'end')::int else
        local_hour >= (up.quiet_hours->>'start')::int or local_hour < (up.quiet_hours->>'end')::int end,false)
      and not exists(select 1 from question_assignments a where a.responder_id=p.id and a.question_id=qid)
    order by score desc,p.id limit cr.assignment_limit
    for update of p skip locked
  ), assigned as (
    insert into question_assignments(question_id,responder_id) select qid,id from candidates on conflict do nothing returning responder_id
  )
  insert into notifications(user_id,notification_type,title,message,question_id)
    select responder_id,'new_question','Community observation requested',q.original_question,qid from assigned;
  get diagnostics total=row_count;
  if total>0 then
    insert into network_events(question_id,stage,event_count) values(qid,'matched',total);
    update questions set status='awaiting',updated_at=clock_timestamp(),version=version+1 where id=qid;
  else
    update questions set status='open',updated_at=clock_timestamp(),version=version+1 where id=qid;
  end if;
  return total;
end $$;

create function human_snapshot(me uuid) returns jsonb language sql stable security definer set search_path=public,extensions as $$
  select jsonb_build_object(
    'demo',false,'serverTime',(extract(epoch from clock_timestamp())*1000)::bigint,
    'profile',(select to_jsonb(p)||jsonb_build_object('theme',up.theme,'quiet_hours',up.quiet_hours,
       'notifications_enabled',coalesce((up.notification_preferences->>'enabled')::boolean,true),
       'presence_expires_at',(select rp.expires_at from responder_presence rp where rp.user_id=me and rp.expires_at>now()))
       from profiles p left join user_preferences up on up.user_id=p.id where p.id=me and not p.suspended),
    'questions',(select coalesce(jsonb_agg(human_question_json(me,q) order by q.created_at desc),'[]'::jsonb)
       from questions q where q.id in (select x.id from questions x where human_can_read_question(me,x.id) and x.status not in ('moderated','draft') order by x.created_at desc limit 80)),
    'locations',(select coalesce(jsonb_agg(to_jsonb(l)-'geographic_coordinates'||jsonb_build_object('lat',st_y(l.geographic_coordinates::geometry),'lng',st_x(l.geographic_coordinates::geometry)) order by l.name),'[]'::jsonb)
       from (select * from public_locations l where human_can_read_community(me,l.community_id) order by l.created_at desc limit 300) l),
    'communities',(select coalesce(jsonb_agg(to_jsonb(c)-'geographic_boundary'-'owner_id'||jsonb_build_object('member_count',(select count(*) from community_members m where m.community_id=c.id),
       'joined',exists(select 1 from community_members m where m.community_id=c.id and m.user_id=me),'can_moderate',human_can_moderate(me,c.id)) order by c.name),'[]'::jsonb)
       from communities c where human_can_read_community(me,c.id)),
    'assignments',(select coalesce(jsonb_agg(to_jsonb(a)-'responder_id' order by a.assigned_at desc),'[]'::jsonb)
       from (select * from question_assignments a where a.responder_id=me and human_can_read_question(me,a.question_id) order by a.assigned_at desc limit 50) a),
    'notifications',(select coalesce(jsonb_agg(to_jsonb(n)-'user_id' order by n.created_at desc),'[]'::jsonb)
       from (select * from notifications n where n.user_id=me and (n.question_id is null or human_can_read_question(me,n.question_id)) order by n.created_at desc limit 50) n),
    'leaderboard',(select coalesce(jsonb_agg(to_jsonb(p) order by contribution_points desc),'[]'::jsonb) from (
       select p.id,p.display_name,p.contribution_points,p.reputation_score from profiles p where not p.suspended and (p.id=me or exists(
         select 1 from community_members m join community_members m2 on m2.community_id=m.community_id where m.user_id=me and m2.user_id=p.id and not human_blocked(me,p.id)))
       order by p.contribution_points desc,p.id limit 50) p),
    'savedLocations',(select coalesce(jsonb_agg(s.location_id),'[]'::jsonb) from saved_items s join public_locations l on l.id=s.location_id where s.user_id=me and human_can_read_community(me,l.community_id)),
    'reports',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc),'[]'::jsonb) from (
       select r.id,r.question_id,q.community_id,r.reason,r.status,r.created_at from reports r join questions q on q.id=r.question_id
       where human_can_moderate(me,q.community_id) order by r.created_at desc limit 100) r),
    'adminUsers',(select case when human_is_admin(me) then coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) else '[]'::jsonb end from (select * from profiles order by created_at desc limit 100) p),
    'achievements',(select coalesce(jsonb_agg(jsonb_build_object('name',ac.name,'description',ac.description,'icon',ac.icon)),'[]'::jsonb)
      from user_achievements ua join achievements ac on ac.id=ua.achievement_id where ua.user_id=me),
    'blockedMembers',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name)),'[]'::jsonb) from user_blocks b join profiles p on p.id=b.blocked_id where b.user_id=me),
    'recentSearches',(select coalesce(jsonb_agg(r.text order by r.created_at desc),'[]'::jsonb) from (select * from recent_searches where user_id=me order by created_at desc limit 12) r)
  );
$$;

create function human_commit_answer(me uuid,qid uuid,expected_version bigint,payload jsonb)
returns boolean language plpgsql security definer set search_path=public as $$
declare q questions; o_count integer; source_ids uuid[];
begin
  select * into q from questions where id=qid for update;
  if not found or not human_can_read_question(me,qid) or q.version<>expected_version or q.status not in ('synthesizing','answered','open','awaiting') then return false; end if;
  select array_agg(value::uuid) into source_ids from jsonb_array_elements_text(payload->'source_response_ids');
  select count(*) into o_count from responses r where r.question_id=qid and r.id=any(source_ids) and r.moderation_status='visible' and not human_blocked(q.author_id,r.responder_id);
  if cardinality(source_ids) is distinct from o_count or o_count=0 then return false; end if;
  insert into synthesized_answers(question_id,answer_text,confidence_level,confidence_explanation,response_count,source_response_ids,generated_at,expires_at,conflicting_observations,limitations,key_observations,follow_up,method)
    values(qid,payload->>'answer_text',payload->>'confidence_level',payload->>'confidence_explanation',o_count,source_ids,
      (payload->>'generated_at')::timestamptz,(payload->>'expires_at')::timestamptz,coalesce(payload->'conflicting_observations','[]'),coalesce(payload->'limitations','[]'),
      coalesce(payload->'key_observations','[]'),payload->>'follow_up',payload->>'method')
  on conflict (question_id) do update set answer_text=excluded.answer_text,confidence_level=excluded.confidence_level,confidence_explanation=excluded.confidence_explanation,
      response_count=excluded.response_count,source_response_ids=excluded.source_response_ids,generated_at=excluded.generated_at,expires_at=excluded.expires_at,
      conflicting_observations=excluded.conflicting_observations,limitations=excluded.limitations,key_observations=excluded.key_observations,
      follow_up=excluded.follow_up,method=excluded.method;
  update questions set status='answered',updated_at=clock_timestamp(),version=version+1 where id=qid;
  insert into network_events(question_id,stage) values(qid,'synthesized');
  insert into notifications(user_id,notification_type,title,message,question_id)
    values(q.author_id,'answer_ready','Community answer ready','Find the latest observations and confidence on your question.',qid);
  return true;
end $$;

create function human_command(me uuid,op text,a jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,extensions as $$
declare
  p profiles; q questions; l public_locations; c communities; v responses; assignment question_assignments; report_row reports;
  target uuid; new_id uuid; minutes integer; rating_value integer; n integer; helpful integer; code text;
  cat text; mode text; evidence_path text; payload jsonb; is_admin boolean;
begin
  select * into p from profiles where id=me and not suspended;
  if not found then raise sqlstate 'PT401' using message='Sign in to continue.'; end if;
  is_admin=human_is_admin(me);
  if op='snapshot' then return human_snapshot(me); end if;
  target=nullif(a->>'id','')::uuid;

  if op='create-question' then
    select * into l from public_locations where id=(a->>'locationId')::uuid and human_can_read_community(me,community_id);
    if not found then raise sqlstate 'PT422' using message='Choose an accessible public location.'; end if;
    cat=coalesce(a->>'category',l.category);
    select freshness_minutes into minutes from category_rules where category=cat;
    if minutes is null then raise sqlstate 'PT422' using message='Unknown category.'; end if;
    perform pg_advisory_xact_lock(hashtextextended(l.id::text,0));
    insert into recent_searches(user_id,text) values(me,a->>'text') on conflict(user_id,text) do update set created_at=now();
    select oldq.* into q from questions oldq join synthesized_answers answer on answer.question_id=oldq.id
      where oldq.location_id=l.id and oldq.category=cat and oldq.language=a->>'language' and oldq.status='answered'
      and answer.expires_at>now() and human_can_read_question(me,oldq.id) and not exists (
        select 1 from responses r where r.id=any(answer.source_response_ids) and (r.moderation_status<>'visible' or human_blocked(me,r.responder_id))
      ) and similarity(oldq.normalized_question,a->>'normalized')>.83
      order by similarity(oldq.normalized_question,a->>'normalized') desc,answer.generated_at desc limit 1;
    if found then return jsonb_build_object('question',human_question_json(me,q),'reused',true); end if;
    select oldq.* into q from questions oldq where oldq.location_id=l.id and oldq.category=cat and oldq.language=a->>'language'
      and oldq.normalized_question=a->>'normalized' and oldq.status in ('open','matching','awaiting','synthesizing') and oldq.expires_at>now()
      and human_can_read_question(me,oldq.id) order by oldq.created_at desc limit 1;
    if found then return jsonb_build_object('question',human_question_json(me,q),'reused',true); end if;
    insert into questions(author_id,community_id,location_id,original_question,normalized_question,language,category,urgency,status,expires_at)
      values(me,l.community_id,l.id,a->>'text',a->>'normalized',a->>'language',cat,a->>'urgency','matching',now()+make_interval(mins=>minutes)) returning * into q;
    insert into network_events(question_id,stage) values(q.id,'received'),(q.id,'classified'),(q.id,'located');
    perform human_dispatch(q.id);
    select * into q from questions where id=q.id;
    return jsonb_build_object('question',human_question_json(me,q),'reused',false);
  end if;

  if op in ('question','respond','verify','cancel','edit','delete','save-question','report-question','dispatch','synthesis-source','response-eligibility','evidence-read') then
    select * into q from questions where id=target and human_can_read_question(me,id);
    if not found then raise sqlstate 'PT404' using message='Question not found.'; end if;
    if op='question' then return human_question_json(me,q); end if;
    if op='evidence-read' then
      select to_jsonb(e) into payload from response_evidence e join responses r on r.id=e.response_id
        where r.id=(a->>'observationId')::uuid and r.question_id=q.id and r.moderation_status='visible' and not human_blocked(me,r.responder_id);
      if payload is null then raise sqlstate 'PT404' using message='Evidence not found.'; end if;
      return payload;
    end if;
    if op='synthesis-source' then
      return human_question_json(q.author_id,q)||jsonb_build_object('reputations',coalesce((
        select jsonb_agg(pr.reputation_score) from responses r join profiles pr on pr.id=r.responder_id where r.question_id=q.id and r.moderation_status='visible' and not human_blocked(q.author_id,r.responder_id)
      ),'[]'::jsonb),'freshness_minutes',(select freshness_minutes from category_rules where category=q.category));
    end if;
    if op='save-question' then
      delete from saved_items where user_id=me and question_id=q.id;
      if found then return '{"saved":false}'; end if;
      insert into saved_items(user_id,question_id) values(me,q.id) on conflict do nothing;
      return '{"saved":true}';
    end if;
    if op='report-question' then
      insert into reports(reporter_id,reported_entity_type,reported_entity_id,question_id,reason)
      values(me,'question',q.id,q.id,a->>'reason') on conflict do nothing; return '{"ok":true}';
    end if;
    select * into q from questions where id=target for update;
    if op in ('respond','response-eligibility') then
      if q.author_id=me then raise sqlstate 'PT403' using message='A different community member must provide the observation.'; end if;
      if not exists(select 1 from community_members where user_id=me and community_id=q.community_id) then
        raise sqlstate 'PT403' using message='Join the community to contribute an observation.';
      end if;
      if q.expires_at<=now() or q.status not in ('open','matching','awaiting','synthesizing','answered') then
        raise sqlstate 'PT409' using message='This observation window has closed.';
      end if;
      if exists(select 1 from responses where question_id=q.id and responder_id=me) then raise sqlstate 'PT409' using message='You already sent an observation.'; end if;
      if op='response-eligibility' then return '{"ok":true}'; end if;
      insert into responses(id,question_id,responder_id,response_text,structured_observation,language)
       values((a->>'responseId')::uuid,q.id,me,a->>'text',jsonb_build_object('verdict',a->>'verdict','count',a->'count'),a->>'language') returning * into v;
      if a ? 'storagePath' then
        insert into response_evidence(response_id,storage_path,evidence_type,ai_analysis)
          values(v.id,a->>'storagePath',a->>'mime',a->'analysis');
      end if;
      update question_assignments set assignment_status='responded',responded_at=now() where question_id=q.id and responder_id=me;
      update questions set status='synthesizing',updated_at=clock_timestamp(),version=version+1 where id=q.id;
      insert into network_events(question_id,stage) values(q.id,'observation');
      insert into notifications(user_id,notification_type,title,message,question_id)
        values(q.author_id,'response_received','Observation received','A community contributor sent a current observation.',q.id);
      return jsonb_build_object('responseId',v.id);
    end if;
    if q.author_id<>me and not human_can_moderate(me,q.community_id) then raise sqlstate 'PT403' using message='Only the question author or community moderator can do this.'; end if;
    if op='delete' then delete from questions where id=q.id; return '{"ok":true}'; end if;
    if op='cancel' then
      if q.status not in ('draft','open','matching','awaiting','synthesizing') then raise sqlstate 'PT409' using message='This question is no longer open.'; end if;
      update questions set status='cancelled',updated_at=clock_timestamp(),version=version+1 where id=q.id returning * into q;
    elsif op='edit' then
      if q.status not in ('draft','open','matching','awaiting') or exists(select 1 from responses where question_id=q.id) then
        raise sqlstate 'PT409' using message='Only unanswered active questions can be edited.';
      end if;
      update questions set original_question=a->>'text',normalized_question=a->>'normalized',updated_at=clock_timestamp(),version=version+1 where id=q.id returning * into q;
    elsif op='verify' then
      if q.status in ('cancelled','moderated','draft','synthesizing') or q.verification_requested_at>now()-interval '2 minutes' then
        raise sqlstate 'PT409' using message='Verification is unavailable for this question right now.';
      end if;
      select freshness_minutes into minutes from category_rules where category=q.category;
      update questions set status='matching',expires_at=now()+make_interval(mins=>minutes),verification_requested_at=now(),updated_at=clock_timestamp(),version=version+1 where id=q.id;
      perform human_dispatch(q.id);
      insert into notifications(user_id,notification_type,title,message,question_id) select responder_id,'verification_requested','Verification requested',q.original_question,q.id
        from question_assignments where question_id=q.id and assigned_at>=transaction_timestamp();
    elsif op='dispatch' then perform human_dispatch(q.id);
    end if;
    select * into q from questions where id=target;
    return human_question_json(me,q);
  end if;

  if op in ('rate','report-response') then
    select * into v from responses where id=target and moderation_status='visible' and human_can_read_question(me,question_id) and not human_blocked(me,responder_id);
    if not found then raise sqlstate 'PT404' using message='Observation not found.'; end if;
    select * into q from questions where id=v.question_id;
    if op='report-response' then
      insert into reports(reporter_id,reported_entity_type,reported_entity_id,question_id,reason) values(me,'response',v.id,q.id,a->>'reason') on conflict do nothing;
      return '{"ok":true}';
    end if;
    if q.author_id<>me or v.responder_id=me then raise sqlstate 'PT403' using message='Only the asker can rate this observation.'; end if;
    rating_value=(a->>'rating')::int;
    insert into response_ratings(response_id,user_id,rating) values(v.id,me,rating_value) on conflict do nothing;
    if not found then raise sqlstate 'PT409' using message='You already rated this observation.'; end if;
    if rating_value>=4 then
      select helpful_points into helpful from app_configuration;
      if exists(select 1 from responses v2 where v2.question_id=q.id and v2.id<>v.id and v2.moderation_status='visible' and
        v.structured_observation->>'verdict' in ('yes','no') and v2.structured_observation->>'verdict'=v.structured_observation->>'verdict') then helpful=helpful+5; end if;
      insert into contribution_events(user_id,event_type,points,related_entity_id) values(v.responder_id,'helpful',helpful,v.id) on conflict do nothing;
      if found then
        update profiles set contribution_points=contribution_points+helpful,reputation_score=reputation_score+2 where id=v.responder_id;
        select count(*) into n from contribution_events where user_id=v.responder_id and event_type='helpful';
        with badges as (insert into user_achievements(user_id,achievement_id)
          select v.responder_id,id from achievements where criteria<=n on conflict do nothing returning achievement_id)
        insert into notifications(user_id,notification_type,title,message) select v.responder_id,'achievement','Achievement unlocked',achievements.name from badges join achievements on achievements.id=badges.achievement_id;
      end if;
    end if;
    return '{"ok":true}';
  end if;

  if op='create-community' then
    new_id=gen_random_uuid();
    insert into communities(id,name,slug,description,community_type,visibility,owner_id)
      values(new_id,a->>'name',coalesce(nullif(trim(both '-' from regexp_replace(lower(a->>'name'),'[^a-z0-9]+','-','g')),''),'community')||'-'||left(new_id::text,8),
      a->>'description',a->>'type',a->>'visibility',me) returning * into c;
    insert into community_members(community_id,user_id,membership_role) values(c.id,me,'owner');
    if c.visibility='private' then
      code=encode(gen_random_bytes(12),'hex');
      insert into community_invitations(community_id,token_hash) values(c.id,encode(digest(code,'sha256'),'hex'));
    end if;
    return jsonb_build_object('id',c.id,'slug',c.slug,'invite',code);
  end if;
  if op in ('join','leave') then
    select * into c from communities where id=target;
    if not found then raise sqlstate 'PT404' using message='Community not found.'; end if;
    if op='join' then
      if c.visibility='private' and not human_can_read_community(me,c.id) and not exists(select 1 from community_invitations i where i.community_id=c.id and i.revoked_at is null and i.expires_at>now() and i.token_hash=encode(digest(a->>'code','sha256'),'hex')) then
        raise sqlstate 'PT403' using message='A valid invitation is required.';
      end if;
      insert into community_members(community_id,user_id) values(c.id,me) on conflict do nothing;
    else
      if c.owner_id=me then raise sqlstate 'PT409' using message='The owner must retain community membership.'; end if;
      delete from community_members where community_id=c.id and user_id=me;
    end if;
    return '{"ok":true}';
  end if;
  if op in ('create-location','announcement','invite','moderator') then
    select * into c from communities where id=(a->>'communityId')::uuid;
    if not found or not human_can_moderate(me,c.id) then raise sqlstate 'PT403' using message='Community moderation access is required.'; end if;
    if op='create-location' then
      insert into public_locations(community_id,name,address,category,geographic_coordinates,verification_status) values(c.id,a->>'name',a->>'address',a->>'category',
        st_setsrid(st_makepoint((a->>'lng')::numeric,(a->>'lat')::numeric),4326)::geography,true) returning * into l;
      insert into audit_logs(actor_id,action,entity_type,entity_id) values(me,op,'location',l.id);
      return jsonb_build_object('id',l.id);
    elsif op='moderator' then
      if c.owner_id<>me and not is_admin then raise sqlstate 'PT403' using message='Only the owner or an administrator can assign moderators.'; end if;
      update community_members set membership_role=case when (a->>'enabled')::boolean then 'moderator' else 'member' end where community_id=c.id and user_id=target and membership_role<>'owner';
      if not found then raise sqlstate 'PT404' using message='Eligible community member not found.'; end if;
      insert into audit_logs(actor_id,action,entity_type,entity_id) values(me,op,'community',c.id);
      return '{"ok":true}';
    elsif op='invite' then
      code=encode(gen_random_bytes(12),'hex');
      insert into community_invitations(community_id,token_hash) values(c.id,encode(digest(code,'sha256'),'hex'));
      return jsonb_build_object('invite',code);
    end if;
    select * into l from public_locations where id=(a->>'locationId')::uuid and community_id=c.id;
    if not found then raise sqlstate 'PT422' using message='Select a public location in this community.'; end if;
    select freshness_minutes into minutes from category_rules where category='announcements';
    insert into questions(author_id,community_id,location_id,original_question,normalized_question,language,category,status,expires_at)
      values(me,c.id,l.id,a->>'text',a->>'text',p.preferred_language,'announcements','answered',now()+make_interval(mins=>minutes)) returning * into q;
    insert into notifications(user_id,notification_type,title,message,question_id)
      select user_id,'community_announcement','Verified community announcement',q.original_question,q.id from community_members where community_id=c.id;
    insert into audit_logs(actor_id,action,entity_type,entity_id) values(me,op,'community',c.id);
    return jsonb_build_object('id',q.id);
  end if;
  if op='save-location' then
    select * into l from public_locations where id=target and human_can_read_community(me,community_id);
    if not found then raise sqlstate 'PT404' using message='Public location not found.'; end if;
    delete from saved_items where user_id=me and location_id=target;
    if found then return '{"saved":false}'; end if;
    insert into saved_items(user_id,location_id) values(me,target) on conflict do nothing; return '{"saved":true}';
  end if;
  if op='nearby' then
    return coalesce((select jsonb_agg(to_jsonb(lr)) from (
      select id,community_id,name,address,category,verification_status,st_y(geographic_coordinates::geometry) lat,st_x(geographic_coordinates::geometry) lng
      from public_locations where human_can_read_community(me,community_id)
      and st_dwithin(geographic_coordinates,st_setsrid(st_makepoint((a->>'lng')::numeric,(a->>'lat')::numeric),4326)::geography,(a->>'radius')::int) limit 100
    ) lr),'[]'::jsonb);
  end if;
  if op='profile' then
    update profiles set display_name=coalesce(a->>'display_name',display_name),preferred_language=coalesce(a->>'preferred_language',preferred_language),
      availability_status=coalesce((a->>'availability_status')::boolean,availability_status),updated_at=now() where id=me returning * into p;
    update user_preferences set theme=coalesce(a->>'theme',theme),quiet_hours=case when a ? 'quiet_hours' then nullif(a->'quiet_hours','null'::jsonb) else quiet_hours end,
      notification_preferences=case when a ? 'notifications_enabled' then jsonb_set(notification_preferences,'{enabled}',a->'notifications_enabled') else notification_preferences end where user_id=me;
    if not p.availability_status then delete from responder_presence where user_id=me; end if;
    return to_jsonb(p);
  end if;
  if op='presence' then
    if not p.availability_status then raise sqlstate 'PT409' using message='Enable responder availability before sharing an approximate location.'; end if;
    insert into responder_presence(user_id,approximate_location) values(me,st_setsrid(st_makepoint(round((a->>'lng')::numeric,2),round((a->>'lat')::numeric,2)),4326)::geography)
      on conflict(user_id) do update set approximate_location=excluded.approximate_location,expires_at=excluded.expires_at,consent_timestamp=now() returning jsonb_build_object('expires_at',expires_at) into payload;
    return payload;
  end if;
  if op='presence-delete' then delete from responder_presence where user_id=me; return '{"ok":true}'; end if;
  if op='block' then
    if target=me or not exists(select 1 from profiles where id=target) then raise sqlstate 'PT404' using message='Member not found.'; end if;
    if (a->>'remove')::boolean then delete from user_blocks where user_id=me and blocked_id=target;
    else insert into user_blocks(user_id,blocked_id) values(me,target) on conflict do nothing; end if;
    return '{"ok":true}';
  end if;
  if op in ('notice','notice-all') then
    update notifications set read_at=now() where user_id=me and (op='notice-all' or id=target);
    return '{"ok":true}';
  end if;
  if op in ('accept','decline') then
    update question_assignments set assignment_status=case when op='accept' then 'accepted' else 'declined' end
      where id=target and responder_id=me and assignment_status='pending' and human_can_read_question(me,question_id)
      and exists(select 1 from questions q0 where q0.id=question_id and q0.expires_at>now() and q0.status in ('open','awaiting','matching','answered')) returning * into assignment;
    if not found then raise sqlstate 'PT409' using message='This invitation is unavailable.'; end if;
    return to_jsonb(assignment)-'responder_id';
  end if;
  if op='activity' then
    return jsonb_build_object('contributions',coalesce((select jsonb_agg(to_jsonb(r0)) from (select id,question_id,response_text,observation_time from responses where responder_id=me order by observation_time desc limit 50) r0),'[]'::jsonb),
      'events',coalesce((select jsonb_agg(to_jsonb(e0)) from (select event_type,points,created_at from contribution_events where user_id=me order by created_at desc limit 50) e0),'[]'::jsonb));
  end if;
  if op='moderate-report' then
    select * into report_row from reports where id=target for update;
    select * into q from questions where id=report_row.question_id;
    if q.id is null or not human_can_moderate(me,q.community_id) then raise sqlstate 'PT403' using message='Moderation access is required.'; end if;
    if report_row.status<>'open' then raise sqlstate 'PT409' using message='This report was already handled.'; end if;
    mode=a->>'resolution';
    if mode='remove' then
      if report_row.reported_entity_type='question' then
        update questions set status='moderated',updated_at=clock_timestamp(),version=version+1 where id=q.id;
      else
        update responses set moderation_status='removed' where id=report_row.reported_entity_id;
        delete from synthesized_answers where question_id=q.id;
        update questions set status=case when expires_at>now() then 'open' else 'expired' end,updated_at=clock_timestamp(),version=version+1 where id=q.id;
      end if;
    end if;
    update reports set status=case when mode='dismiss' then 'dismissed' else 'resolved' end where id=target;
    insert into audit_logs(actor_id,action,entity_type,entity_id) values(me,op||':'||mode,'report',target);
    return '{"ok":true}';
  end if;
  if op like 'admin-%' and not is_admin then raise sqlstate 'PT403' using message='Administrator access is required.'; end if;
  if op='admin-user' then
    if target=me then raise sqlstate 'PT409' using message='You cannot change your own administrator status.'; end if;
    update profiles set suspended=coalesce((a->>'suspended')::boolean,suspended),role=coalesce(a->>'role',role),
      availability_status=case when (a->>'suspended')::boolean then false else availability_status end where id=target;
    if not found then raise sqlstate 'PT404' using message='Member not found.'; end if;
    if (a->>'suspended')::boolean then delete from responder_presence where user_id=target; end if;
    insert into audit_logs(actor_id,action,entity_type,entity_id) values(me,op,'profile',target); return '{"ok":true}';
  end if;
  if op='admin-config' then
    update app_configuration set matching_radius_m=coalesce((a->>'radius')::int,matching_radius_m),notification_limit=coalesce((a->>'limit')::int,notification_limit),
      helpful_points=coalesce((a->>'points')::int,helpful_points);
    if a ? 'category' and a ? 'minutes' then update category_rules set freshness_minutes=(a->>'minutes')::int where category=a->>'category'; end if;
    insert into audit_logs(actor_id,action,entity_type) values(me,op,'configuration');return '{"ok":true}';
  end if;
  if op='admin-stats' then
    return jsonb_build_object('users',(select count(*) from profiles),'questions',(select count(*) from questions),'responses',(select count(*) from responses),
      'reports',(select count(*) from reports where status='open'),'communities',(select count(*) from communities));
  end if;
  raise sqlstate 'PT404' using message='Endpoint not found.';
end $$;

revoke execute on function human_rate(text,integer,integer),human_expire(),human_pending_evidence_cleanup(),human_ack_evidence_cleanup(text[]),human_observations(uuid,uuid),human_question_json(uuid,questions),human_dispatch(uuid),human_snapshot(uuid),human_commit_answer(uuid,uuid,bigint,jsonb),human_command(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function human_rate(text,integer,integer),human_expire(),human_pending_evidence_cleanup(),human_ack_evidence_cleanup(text[]),human_commit_answer(uuid,uuid,bigint,jsonb),human_command(uuid,text,jsonb) to service_role;
commit;
