drop policy if exists "mangelmeldung public only after portal publication" on public.mangelmeldung_redaktion;
revoke select on public.mangelmeldung_redaktion from anon;
drop policy if exists "mangelmeldung updates public" on public.mangelmeldung_status_updates;
create policy "mangelmeldung updates public"
  on public.mangelmeldung_status_updates for select to anon, authenticated
  using (
    is_public = true
    and exists (
      select 1 from public.important_notices n
      where n.source_mangel_id = mangelmeldung_status_updates.editorial_id
        and n.status = 'published'
        and (n.expires_at is null or n.expires_at >= current_date)
    )
  );
