-- Align the CE catalog tables with version 1.2 of the JSON standard (see
-- nepa_ce_catalog_standard.md), the format CE Explorer also accepts.
--
-- Additive except for three column renames (to the JSON field names) and
-- relaxed NOT NULL constraints where the JSON field is optional. Existing rows
-- are kept. Lists of structured references and deletion marks are stored as
-- jsonb in the same shape as the JSON standard.

begin;

-- Rename a column only when the old name exists and the new one does not, so
-- the migration can be rerun.
create or replace function pg_temp.rename_column(tbl text, old_name text, new_name text)
returns void language plpgsql as $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = tbl and column_name = old_name
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = tbl and column_name = new_name
  ) then
    execute format('alter table public.%I rename column %I to %I', tbl, old_name, new_name);
  end if;
end
$$;

-- 1) Catalog: schema version, coverage and file references.
--    agency.name and the published block are optional in the JSON standard.
alter table public.ce_catalogs
  add column if not exists schema_version text,
  add column if not exists catalog_scope text,
  add column if not exists is_complete_catalog boolean,
  add column if not exists catalog_name text,
  add column if not exists "references" jsonb not null default '[]'::jsonb,
  alter column agency drop not null,
  alter column version drop not null,
  alter column last_updated drop not null,
  alter column current_as_of drop not null;

alter table public.ce_catalogs
  drop constraint if exists ce_catalogs_schema_version_check,
  add constraint ce_catalogs_schema_version_check
    check (schema_version is null or schema_version in ('1.0','1.1','1.2')),
  drop constraint if exists ce_catalogs_catalog_scope_check,
  add constraint ce_catalogs_catalog_scope_check
    check (catalog_scope is null or catalog_scope in ('agency','bureau','program'));

-- 2) Core exclusions: citation, lifecycle, identity, review, references and
--    deletion marks.
select pg_temp.rename_column('ce_exclusions', 'code_or_citation', 'citation');
drop index if exists public.idx_ce_exclusions_code_or_citation;
create index if not exists idx_ce_exclusions_citation on public.ce_exclusions(citation);

alter table public.ce_exclusions
  add column if not exists status_note text,
  add column if not exists effective_from date,
  add column if not exists effective_to date,
  add column if not exists identity_status text,
  add column if not exists identity_issuer text,
  add column if not exists identity_issuance_reference jsonb,
  add column if not exists legacy_ids text[] not null default '{}',
  add column if not exists review_status text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewing_organization text,
  add column if not exists review_notes text,
  add column if not exists "references" jsonb not null default '[]'::jsonb,
  add column if not exists ce_core_annotations jsonb;

alter table public.ce_exclusions
  drop constraint if exists ce_exclusions_identity_status_check,
  add constraint ce_exclusions_identity_status_check
    check (identity_status is null or identity_status in ('bootstrap','ceq_issued','provisional')),
  drop constraint if exists ce_exclusions_review_status_check,
  add constraint ce_exclusions_review_status_check
    check (review_status is null or review_status in ('unreviewed','reviewed')),
  drop constraint if exists ce_exclusions_effective_dates_check,
  add constraint ce_exclusions_effective_dates_check
    check (effective_from is null or effective_to is null or effective_from <= effective_to);

create index if not exists idx_ce_exclusions_status on public.ce_exclusions(status);

-- 3) Details: separate display title and shared section heading; the
--    per-CE link becomes the optional source_url.
select pg_temp.rename_column('ce_exclusion_details', 'link', 'source_url');

alter table public.ce_exclusion_details
  add column if not exists display_title text,
  add column if not exists section_header text,
  add column if not exists section_header_id text,
  alter column header drop not null,
  alter column source_url drop not null;

create index if not exists idx_ce_exclusion_details_section_header_id
  on public.ce_exclusion_details(section_header_id);

-- 4) Conditions and extraordinary circumstances: optional shared IDs,
--    requirement type and references. A shared ID repeats the same
--    definition on each exclusion it applies to.
alter table public.ce_exclusion_conditions
  add column if not exists condition_id text,
  add column if not exists requirement_type text,
  add column if not exists "references" jsonb not null default '[]'::jsonb;

alter table public.ce_exclusion_conditions
  drop constraint if exists ce_exclusion_conditions_requirement_type_check,
  add constraint ce_exclusion_conditions_requirement_type_check
    check (requirement_type is null or requirement_type in (
      'application_condition',
      'application_procedure',
      'interpretive_guidance',
      'documentation_requirement'
    ));

create index if not exists idx_ce_exclusion_conditions_condition_id
  on public.ce_exclusion_conditions(condition_id);

alter table public.ce_exclusion_extraordinary_circumstances
  add column if not exists extraordinary_circumstance_id text,
  add column if not exists "references" jsonb not null default '[]'::jsonb;

create index if not exists idx_ce_exclusion_ec_circumstance_id
  on public.ce_exclusion_extraordinary_circumstances(extraordinary_circumstance_id);

-- 5) Adoption: the adopted text snapshot and adoption details.
--    adopted_text is required by the JSON standard; it is nullable here only so
--    existing rows survive the migration.
select pg_temp.rename_column('ce_adoption_relationships', 'adopted_notes', 'notes');

alter table public.ce_adoption_relationships
  add column if not exists adopted_text text,
  add column if not exists adopted_from_citation text,
  add column if not exists adoption_scope text,
  add column if not exists adopted_from_locator text,
  add column if not exists adopted_from_version text,
  add column if not exists adoption_date date,
  add column if not exists adoption_notice_date date,
  add column if not exists adoption_notice_url text,
  add column if not exists adoption_authority_citation text,
  add column if not exists effective_from date,
  add column if not exists effective_to date,
  add column if not exists "references" jsonb not null default '[]'::jsonb,
  add column if not exists adopted_text_annotations jsonb,
  alter column adopted_from_agency drop not null;

alter table public.ce_adoption_relationships
  drop constraint if exists ce_adoption_relationships_scope_check,
  add constraint ce_adoption_relationships_scope_check
    check (adoption_scope is null or adoption_scope in ('full','partial','modified')),
  drop constraint if exists ce_adoption_relationships_partial_locator_check,
  add constraint ce_adoption_relationships_partial_locator_check
    check (adoption_scope is distinct from 'partial' or adopted_from_locator is not null),
  drop constraint if exists ce_adoption_relationships_effective_dates_check,
  add constraint ce_adoption_relationships_effective_dates_check
    check (effective_from is null or effective_to is null or effective_from <= effective_to);

-- One lineage record per adopted exclusion, as in the JSON standard.
create unique index if not exists uq_ce_adoption_relationships_exclusion
  on public.ce_adoption_relationships(ce_exclusion_id);

-- 6) Classifications are a PIC overlay, not part of an agency catalog. The
--    table is kept for deployments that store PIC's category and tags.
comment on table public.ce_exclusion_classifications is
  'PIC classification overlay (category and tags). Not part of the agency catalog standard.';

commit;
