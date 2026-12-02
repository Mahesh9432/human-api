begin;
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;
set local search_path=public,extensions;

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Member' check(char_length(display_name) between 2 and 70),
  avatar_url text, preferred_language text not null default 'en' check(preferred_language in ('en','hi','mr')),
  role text not null default 'member' check(role in ('member','moderator','admin')),
  reputation_score integer not null default 0 check(reputation_score>=0), contribution_points integer not null default 0 check(contribution_points>=0),
  availability_status boolean not null default false, suspended boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table user_preferences (
  user_id uuid primary key references profiles on delete cascade, notification_preferences jsonb not null default '{"enabled":true}',
  privacy_preferences jsonb not null default '{}', theme text not null default 'dark' check(theme in ('dark','light')), quiet_hours jsonb
);
create table communities (
  id uuid primary key default gen_random_uuid(), name text not null check(char_length(name) between 2 and 80), slug text not null unique,
  description text not null default '', community_type text not null default 'Neighbourhood',
  visibility text not null default 'public' check(visibility in ('public','private')), geographic_boundary geography(MultiPolygon,4326),
  owner_id uuid references profiles on delete set null, created_at timestamptz not null default now()
);
create index communities_boundary_idx on communities using gist(geographic_boundary);
create table community_members (
  id uuid primary key default gen_random_uuid(), community_id uuid not null references communities on delete cascade,
  user_id uuid not null references profiles on delete cascade, membership_role text not null default 'member' check(membership_role in ('member','moderator','owner')),
  joined_at timestamptz not null default now(),unique(community_id,user_id)
);
create index community_members_user_idx on community_members(user_id,community_id);
create table community_invitations (
  id uuid primary key default gen_random_uuid(), community_id uuid not null references communities on delete cascade, token_hash text not null unique,
  expires_at timestamptz not null default now()+interval '7 days', revoked_at timestamptz
);
create table public_locations (
  id uuid primary key default gen_random_uuid(), community_id uuid not null references communities on delete cascade,
  name text not null,address text not null default '',category text not null,geographic_coordinates geography(Point,4326) not null,
  verification_status boolean not null default false,created_at timestamptz not null default now()
);
create index public_locations_coordinates_idx on public_locations using gist(geographic_coordinates);
create index public_locations_community_idx on public_locations(community_id);
create table responder_presence (
  user_id uuid primary key references profiles on delete cascade, approximate_location geography(Point,4326) not null,
  availability_status boolean not null default true, consent_timestamp timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '30 minutes'
);
create index responder_presence_location_idx on responder_presence using gist(approximate_location);
create index responder_presence_expiry_idx on responder_presence(expires_at);
create table category_rules (
  category text primary key, freshness_minutes integer not null check(freshness_minutes between 1 and 1440)
);
insert into category_rules values ('campus',15),('crowds',15),('transit',30),('shops',30),('queues',10),('parking',5),('stock',60),('utilities',45),('announcements',1440),('other',30);
create table app_configuration (
  id boolean primary key default true check(id),
  matching_radius_m integer not null default 5000 check(matching_radius_m between 250 and 30000),
  notification_limit integer not null default 4 check(notification_limit between 1 and 20),
  assignment_limit integer not null default 5 check(assignment_limit between 1 and 20),
  helpful_points integer not null default 10 check(helpful_points between 1 and 100)
);
insert into app_configuration default values;
create table questions (
  id uuid primary key default gen_random_uuid(), author_id uuid not null references profiles on delete cascade,
  community_id uuid not null references communities on delete cascade, location_id uuid not null references public_locations,
  original_question text not null check(char_length(original_question) between 5 and 500), normalized_question text not null,
  language text not null check(language in ('en','hi','mr')), category text not null references category_rules,
  urgency text not null default 'normal' check(urgency in ('normal','time-sensitive')),
  status text not null default 'open' check(status in ('draft','open','matching','awaiting','synthesizing','answered','expired','cancelled','moderated')),
  expires_at timestamptz not null,created_at timestamptz not null default now(),updated_at timestamptz not null default clock_timestamp(),
  verification_requested_at timestamptz, version bigint not null default 0
);
create index questions_community_idx on questions(community_id,created_at desc);
create index questions_location_recent_idx on questions(location_id,category,expires_at desc);
create index questions_normalized_trgm_idx on questions using gin(normalized_question gin_trgm_ops);
create index questions_expiration_idx on questions(expires_at) where status in ('open','matching','awaiting','synthesizing');
create table question_assignments (
  id uuid primary key default gen_random_uuid(),question_id uuid not null references questions on delete cascade,
  responder_id uuid not null references profiles on delete cascade,assignment_status text not null default 'pending' check(assignment_status in ('pending','accepted','declined','responded')),
  assigned_at timestamptz not null default now(),responded_at timestamptz,unique(question_id,responder_id)
);
create index assignments_responder_idx on question_assignments(responder_id,assigned_at desc);
create table responses (
  id uuid primary key default gen_random_uuid(), question_id uuid not null references questions on delete cascade,
  responder_id uuid not null references profiles on delete cascade, response_text text not null check(char_length(response_text) between 1 and 700),
  structured_observation jsonb not null default '{}', observation_time timestamptz not null default now(),
  language text not null check(language in ('en','hi','mr')), moderation_status text not null default 'visible' check(moderation_status in ('visible','removed')),
  created_at timestamptz not null default now(),unique(question_id,responder_id)
);
create table response_evidence (
  id uuid primary key default gen_random_uuid(), response_id uuid not null unique references responses on delete cascade,
  storage_path text not null unique, evidence_type text not null, ai_analysis jsonb, created_at timestamptz not null default now()
);
create table evidence_cleanup (
  storage_path text primary key, created_at timestamptz not null default now()
);
create function human_queue_evidence_cleanup() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.evidence_cleanup(storage_path) values(old.storage_path) on conflict do nothing;
  return old;
