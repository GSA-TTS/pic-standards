-- Store agency tags (schema version 1.3 of the CE standard, section 4.8) and
-- load them. Run after 001 to 004. Rerunnable.
--
-- Additive: version 1.0 to 1.2 catalogs load as before, with no tags. The
-- ce_exclusion_classifications table (PIC's category and tags) is unchanged;
-- agency tags are kept apart from it.
--
-- This replaces ce_load_catalog from 004 with a version that also loads the
-- file's tags. Like 004, it does not validate the document: check it with
-- npm run check:ce first. A tag on a CE that names an undefined tag_id would
-- fail the check constraint below.

begin;

-- 1) Accept schema version 1.3.
alter table public.ce_catalogs
  drop constraint if exists ce_catalogs_schema_version_check,
  add constraint ce_catalogs_schema_version_check
    check (schema_version is null or schema_version in ('1.0','1.1','1.2','1.3'));

-- 2) Tag definitions: the file's top-level tags list, one row per tag.
create table if not exists public.ce_catalog_tags (
  ce_catalog_tag_id uuid primary key default gen_random_uuid(),
  ce_catalog_id uuid not null references public.ce_catalogs(ce_catalog_id) on delete cascade,

  tag_id text not null,
  name text not null,
  category text,
  description text,
  position integer not null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (ce_catalog_id, tag_id)
);

create index if not exists idx_ce_catalog_tags_category on public.ce_catalog_tags(category);

comment on table public.ce_catalog_tags is
  'An agency''s tag definitions from its CE file (tags). Scoped to the catalog: tag_id means nothing outside it.';

-- 3) Tags on a CE: each row is a defined tag (ce_catalog_tag_id) or a free-text
--    tag (name), never both. position keeps the file's order.
create table if not exists public.ce_exclusion_tags (
  ce_exclusion_tag_id uuid primary key default gen_random_uuid(),
  ce_exclusion_id uuid not null references public.ce_exclusions(ce_exclusion_id) on delete cascade,

  ce_catalog_tag_id uuid references public.ce_catalog_tags(ce_catalog_tag_id) on delete cascade,
  name text,
  position integer not null,

  created_at timestamptz not null default now(),

  constraint ce_exclusion_tags_one_kind check ((ce_catalog_tag_id is null) <> (name is null)),
  unique (ce_exclusion_id, ce_catalog_tag_id),
  unique (ce_exclusion_id, name)
);

create index if not exists idx_ce_exclusion_tags_catalog_tag on public.ce_exclusion_tags(ce_catalog_tag_id);
create index if not exists idx_ce_exclusion_tags_name on public.ce_exclusion_tags(name);

comment on table public.ce_exclusion_tags is
  'Tags an agency applies to one CE in its file (core_exclusions[].tags): a defined tag or a free-text name.';

-- 4) Load tags with the rest of the catalog.
create or replace function public.ce_load_catalog(doc jsonb)
returns uuid
language plpgsql
as $$
declare
  catalog_id uuid;
  tables jsonb := doc -> 'categorical_exclusions';
