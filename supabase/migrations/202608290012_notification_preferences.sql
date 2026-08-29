create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  likes boolean not null default true,
  comments boolean not null default true,
  community boolean not null default true,
  push_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "Members manage notification preferences" on public.notification_preferences;
create policy "Members manage notification preferences" on public.notification_preferences
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.notify_post_interaction()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  owner_id uuid;
  wants_notice boolean;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  if owner_id is null or owner_id = new.user_id then return new; end if;

  select coalesce(p.likes, true) into wants_notice
  from public.notification_preferences p
  where p.user_id = owner_id;

  if coalesce(wants_notice, true) then
    insert into public.notifications (recipient_id, actor_id, post_id, kind, message)
    values (owner_id, new.user_id, new.post_id, 'like', 'Someone carried your thought forward.');
  end if;
  return new;
end;
$$;

create or replace function public.notify_post_comment()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  owner_id uuid;
  wants_notice boolean;
begin
  select author_id into owner_id from public.posts where id = new.post_id;
  if owner_id is null or owner_id = new.author_id then return new; end if;

  select coalesce(p.comments, true) into wants_notice
  from public.notification_preferences p
  where p.user_id = owner_id;

  if coalesce(wants_notice, true) then
    insert into public.notifications (recipient_id, actor_id, post_id, kind, message)
    values (owner_id, new.author_id, new.post_id, 'comment', 'Someone joined the conversation on your thought.');
  end if;
  return new;
end;
$$;
