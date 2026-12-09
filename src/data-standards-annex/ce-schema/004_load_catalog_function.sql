-- Load one CE catalog document (categorical-exclusions.schema.json) into the
-- CE tables. Run 003_align_with_source_contract.sql first. 005_agency_tags.sql
-- replaces this function with one that also loads tags; run it after this file.
--
-- Usage: select public.ce_load_catalog(:'doc'::jsonb);
--
-- The function does not validate the document; validate it against the JSON
-- schema and the cross-record rules first. A catalog release is identified by
-- (agency abbreviation, release version). Loading the same release again
-- replaces its exclusions, details, qualifiers and adoption records with the
-- document's contents. PIC classifications are kept for exclusions that remain.

begin;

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

  return catalog_id;
end
$$;

comment on function public.ce_load_catalog(jsonb) is
  'Load one validated CE catalog document (categorical-exclusions.schema.json), replacing that release''s rows.';

commit;