begin
  insert into public.ce_catalogs (
    agency,
    agency_abbreviation,
    legal_reference_citation,
    legal_reference_link,
    version,
    last_updated,
    current_as_of,
    schema_version,
    catalog_scope,
    is_complete_catalog,
    catalog_name,
    "references"
  )
  values (
    doc #>> '{agency,name}',
    doc #>> '{agency,abbreviation}',
    doc #>> '{agency,legal_reference,citation}',
    doc #>> '{agency,legal_reference,url}',
    doc #>> '{published,version}',
    (doc #>> '{published,last_updated}')::date,
    (doc #>> '{published,current_as_of}')::date,
    doc ->> 'schema_version',
    doc #>> '{catalog,scope}',
    (doc #>> '{catalog,is_complete_catalog}')::boolean,
    doc #>> '{catalog,name}',
    coalesce(doc -> 'references', '[]'::jsonb)
  )
  on conflict (agency_abbreviation, version) do update set
    agency = excluded.agency,
    legal_reference_citation = excluded.legal_reference_citation,
    legal_reference_link = excluded.legal_reference_link,
    last_updated = excluded.last_updated,
    current_as_of = excluded.current_as_of,
    schema_version = excluded.schema_version,
    catalog_scope = excluded.catalog_scope,
    is_complete_catalog = excluded.is_complete_catalog,
    catalog_name = excluded.catalog_name,
    "references" = excluded."references",
    updated_at = now()
  returning ce_catalog_id into catalog_id;

  -- Exclusions no longer in the release are removed with their child rows.
  delete from public.ce_exclusions ce
  where ce.ce_catalog_id = catalog_id
    and not exists (
      select 1
      from jsonb_array_elements(tables -> 'core_exclusions') core
      where core ->> 'source_exclusion_id' = ce.source_exclusion_id
    );

  insert into public.ce_exclusions (
    ce_catalog_id,
    source_exclusion_id,
    citation,
    ce_core,
    adopted,
    status,
    status_note,
    effective_from,
    effective_to,
    identity_status,
    identity_issuer,
    identity_issuance_reference,
    legacy_ids,
    review_status,
    reviewed_at,
    reviewing_organization,
    review_notes,
    "references",
    ce_core_annotations
  )
  select
    catalog_id,
    core ->> 'source_exclusion_id',
    core ->> 'citation',
    core ->> 'ce_core',
    coalesce((core ->> 'adopted')::boolean, false),
    coalesce(core ->> 'status', 'active'),
    core ->> 'status_note',
    (core ->> 'effective_from')::date,
    (core ->> 'effective_to')::date,
    core #>> '{identity,status}',
    core #>> '{identity,issuer}',
    core #> '{identity,issuance_reference}',
    coalesce(
      array(select jsonb_array_elements_text(core #> '{identity,legacy_ids}')),
      '{}'
    ),
    core #>> '{review,status}',
    (core #>> '{review,reviewed_at}')::timestamptz,
    core #>> '{review,reviewing_organization}',
    core #>> '{review,notes}',
    coalesce(core -> 'references', '[]'::jsonb),
    core -> 'ce_core_annotations'
  from jsonb_array_elements(tables -> 'core_exclusions') core
  on conflict (ce_catalog_id, source_exclusion_id) do update set
    citation = excluded.citation,
    ce_core = excluded.ce_core,
    adopted = excluded.adopted,
    status = excluded.status,
    status_note = excluded.status_note,
    effective_from = excluded.effective_from,
    effective_to = excluded.effective_to,
    identity_status = excluded.identity_status,
    identity_issuer = excluded.identity_issuer,
    identity_issuance_reference = excluded.identity_issuance_reference,
    legacy_ids = excluded.legacy_ids,
    review_status = excluded.review_status,
    reviewed_at = excluded.reviewed_at,
    reviewing_organization = excluded.reviewing_organization,
    review_notes = excluded.review_notes,
    "references" = excluded."references",
    ce_core_annotations = excluded.ce_core_annotations,
    updated_at = now();

  -- Replace the release's child rows.
  delete from public.ce_exclusion_details d
    using public.ce_exclusions ce
    where d.ce_exclusion_id = ce.ce_exclusion_id and ce.ce_catalog_id = catalog_id;
  delete from public.ce_exclusion_conditions c
    using public.ce_exclusions ce
    where c.ce_exclusion_id = ce.ce_exclusion_id and ce.ce_catalog_id = catalog_id;
  delete from public.ce_exclusion_extraordinary_circumstances ec
    using public.ce_exclusions ce
    where ec.ce_exclusion_id = ce.ce_exclusion_id and ce.ce_catalog_id = catalog_id;
  delete from public.ce_adoption_relationships a
    using public.ce_exclusions ce
    where a.ce_exclusion_id = ce.ce_exclusion_id and ce.ce_catalog_id = catalog_id;
  delete from public.ce_exclusion_tags t
    using public.ce_exclusions ce
    where t.ce_exclusion_id = ce.ce_exclusion_id and ce.ce_catalog_id = catalog_id;
  delete from public.ce_catalog_tags t where t.ce_catalog_id = catalog_id;

  insert into public.ce_exclusion_details (
    ce_exclusion_id,
    header,
    intro_text,
    source_url,
    display_title,
    section_header,
    section_header_id
  )
  select
    ce.ce_exclusion_id,
    detail ->> 'header',
    detail ->> 'intro_text',
    detail ->> 'source_url',
    detail ->> 'display_title',
    detail ->> 'section_header',
    detail ->> 'section_header_id'
  from jsonb_array_elements(tables -> 'exclusion_details') detail
  join public.ce_exclusions ce
    on ce.ce_catalog_id = catalog_id
   and ce.source_exclusion_id = detail ->> 'source_exclusion_id';

  insert into public.ce_exclusion_conditions (
    ce_exclusion_id,
    condition_text,
    condition_id,
    requirement_type,
    "references"
  )
  select
    ce.ce_exclusion_id,
    cond ->> 'condition_text',
    cond ->> 'condition_id',
    cond ->> 'requirement_type',
    coalesce(cond -> 'references', '[]'::jsonb)
  from jsonb_array_elements(tables -> 'exclusion_conditions') cond
  join public.ce_exclusions ce
    on ce.ce_catalog_id = catalog_id
   and ce.source_exclusion_id = cond ->> 'source_exclusion_id';

  insert into public.ce_exclusion_extraordinary_circumstances (
    ce_exclusion_id,
    circumstance_text,
    extraordinary_circumstance_id,
    "references"
  )
  select
    ce.ce_exclusion_id,
    ec ->> 'circumstance_text',
    ec ->> 'extraordinary_circumstance_id',
    coalesce(ec -> 'references', '[]'::jsonb)
  from jsonb_array_elements(tables -> 'exclusion_extraordinary_circumstances') ec
  join public.ce_exclusions ce
    on ce.ce_catalog_id = catalog_id
   and ce.source_exclusion_id = ec ->> 'source_exclusion_id';

  insert into public.ce_adoption_relationships (
    ce_exclusion_id,
    adopted_from_agency,
    adopted_from_agency_abbreviation,
    adopted_from_source_exclusion_id,
    notes,
    adopted_text,
    adopted_from_citation,
    adoption_scope,
    adopted_from_locator,
    adopted_from_version,
    adoption_date,
    adoption_notice_date,
    adoption_notice_url,
    adoption_authority_citation,
    effective_from,
    effective_to,
    "references",
    adopted_text_annotations
  )
  select
    ce.ce_exclusion_id,
    adoption ->> 'adopted_from_agency',
    adoption ->> 'adopted_from_agency_abbreviation',
    adoption ->> 'adopted_from_source_exclusion_id',
    adoption ->> 'notes',
    adoption ->> 'adopted_text',
    adoption ->> 'adopted_from_citation',
    adoption ->> 'adoption_scope',
    adoption ->> 'adopted_from_locator',
    adoption ->> 'adopted_from_version',
    (adoption ->> 'adoption_date')::date,
    (adoption ->> 'adoption_notice_date')::date,
    adoption ->> 'adoption_notice_url',
    adoption ->> 'adoption_authority_citation',
    (adoption ->> 'effective_from')::date,
    (adoption ->> 'effective_to')::date,
    coalesce(adoption -> 'references', '[]'::jsonb),
    adoption -> 'adopted_text_annotations'
  from jsonb_array_elements(coalesce(doc -> 'adopted_categorical_exclusions', '[]'::jsonb)) adoption
  join public.ce_exclusions ce
    on ce.ce_catalog_id = catalog_id
   and ce.source_exclusion_id = adoption ->> 'source_exclusion_id';

  -- Tags (schema version 1.3): the file's tag definitions, then each CE's
  -- tags in file order, a defined tag by its row or a free-text tag by name.
  insert into public.ce_catalog_tags (ce_catalog_id, tag_id, name, category, description, position)
  select
    catalog_id,
    tag ->> 'tag_id',
    tag ->> 'name',
    tag ->> 'category',
    tag ->> 'description',
    ord::integer
  from jsonb_array_elements(coalesce(doc -> 'tags', '[]'::jsonb)) with ordinality as t(tag, ord);

  insert into public.ce_exclusion_tags (ce_exclusion_id, ce_catalog_tag_id, name, position)
  select
    ce.ce_exclusion_id,
    defined.ce_catalog_tag_id,
    case when tag ? 'tag_id' then null else tag ->> 'name' end,
    ord::integer
  from jsonb_array_elements(tables -> 'core_exclusions') core
  join public.ce_exclusions ce
    on ce.ce_catalog_id = catalog_id
   and ce.source_exclusion_id = core ->> 'source_exclusion_id'
  cross join lateral jsonb_array_elements(coalesce(core -> 'tags', '[]'::jsonb)) with ordinality as t(tag, ord)
  left join public.ce_catalog_tags defined
    on defined.ce_catalog_id = catalog_id
   and defined.tag_id = tag ->> 'tag_id';

  return catalog_id;
end
$$;

comment on function public.ce_load_catalog(jsonb) is
  'Load one validated CE catalog document (categorical-exclusions.schema.json), including its tags, replacing that release''s rows.';

commit;
