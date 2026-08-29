alter table public.profiles
  add column if not exists is_discoverable boolean not null default false;

alter table public.notifications
  add column if not exists push_sent_at timestamptz;

drop policy if exists "Moderators read actions" on public.moderation_actions;
create policy "Moderators and affected members read actions" on public.moderation_actions
  for select to authenticated using (public.is_moderator() or (select auth.uid()) = target_user_id);

create table if not exists public.muted_topics (
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null check (char_length(topic) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (user_id, topic)
);

create table if not exists public.outreach_events (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(title) between 3 and 100),
  summary text not null check (char_length(summary) between 10 and 600),
  partner_name text not null check (char_length(partner_name) between 2 and 100),
  public_location text not null check (char_length(public_location) between 2 and 120),
  private_address text check (char_length(private_address) <= 240),
  starts_at timestamptz,
  capacity integer not null default 12 check (capacity between 1 and 500),
  volunteer_count integer not null default 0,
  status text not null default 'planning' check (status in ('planning', 'confirmed', 'completed', 'cancelled')),
  needs jsonb not null default '[]'::jsonb,
  safeguarding_note text not null default 'Approved volunteers receive private safeguarding and arrival details after confirmation.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.outreach_volunteers (
  event_id uuid not null references public.outreach_events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'waitlisted', 'attended', 'declined')),
  emergency_contact_name text not null check (char_length(emergency_contact_name) between 2 and 100),
  emergency_contact_phone text not null check (char_length(emergency_contact_phone) between 5 and 30),
  safeguarding_acknowledged_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  target_user_id uuid references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'misinformation', 'hate', 'sexual', 'danger', 'other')),
  details text check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  check (num_nonnulls(post_id, comment_id, target_user_id) = 1)
);

create unique index if not exists content_reports_post_unique on public.content_reports(reporter_id, post_id) where post_id is not null;
create unique index if not exists content_reports_comment_unique on public.content_reports(reporter_id, comment_id) where comment_id is not null;
create unique index if not exists content_reports_user_unique on public.content_reports(reporter_id, target_user_id) where target_user_id is not null;
create index if not exists outreach_events_status_start_idx on public.outreach_events(status, starts_at);
create index if not exists content_reports_status_created_idx on public.content_reports(status, created_at desc);

alter table public.muted_topics enable row level security;
alter table public.outreach_events enable row level security;
alter table public.outreach_volunteers enable row level security;
alter table public.content_reports enable row level security;

create policy "Members manage muted topics" on public.muted_topics for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Public reads confirmed outreach" on public.outreach_events for select to anon, authenticated
  using (status in ('confirmed', 'completed') or public.is_moderator());
create policy "Moderators create outreach" on public.outreach_events for insert to authenticated
  with check (public.is_moderator() and created_by = (select auth.uid()));
create policy "Moderators update outreach" on public.outreach_events for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());
create policy "Moderators delete outreach" on public.outreach_events for delete to authenticated
  using (public.is_moderator());
create policy "Members read their volunteer record" on public.outreach_volunteers for select to authenticated
  using ((select auth.uid()) = user_id or public.is_moderator());
create policy "Members request volunteer places" on public.outreach_volunteers for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'requested');
create policy "Members withdraw volunteer request" on public.outreach_volunteers for delete to authenticated
  using ((select auth.uid()) = user_id and status in ('requested', 'waitlisted'));
create policy "Moderators update volunteer records" on public.outreach_volunteers for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());
create policy "Members create content reports" on public.content_reports for insert to authenticated
  with check (
    (select auth.uid()) = reporter_id
    and coalesce(target_user_id, (select author_id from public.posts where id = post_id), (select author_id from public.comments where id = comment_id)) <> (select auth.uid())
  );
create policy "Members read their content reports" on public.content_reports for select to authenticated
  using ((select auth.uid()) = reporter_id or public.is_moderator());
create policy "Moderators update content reports" on public.content_reports for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());

