-- Add natural keys used by the idempotent GIS example seed.
-- Constraint creation intentionally fails when duplicates already exist so an
-- operator can review them rather than having this migration delete data.

begin;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.data_layers'::regclass
      and conname = 'data_layers_primary_id_key'
  ) then
    alter table public.data_layers
      add constraint data_layers_primary_id_key unique (primary_id);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.policy_statements'::regclass
      and conname = 'policy_statements_identity_key'
  ) then
    alter table public.policy_statements
      add constraint policy_statements_identity_key
      unique (data_layer_id, policy_name, jurisdiction, organization);
  end if;
end
$$;

commit;
