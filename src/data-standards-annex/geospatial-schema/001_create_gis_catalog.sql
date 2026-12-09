-- GIS Catalog schema: Resource Areas, Data Layers, Policy Statements
-- Plain PostgreSQL 13 or later: gen_random_uuid() is built in, so no extension is needed.

begin;

-- 1) Resource areas (controlled vocabulary)
create table if not exists public.resource_areas (
  resource_area_id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  parent_id uuid references public.resource_areas(resource_area_id) on delete set null,
  status text not null default 'active' check (status in ('active','deprecated','retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2) Data layers (main entity)
create table if not exists public.data_layers (
  data_layer_id uuid primary key default gen_random_uuid(),

  -- concept mapping
  resource_area_id uuid references public.resource_areas(resource_area_id) on delete set null,

  data_name text not null,
  data_layer_name text not null,

  primary_bool boolean not null default false,
  primary_id text,

  source text not null,

  description text not null,

  last_updated timestamptz not null,

  quality_description text,

  layer_owner_org text not null,
  layer_system text,

  geometry_type text check (geometry_type in ('point','line','polygon','raster','table','mixed')),
  spatial_reference text,
  scale_or_resolution text,
  update_cadence text check (update_cadence in ('daily','weekly','monthly','quarterly','annually','ad_hoc','unknown')),

  use_constraints jsonb not null default '{}'::jsonb,

  access_notes text,
  screening_notes text,

  access_endpoints jsonb not null default '[]'::jsonb,
  screening_endpoints jsonb not null default '[]'::jsonb,

  keywords text[] not null default '{}',

  status text not null default 'active' check (status in ('active','deprecated','retired')),
  supersedes_layer_id uuid references public.data_layers(data_layer_id) on delete set null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint data_layers_primary_id_key unique (primary_id)
);

create index if not exists idx_data_layers_resource_area_id on public.data_layers(resource_area_id);
create index if not exists idx_data_layers_primary_bool on public.data_layers(primary_bool);
create index if not exists idx_data_layers_keywords_gin on public.data_layers using gin (keywords);
create index if not exists idx_data_layers_access_endpoints_gin on public.data_layers using gin (access_endpoints);
create index if not exists idx_data_layers_screening_endpoints_gin on public.data_layers using gin (screening_endpoints);

-- 3) Policy statements (child entity)
create table if not exists public.policy_statements (
  policy_id uuid primary key default gen_random_uuid(),
  data_layer_id uuid not null references public.data_layers(data_layer_id) on delete cascade,

  policy_name text not null,
  jurisdiction text not null,
  organization text not null,

  description text,
  reference text not null,
  narrative text not null,

  process_model text,

  -- machine condition
  trigger_type text not null check (trigger_type in ('intersect','within_distance','attribute_predicate','compound')),
  intersect_required boolean not null default false,
  buffer_distance_m numeric check (buffer_distance_m is null or buffer_distance_m >= 0),

  -- JsonLogic predicate
  predicate jsonb,
  predicate_required boolean not null default false,

  -- DMN optional
  dmmn_ref text,
  dmmn_inline jsonb,

  status text not null default 'active' check (status in ('active','deprecated','retired')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint policy_within_distance_requires_buffer
    check (trigger_type <> 'within_distance' or (buffer_distance_m is not null and buffer_distance_m > 0)),

  constraint policy_predicate_required_has_predicate
    check (predicate_required = false or predicate is not null),

  constraint policy_statements_identity_key
    unique (data_layer_id, policy_name, jurisdiction, organization)
);

create index if not exists idx_policy_statements_layer on public.policy_statements(data_layer_id);
create index if not exists idx_policy_statements_process_model on public.policy_statements(process_model);
create index if not exists idx_policy_statements_predicate_gin on public.policy_statements using gin (predicate);

commit;
