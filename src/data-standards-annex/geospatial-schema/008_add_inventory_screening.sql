-- Support inventory screening services: services that list what is present in
-- a project area (section 5.2 of nepa_gis_catalog_standard.md).
--   * screening_services.implements names a specification the service
--     follows, such as inventory-screening/1.3;
--   * policy_statements.finding_resource_types lists the resource types a
--     condition tests, so a non-match is completed only when the result says
--     an absent item of those types means no.
-- Findings and their completeness are part of a screening result, which this
-- schema does not store.
--
-- Plain PostgreSQL. Safe to run more than once.

begin;

alter table public.screening_services
  add column if not exists implements text;

alter table public.policy_statements
  add column if not exists finding_resource_types text[] not null default '{}';

comment on column public.screening_services.implements is
  'A specification the service follows, such as inventory-screening/1.3.';
comment on column public.policy_statements.finding_resource_types is
  'For a layer in findings mode: the resource types the condition tests. A non-match is completed only when the result''s completeness says an absent item of each type means no.';

commit;
