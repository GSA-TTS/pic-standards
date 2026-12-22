-- Add the screening mode of a data layer: how it is screened and what evidence
-- its result carries (section 2.1 of nepa_gis_catalog_standard.md).
--   * features: the client queries a GIS layer itself;
--   * answers:  a service answers a fixed yes/no question;
--   * findings: a service lists what is present.
-- Existing rows become features, the mode a layer has when it does not say.
--
-- Plain PostgreSQL. Safe to run more than once.

begin;

alter table public.data_layers
  add column if not exists screening_mode text not null default 'features';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.data_layers'::regclass and conname = 'data_layers_screening_mode_check'
  ) then
    alter table public.data_layers
      add constraint data_layers_screening_mode_check
      check (screening_mode in ('features', 'answers', 'findings'));
  end if;
end
$$;

comment on column public.data_layers.screening_mode is
  'How the layer is screened and what evidence its result carries: features (the client queries a GIS layer), answers (a service answers a fixed question) or findings (a service lists what is present).';

commit;