end $$;
create trigger response_evidence_cleanup after delete on response_evidence for each row execute function human_queue_evidence_cleanup();
create table synthesized_answers (
  id uuid primary key default gen_random_uuid(),question_id uuid not null unique references questions on delete cascade,
  answer_text text not null,confidence_level text not null,confidence_explanation text not null,response_count integer not null,
  source_response_ids uuid[] not null, generated_at timestamptz not null,expires_at timestamptz not null,
  conflicting_observations jsonb not null default '[]', limitations jsonb not null default '[]', key_observations jsonb not null default '[]',
  follow_up text,method text not null check(method in ('gemini','observations'))
);
create table network_events (
  id bigint generated always as identity primary key,question_id uuid not null references questions on delete cascade,
  stage text not null check(stage in ('received','classified','located','matched','observation','synthesized')), event_count integer check(event_count>=0), at timestamptz not null default clock_timestamp()
);
create index network_events_question_idx on network_events(question_id,id);
create table notifications (
  id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,
  notification_type text not null,title text not null,message text not null,question_id uuid references questions on delete cascade,
  read_at timestamptz,created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id,created_at desc);
create table saved_items (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
  question_id uuid references questions on delete cascade,location_id uuid references public_locations on delete cascade,
  created_at timestamptz not null default now(),check(num_nonnulls(question_id,location_id)=1),unique(user_id,question_id),unique(user_id,location_id)
);
create table achievements (
  id uuid primary key default gen_random_uuid(),name text not null unique,description text not null,icon text not null,criteria integer not null
);
insert into achievements(name,description,icon,criteria) values
  ('First Responder','Receive a helpful rating for an observation.','zap',1),
  ('Trusted Observer','Make five contributions marked helpful.','shield',5),
  ('Community Champion','Make twenty contributions marked helpful.','award',20);
