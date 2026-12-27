alter table public.news_posts
  add column if not exists social_facebook_post_id text,
  add column if not exists social_instagram_media_id text,
  add column if not exists social_facebook_published_at timestamptz,
  add column if not exists social_instagram_published_at timestamptz,
  add column if not exists social_publish_state text not null default 'not_requested',
  add column if not exists social_publish_error text,
  add column if not exists whatsapp_text text;

alter table public.important_notices
  add column if not exists social_facebook_post_id text,
  add column if not exists social_instagram_media_id text,
  add column if not exists social_facebook_published_at timestamptz,
  add column if not exists social_instagram_published_at timestamptz,
  add column if not exists social_publish_state text not null default 'not_requested',
  add column if not exists social_publish_error text,
  add column if not exists whatsapp_text text,
  add column if not exists source_mangel_id uuid;

alter table public.mangelmeldung_redaktion
  add column if not exists publication_title text not null default '',
  add column if not exists publication_teaser text not null default '',
  add column if not exists publication_body text not null default '',
  add column if not exists image_path text,
  add column if not exists social_publish boolean not null default false,
  add column if not exists portal_notice_id uuid,
  add column if not exists push_notified_at timestamptz;

alter table public.important_notices
  add constraint important_notices_source_mangel_id_fkey
  foreign key (source_mangel_id) references public.mangelmeldung_redaktion(id) on delete set null;

alter table public.mangelmeldung_redaktion
  add constraint mangelmeldung_redaktion_portal_notice_id_fkey
  foreign key (portal_notice_id) references public.important_notices(id) on delete set null;

alter table public.news_posts
  add constraint news_posts_social_publish_state_check
  check (social_publish_state in ('not_requested','pending','partial','published','failed'));

alter table public.important_notices
  add constraint important_notices_social_publish_state_check
  check (social_publish_state in ('not_requested','pending','partial','published','failed'));

create index if not exists mangelmeldung_redaktion_portal_notice_idx
  on public.mangelmeldung_redaktion(portal_notice_id) where portal_notice_id is not null;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_secret text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon;
grant select,insert,update,delete on public.push_subscriptions to authenticated;
drop policy if exists "Editors manage own push subscriptions" on public.push_subscriptions;
create policy "Editors manage own push subscriptions"
  on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid()) and (select private.is_admin()))
  with check (user_id = (select auth.uid()) and (select private.is_admin()));

create table if not exists public.push_config (
  id smallint primary key check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.push_config from public, anon, authenticated;
grant all on public.push_config to service_role;

drop policy if exists "mangelmeldung public status" on public.mangelmeldung_redaktion;
create policy "mangelmeldung public only after portal publication"
  on public.mangelmeldung_redaktion for select to anon, authenticated
  using (portal_notice_id is not null);

drop policy if exists "mangelmeldung updates public" on public.mangelmeldung_status_updates;
create policy "mangelmeldung updates public"
  on public.mangelmeldung_status_updates for select to anon, authenticated
  using (
    is_public = true
    and exists (
      select 1 from public.mangelmeldung_redaktion r
      where r.id = mangelmeldung_status_updates.editorial_id
        and r.portal_notice_id is not null
    )
  );

grant select on public.mangelmeldung_redaktion to anon, authenticated;
grant select on public.mangelmeldung_status_updates to anon, authenticated;
