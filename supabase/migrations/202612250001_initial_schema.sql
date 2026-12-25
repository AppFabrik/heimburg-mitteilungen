-- Initial schema for Heimburg Mitteilungen
-- All public-schema tables use RLS. Only published content is readable publicly.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.news_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  teaser text not null default '' check (char_length(teaser) <= 280),
  body text not null default '',
  image_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.important_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '',
  image_path text,
  priority smallint not null default 2 check (priority between 1 and 3),
  expires_at date,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists news_posts_public_idx on public.news_posts (published_at desc) where status = 'published';
create index if not exists important_notices_public_idx on public.important_notices (expires_at, priority) where status = 'published';
create index if not exists news_posts_created_by_idx on public.news_posts(created_by);
create index if not exists important_notices_created_by_idx on public.important_notices(created_by);

alter table public.admin_users enable row level security;
alter table public.news_posts enable row level security;
alter table public.important_notices enable row level security;

create policy "Admins can read their own admin record"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Published news is public and admins can read all"
  on public.news_posts for select to anon, authenticated
  using (status = 'published' or (select exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))));

create policy "Admins can insert news"
  on public.news_posts for insert to authenticated
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
create policy "Admins can update news"
  on public.news_posts for update to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
create policy "Admins can delete news"
  on public.news_posts for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

create policy "Current notices are public and admins can read all"
  on public.important_notices for select to anon, authenticated
  using ((status = 'published' and (expires_at is null or expires_at >= current_date))
    or (select exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))));

create policy "Admins can insert notices"
  on public.important_notices for insert to authenticated
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
create policy "Admins can update notices"
  on public.important_notices for update to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
create policy "Admins can delete notices"
  on public.important_notices for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

grant select on public.admin_users to authenticated;
grant select on public.news_posts to anon, authenticated;
grant insert, update, delete on public.news_posts to authenticated;
grant select on public.important_notices to anon, authenticated;
grant insert, update, delete on public.important_notices to authenticated;

-- Supabase may create this helper when automatic RLS is enabled.
-- It is not part of the application API and must not be callable by API roles.
revoke all on function public.rls_auto_enable() from public;
revoke all on function public.rls_auto_enable() from anon;
revoke all on function public.rls_auto_enable() from authenticated;


-- Public image delivery with editor-only upload, replacement and deletion.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mitteilungen-bilder','mitteilungen-bilder',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true, file_size_limit=10485760, allowed_mime_types=array['image/jpeg','image/png','image/webp'];

create policy "Public can view published media"
on storage.objects for select to anon, authenticated
using (bucket_id = 'mitteilungen-bilder');

create policy "Editors can upload media"
on storage.objects for insert to authenticated
with check (bucket_id = 'mitteilungen-bilder' and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

create policy "Editors can update media"
on storage.objects for update to authenticated
using (bucket_id = 'mitteilungen-bilder' and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
with check (bucket_id = 'mitteilungen-bilder' and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

create policy "Editors can delete media"
on storage.objects for delete to authenticated
using (bucket_id = 'mitteilungen-bilder' and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end $$;
revoke all on function public.set_updated_at() from public, anon, authenticated;
drop trigger if exists news_posts_set_updated_at on public.news_posts;
create trigger news_posts_set_updated_at before update on public.news_posts for each row execute function public.set_updated_at();
drop trigger if exists important_notices_set_updated_at on public.important_notices;
create trigger important_notices_set_updated_at before update on public.important_notices for each row execute function public.set_updated_at();


-- Each self-registered account is an equal editor.
-- The trigger is the only caller; its function lives outside exposed schemas.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create or replace function private.add_registered_editor()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.admin_users (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.add_registered_editor() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_add_editor on auth.users;
create trigger on_auth_user_created_add_editor
after insert on auth.users
for each row execute function private.add_registered_editor();
