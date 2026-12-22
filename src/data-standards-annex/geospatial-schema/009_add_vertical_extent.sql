-- Add the vertical extent of a data layer: the zones its resource occupies
-- (surface, water_column, seafloor, subseafloor) and, optionally, a range of
-- depths or elevations with its datum, units and direction (section 3.1.3 of
-- nepa_gis_catalog_standard.md). Its shape is defined by
-- vertical-extent.schema.json.
--
-- A layer without one stays null: its vertical overlap with a project cannot
-- be determined, which is not the same as no overlap.
--
-- Plain PostgreSQL. Safe to run more than once.

begin;

alter table public.data_layers
  add column if not exists vertical_extent jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.data_layers'::regclass and conname = 'data_layers_vertical_extent_check'
  ) then
    alter table public.data_layers
      add constraint data_layers_vertical_extent_check
      check (vertical_extent is null or jsonb_typeof(vertical_extent) = 'object');
  end if;
end
$$;

comment on column public.data_layers.vertical_extent is
  'Where the layer''s resource sits vertically: zones and an optional range with its datum, units and direction. Null when not stated; vertical overlap is then indeterminate.';

commit;
