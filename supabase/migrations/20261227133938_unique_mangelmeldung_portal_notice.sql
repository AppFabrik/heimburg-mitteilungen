create unique index if not exists important_notices_source_mangel_uidx
  on public.important_notices(source_mangel_id)
  where source_mangel_id is not null;
