-- Upgrade databases created with the original CE catalog draft.

begin;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ce_exclusions'
      and column_name = 'exclusion_uuid'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ce_exclusions'
      and column_name = 'source_exclusion_id'
  ) then
    alter table public.ce_exclusions
      rename column exclusion_uuid to source_exclusion_id;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ce_adoption_relationships'
      and column_name = 'adopted_from_uuid'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ce_adoption_relationships'
      and column_name = 'adopted_from_source_exclusion_id'
  ) then
    alter table public.ce_adoption_relationships
      rename column adopted_from_uuid to adopted_from_source_exclusion_id;
  end if;
end
$$;

commit;
