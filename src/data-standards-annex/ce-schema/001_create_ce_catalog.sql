-- Categorical Exclusions (CE) catalog schema
-- Designed to support both flat and relational CE JSON representations.
-- Plain PostgreSQL 13 or later: gen_random_uuid() is built in, so no extension is needed.

begin;

-- 1) CE catalog metadata (one row per agency/version snapshot)
create table if not exists public.ce_catalogs (
  ce_catalog_id uuid primary key default gen_random_uuid(),

  agency text not null,
  agency_abbreviation text not null,
  legal_reference_citation text not null,
  legal_reference_link text,

  version text not null,
  last_updated date not null,
  current_as_of date not null,

  status text not null default 'active' check (status in ('active','deprecated','retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (agency_abbreviation, version)
);

create index if not exists idx_ce_catalogs_agency_abbrev on public.ce_catalogs(agency_abbreviation);
create index if not exists idx_ce_catalogs_status on public.ce_catalogs(status);

-- 2) Core categorical exclusions
create table if not exists public.ce_exclusions (
  ce_exclusion_id uuid primary key default gen_random_uuid(),
  ce_catalog_id uuid not null references public.ce_catalogs(ce_catalog_id) on delete cascade,

  source_exclusion_id text not null,
  code_or_citation text,
  ce_core text not null,
  adopted boolean not null default false,

  status text not null default 'active' check (status in ('active','deprecated','retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (ce_catalog_id, source_exclusion_id)
);

create index if not exists idx_ce_exclusions_catalog_id on public.ce_exclusions(ce_catalog_id);
create index if not exists idx_ce_exclusions_adopted on public.ce_exclusions(adopted);
create index if not exists idx_ce_exclusions_code_or_citation on public.ce_exclusions(code_or_citation);

-- 3) Exclusion detail (1:1 optional)
create table if not exists public.ce_exclusion_details (
  ce_exclusion_detail_id uuid primary key default gen_random_uuid(),
  ce_exclusion_id uuid not null references public.ce_exclusions(ce_exclusion_id) on delete cascade,

  header text not null,
  intro_text text,
  link text not null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (ce_exclusion_id)
);

create index if not exists idx_ce_exclusion_details_header on public.ce_exclusion_details(header);

-- 4) Conditions (1:many)
create table if not exists public.ce_exclusion_conditions (
  ce_exclusion_condition_id uuid primary key default gen_random_uuid(),
  ce_exclusion_id uuid not null references public.ce_exclusions(ce_exclusion_id) on delete cascade,

  condition_text text not null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (ce_exclusion_id, condition_text)
);

create index if not exists idx_ce_exclusion_conditions_exclusion_id on public.ce_exclusion_conditions(ce_exclusion_id);

-- 5) Extraordinary circumstances (1:many)
create table if not exists public.ce_exclusion_extraordinary_circumstances (
  ce_exclusion_ec_id uuid primary key default gen_random_uuid(),
  ce_exclusion_id uuid not null references public.ce_exclusions(ce_exclusion_id) on delete cascade,

  circumstance_text text not null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (ce_exclusion_id, circumstance_text)
);

create index if not exists idx_ce_exclusion_ec_exclusion_id on public.ce_exclusion_extraordinary_circumstances(ce_exclusion_id);

-- 6) Classification/tags (1:many)
create table if not exists public.ce_exclusion_classifications (
  ce_exclusion_classification_id uuid primary key default gen_random_uuid(),
  ce_exclusion_id uuid not null references public.ce_exclusions(ce_exclusion_id) on delete cascade,

  category text,
  tag text,
  tags text[] not null default '{}',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint ce_exclusion_classification_requires_value
    check (category is not null or tag is not null or cardinality(tags) > 0),
  unique (ce_exclusion_id, category, tag, tags)
);

create index if not exists idx_ce_exclusion_classifications_exclusion_id on public.ce_exclusion_classifications(ce_exclusion_id);
create index if not exists idx_ce_exclusion_classifications_category on public.ce_exclusion_classifications(category);
create index if not exists idx_ce_exclusion_classifications_tags_gin on public.ce_exclusion_classifications using gin (tags);

-- 7) Adoption relationships (1:many)
create table if not exists public.ce_adoption_relationships (
  ce_adoption_relationship_id uuid primary key default gen_random_uuid(),
  ce_exclusion_id uuid not null references public.ce_exclusions(ce_exclusion_id) on delete cascade,

  adopted_from_agency text not null,
  adopted_from_agency_abbreviation text not null,
  adopted_from_source_exclusion_id text not null,
  adopted_notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (
    ce_exclusion_id,
    adopted_from_agency_abbreviation,
    adopted_from_source_exclusion_id
  )
);

create index if not exists idx_ce_adoption_relationships_exclusion_id on public.ce_adoption_relationships(ce_exclusion_id);
create index if not exists idx_ce_adoption_relationships_from_agency_abbrev on public.ce_adoption_relationships(adopted_from_agency_abbreviation);

commit;