revoke update on public.profiles from authenticated;
grant update (display_name, avatar_url, bio, is_discoverable, updated_at) on public.profiles to authenticated;

create or replace function public.search_speakup(search_term text, result_limit integer default 30, result_offset integer default 0)
returns table (
  id uuid, created_at timestamptz, author_id uuid, topic text, body text, quote text,
  is_anonymous boolean, rank real
)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.created_at, p.author_id, p.topic, p.body, p.quote, p.is_anonymous,
    ts_rank_cd(
      setweight(to_tsvector('english', coalesce(p.topic, '')), 'A') ||
      setweight(to_tsvector('english', coalesce(p.quote, '')), 'B') ||
      setweight(to_tsvector('english', coalesce(p.body, '')), 'C'),
      websearch_to_tsquery('english', search_term)
    )::real as rank
  from public.posts p
  where p.moderation_status = 'visible'
    and (
      (setweight(to_tsvector('english', coalesce(p.topic, '')), 'A') ||
       setweight(to_tsvector('english', coalesce(p.quote, '')), 'B') ||
       setweight(to_tsvector('english', coalesce(p.body, '')), 'C'))
      @@ websearch_to_tsquery('english', search_term)
    )
  order by rank desc, p.created_at desc
  limit least(greatest(result_limit, 1), 50)
  offset greatest(result_offset, 0);
$$;

create or replace function public.search_discoverable_profiles(search_term text, result_limit integer default 12)
returns table (id uuid, display_name text, bio text)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.display_name, p.bio
  from public.profiles p
  where p.is_discoverable = true
    and p.account_status = 'active'
    and (p.display_name ilike '%' || search_term || '%' or coalesce(p.bio, '') ilike '%' || search_term || '%')
  order by case when lower(p.display_name) = lower(search_term) then 0 else 1 end, p.display_name
  limit least(greatest(result_limit, 1), 25);
$$;

grant execute on function public.search_speakup(text, integer, integer) to anon, authenticated;
grant execute on function public.search_discoverable_profiles(text, integer) to anon, authenticated;

create or replace function public.refresh_outreach_volunteer_count()
returns trigger language plpgsql security definer set search_path = '' as $$
declare target_event uuid;
begin
  target_event := coalesce(new.event_id, old.event_id);
  update public.outreach_events
  set volunteer_count = (
    select count(*) from public.outreach_volunteers
    where event_id = target_event and status in ('requested', 'confirmed', 'attended')
  )
  where id = target_event;
  return coalesce(new, old);
end;
$$;

create trigger outreach_volunteer_count_changed
after insert or update or delete on public.outreach_volunteers
for each row execute procedure public.refresh_outreach_volunteer_count();

create or replace function public.enforce_community_rate_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare recent_count integer;
begin
  if tg_table_name = 'posts' then
    select count(*) into recent_count from public.posts where author_id = new.author_id and created_at > now() - interval '1 hour';
    if recent_count >= 10 then raise exception 'Post limit reached. Take a breath and try again later.'; end if;
  elsif tg_table_name = 'comments' then
    select count(*) into recent_count from public.comments where author_id = new.author_id and created_at > now() - interval '1 hour';
    if recent_count >= 60 then raise exception 'Response limit reached. Try again later.'; end if;
  elsif tg_table_name = 'content_reports' then
    select count(*) into recent_count from public.content_reports where reporter_id = new.reporter_id and created_at > now() - interval '1 day';
    if recent_count >= 20 then raise exception 'Daily report limit reached.'; end if;
  end if;
  return new;
end;
$$;

create trigger posts_rate_limit before insert on public.posts for each row execute procedure public.enforce_community_rate_limit();
create trigger comments_rate_limit before insert on public.comments for each row execute procedure public.enforce_community_rate_limit();
create trigger reports_rate_limit before insert on public.content_reports for each row execute procedure public.enforce_community_rate_limit();