create table user_achievements (
  id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,
  achievement_id uuid not null references achievements on delete cascade,awarded_at timestamptz not null default now(),unique(user_id,achievement_id)
);
create table contribution_events (
  id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles on delete cascade,
  event_type text not null,points integer not null check(points>=0),related_entity_id uuid references responses on delete cascade,
  created_at timestamptz not null default now(), unique(user_id,event_type,related_entity_id)
);
create table reports (
  id uuid primary key default gen_random_uuid(),reporter_id uuid references profiles on delete set null,
  reported_entity_type text not null check(reported_entity_type in ('question','response')),reported_entity_id uuid not null,
  question_id uuid not null references questions on delete cascade,reason text not null,status text not null default 'open' check(status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);
create unique index reports_open_unique on reports(reporter_id,reported_entity_type,reported_entity_id) where status='open';
create table response_ratings (
  response_id uuid not null references responses on delete cascade,user_id uuid not null references profiles on delete cascade,
  rating integer not null check(rating between 1 and 5),created_at timestamptz not null default now(),primary key(response_id,user_id)
);
create table user_blocks (
  user_id uuid not null references profiles on delete cascade, blocked_id uuid not null references profiles on delete cascade,
  created_at timestamptz not null default now(),primary key(user_id,blocked_id),check(user_id<>blocked_id)
);
create table audit_logs (
  id bigint generated always as identity primary key,actor_id uuid references profiles on delete set null,
  action text not null,entity_type text not null,entity_id uuid,created_at timestamptz not null default now()
);
create table recent_searches (
  id bigint generated always as identity primary key,user_id uuid not null references profiles on delete cascade,
  text text not null,created_at timestamptz not null default now(),unique(user_id,text)
);
create table api_rate_limits (
  bucket text primary key,hits integer not null, reset_at timestamptz not null
);

create function human_new_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles(id,display_name) values(new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'),''),'Member') || case when char_length(btrim(coalesce(new.raw_user_meta_data->>'display_name','')))=1 then '.' else '' end,70))
  on conflict do nothing;
  insert into public.user_preferences(user_id) values(new.id) on conflict do nothing;
  return new;
end $$;
create trigger human_profile_after_signup after insert on auth.users for each row execute function human_new_profile();
insert into profiles(id) select id from auth.users on conflict do nothing;
insert into user_preferences(user_id) select id from profiles on conflict do nothing;

create function human_is_admin(me uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=me and role='admin' and not suspended);
$$;
create function human_can_moderate(me uuid,c uuid) returns boolean language sql stable security definer set search_path='' as $$
  select public.human_is_admin(me) or exists(select 1 from public.community_members m join public.profiles p on p.id=m.user_id
    where m.user_id=me and m.community_id=c and m.membership_role in ('owner','moderator') and not p.suspended);
$$;
create function human_blocked(me uuid,other uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.user_blocks where (user_id=me and blocked_id=other) or (user_id=other and blocked_id=me));
$$;
create function human_can_read_community(me uuid,c uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=me and not suspended) and exists(select 1 from public.communities co where co.id=c and
    (co.visibility='public' or public.human_is_admin(me) or exists(select 1 from public.community_members m where m.community_id=c and m.user_id=me)));
$$;
create function human_can_read_question(me uuid,qid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.questions q where q.id=qid and public.human_can_read_community(me,q.community_id)
    and (q.status not in ('moderated','draft') or q.author_id=me or public.human_can_moderate(me,q.community_id))
    and not public.human_blocked(me,q.author_id));
$$;
create function human_current_member() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and not suspended)
$$;
create function human_can_read_event(qid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select public.human_can_read_question(auth.uid(),qid)
$$;
create function human_can_read_realtime_community(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
  select public.human_can_read_community(auth.uid(),cid)
$$;

create table activity_signals (
  id uuid primary key default gen_random_uuid(), community_id uuid references communities on delete cascade,
  audience_user uuid references profiles on delete cascade, created_at timestamptz not null default now(),
  check(num_nonnulls(community_id,audience_user)=1)
);
create index signals_created_idx on activity_signals(created_at);
create function human_signal() returns trigger language plpgsql security definer set search_path='' as $$
declare row_data jsonb;
begin
  row_data=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_table_name='questions' then insert into public.activity_signals(community_id) values((row_data->>'community_id')::uuid);
  elsif tg_table_name='notifications' then insert into public.activity_signals(audience_user) values((row_data->>'user_id')::uuid);
  elsif tg_table_name='question_assignments' then insert into public.activity_signals(audience_user) values((row_data->>'responder_id')::uuid);
  end if;
  return null;
end $$;
create trigger questions_signal after insert or update on questions for each row execute function human_signal();
create trigger notices_signal after insert on notifications for each row execute function human_signal();
create trigger assignments_signal after insert or update on question_assignments for each row execute function human_signal();

do $$
declare t text;
begin
  foreach t in array array['profiles','user_preferences','communities','community_members','community_invitations','public_locations','responder_presence','category_rules','app_configuration','questions','question_assignments','responses','response_evidence','evidence_cleanup','synthesized_answers','network_events','notifications','saved_items','achievements','user_achievements','contribution_events','reports','response_ratings','user_blocks','audit_logs','recent_searches','api_rate_limits','activity_signals']
  loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on table public.%I from public, anon, authenticated',t);
  end loop;
end $$;
grant select on activity_signals to authenticated;
create policy signal_read on activity_signals for select to authenticated using (
  (audience_user=auth.uid() and human_current_member()) or (community_id is not null and human_can_read_realtime_community(community_id))
);
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='activity_signals') then
    alter publication supabase_realtime add table public.activity_signals;
  end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('human-api-evidence','human-api-evidence',false,800000,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;

revoke execute on function human_new_profile(),human_is_admin(uuid),human_can_moderate(uuid,uuid),human_blocked(uuid,uuid),human_can_read_community(uuid,uuid),human_can_read_question(uuid,uuid),human_current_member(),human_can_read_event(uuid),human_can_read_realtime_community(uuid),human_signal(),human_queue_evidence_cleanup() from public,anon,authenticated;
grant execute on function human_current_member(),human_can_read_realtime_community(uuid) to authenticated;
commit;
