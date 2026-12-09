-- Add versioned catalogue profiles and memberships for multi-catalogue clients.
-- Operational layers may be shared; candidates and data needs remain distinct
-- from executable data_layers.

begin;

create table if not exists public.catalogue_versions (
  catalog_id text not null,
  catalog_version text not null,
  name text not null,
  organization text not null,
  description text not null,
  catalogue_type text not null check (
    catalogue_type in ('screening', 'research', 'hybrid')
  ),
  authority_references jsonb not null default '[]'::jsonb
    check (jsonb_typeof(authority_references) = 'array'),
  default_loaded boolean not null default false,
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object'),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (catalog_id, catalog_version)
);

create table if not exists public.catalogue_layer_memberships (
  catalog_id text not null,
  catalog_version text not null,
  entry_id text not null,
  record_type text not null check (
    record_type in ('operational_layer', 'dataset_candidate', 'data_need')
  ),
  operational_data_layer_id uuid
    references public.data_layers(data_layer_id) on delete restrict,
  source_references text[] not null default '{}',
  screening_readiness text not null check (
    screening_readiness in ('ready', 'not_ready', 'not_screenable')
  ),
  readiness_message text not null,
  data_gaps text[] not null default '{}',
  entry_snapshot jsonb not null check (jsonb_typeof(entry_snapshot) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (catalog_id, catalog_version, entry_id),
  foreign key (catalog_id, catalog_version)
    references public.catalogue_versions(catalog_id, catalog_version)
    on delete cascade,
  constraint catalogue_layer_operational_target check (
    (
      record_type = 'operational_layer'
      and screening_readiness = 'ready'
      and operational_data_layer_id is not null
    )
    or
    (
      record_type in ('dataset_candidate', 'data_need')
      and screening_readiness in ('not_ready', 'not_screenable')
      and operational_data_layer_id is null
    )
  ),
  constraint catalogue_layer_data_need_readiness check (
    record_type <> 'data_need' or screening_readiness = 'not_screenable'
  )
);

alter table public.policy_statements
  add column if not exists catalog_id text,
  add column if not exists catalog_version text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.policy_statements'::regclass
      and conname = 'policy_statements_catalogue_pair'
  ) then
    alter table public.policy_statements
      add constraint policy_statements_catalogue_pair check (
        (catalog_id is null and catalog_version is null)
        or
        (catalog_id is not null and catalog_version is not null)
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.policy_statements'::regclass
      and conname = 'policy_statements_catalogue_fk'
  ) then
    alter table public.policy_statements
      add constraint policy_statements_catalogue_fk
      foreign key (catalog_id, catalog_version)
      references public.catalogue_versions(catalog_id, catalog_version)
      on delete restrict;
  end if;
end
$$;

create index if not exists idx_catalogue_layer_operational
  on public.catalogue_layer_memberships(operational_data_layer_id);
create index if not exists idx_catalogue_layer_readiness
  on public.catalogue_layer_memberships(
    catalog_id,
    catalog_version,
    screening_readiness
  );
create index if not exists idx_catalogue_layer_data_gaps_gin
  on public.catalogue_layer_memberships using gin (data_gaps);
create index if not exists idx_policy_statements_catalogue
  on public.policy_statements(catalog_id, catalog_version);

comment on table public.catalogue_versions is
  'Versioned catalogue profiles loadable by a multi-catalogue screening client.';
comment on table public.catalogue_layer_memberships is
  'Catalogue entries for shared operational layers, dataset candidates, and documented data needs.';
comment on column public.catalogue_layer_memberships.data_gaps is
  'Extensible catalogue-defined gap codes, independent of screening readiness.';
comment on column public.policy_statements.catalog_id is
  'Catalogue profile that owns this interpretation. Null only for legacy unscoped policies.';

commit;
