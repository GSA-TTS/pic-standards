-- Add catalog access and organization properties adopted from the USGS Spatial
-- Data Catalog (https://fort.usgs.gov/spatcat/catalog):
--   * data layer and catalogue profile visibility;
--   * catalogue profile keywords and resource areas;
--   * the order of entries within a catalogue profile.
-- The endpoint properties (layer_identifier, role, capabilities and the COG
-- type) live inside data_layers.access_endpoints, whose shape is defined by
-- data-layer.schema.json, so they need no column changes.
--
-- Plain PostgreSQL. Safe to run more than once.

begin;

alter table public.data_layers
  add column if not exists visibility text not null default 'public';

alter table public.catalogue_versions
  add column if not exists keywords text[] not null default '{}',
  add column if not exists resource_area_ids text[] not null default '{}',
  add column if not exists visibility text not null default 'public';

alter table public.catalogue_layer_memberships
  add column if not exists display_order integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.data_layers'::regclass and conname = 'data_layers_visibility_check'
  ) then
    alter table public.data_layers
      add constraint data_layers_visibility_check check (visibility in ('public', 'restricted'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.catalogue_versions'::regclass and conname = 'catalogue_versions_visibility_check'
  ) then
    alter table public.catalogue_versions
      add constraint catalogue_versions_visibility_check check (visibility in ('public', 'restricted'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.catalogue_layer_memberships'::regclass
      and conname = 'catalogue_layer_memberships_display_order_unique'
  ) then
    alter table public.catalogue_layer_memberships
      add constraint catalogue_layer_memberships_display_order_unique
      unique (catalog_id, catalog_version, display_order);
  end if;
end
$$;

create index if not exists idx_catalogue_versions_keywords_gin
  on public.catalogue_versions using gin (keywords);

comment on column public.data_layers.visibility is
  'Who may see this catalog record: public, or restricted to authorized users. use_constraints and endpoint auth say who may use the data.';
comment on column public.catalogue_versions.keywords is
  'Terms for finding the catalogue profile.';
comment on column public.catalogue_versions.resource_area_ids is
  'Resource areas the catalogue profile mainly covers, for finding it.';
comment on column public.catalogue_versions.visibility is
  'Who may see the catalogue profile: public, or restricted to authorized users.';
comment on column public.catalogue_layer_memberships.display_order is
  'Position of the entry when clients list this catalogue profile, lowest first. Entries without one follow.';

commit;
