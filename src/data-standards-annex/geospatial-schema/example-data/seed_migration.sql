-- Loads the example catalogue. Run after migrations 001 to 005.

begin;

-- Resource Areas (starter vocabulary)
insert into public.resource_areas (name, description, parent_id)
values
  ('Water Resources', 'Surface and groundwater resources.', null),
  ('Biological Resources', 'Species, habitats, and biodiversity.', null),
  ('Cultural Resources', 'Historic properties, archaeology, traditional cultural properties.', null)
on conflict (name) do update set description = excluded.description;

-- Children
insert into public.resource_areas (name, description, parent_id)
select 'Wetlands', 'Wetlands and aquatic habitats.',
       ra.resource_area_id
from public.resource_areas ra
where ra.name = 'Water Resources'
on conflict (name) do update set
  description = excluded.description,
  parent_id = excluded.parent_id;

insert into public.resource_areas (name, description, parent_id)
select 'Critical Habitat', 'ESA designated critical habitat.',
       ra.resource_area_id
from public.resource_areas ra
where ra.name = 'Biological Resources'
on conflict (name) do update set
  description = excluded.description,
  parent_id = excluded.parent_id;

insert into public.resource_areas (name, description, parent_id)
select 'Historic Properties', 'NRHP listed or eligible properties.',
       ra.resource_area_id
from public.resource_areas ra
where ra.name = 'Cultural Resources'
on conflict (name) do update set
  description = excluded.description,
  parent_id = excluded.parent_id;

-- Data Layers
with wetlands_ra as (
  select resource_area_id from public.resource_areas where name = 'Wetlands'
),
critical_habitat_ra as (
  select resource_area_id from public.resource_areas where name = 'Critical Habitat'
)
insert into public.data_layers (
  resource_area_id,
  data_name,
  data_layer_name,
  primary_bool,
  primary_id,
  source,
  description,
  last_updated,
  quality_description,
  layer_owner_org,
  layer_system,
  geometry_type,
  spatial_reference,
  update_cadence,
  access_endpoints,
  screening_endpoints,
  keywords
)
values
(
  (select resource_area_id from wetlands_ra),
  'National Wetlands Inventory',
  'NWI_Wetlands',
  true,
  'usfws-nwi',
  'USFWS',
  'Mapped wetlands and deepwater habitats used for early screening. Not a jurisdictional determination.',
  '2025-11-15T00:00:00Z',
  'Screening-level map; verify in field and coordinate with agencies.',
  'USFWS',
  'ArcGIS Online',
  'polygon',
  'EPSG:4326',
  'ad_hoc',
  '[{"type":"ArcGISFeatureService","url":"https://example.gov/arcgis/rest/services/NWI/FeatureServer/0","auth":"public","layer_identifier":"0","role":"both","capabilities":["view_map","view_legend","get_extent","identify","query_features","spatial_filter","attribute_filter","describe_fields","statistics","download_features"],"notes":"Paginate for large queries."}]'::jsonb,
  '[{"type":"intersect","url":"https://screening.example.gov/intersect","notes":"GeoJSON polygon footprint in EPSG:4326."}]'::jsonb,
  array['wetlands','water','screening']
),
(
  (select resource_area_id from critical_habitat_ra),
  'USFWS Critical Habitat',
  'USFWS_CriticalHabitat',
  true,
  'usfws-critical-habitat',
  'USFWS',
  'ESA designated critical habitat polygons for screening and consultation planning.',
  '2025-12-20T00:00:00Z',
  'Authoritative for designated areas; confirm species and current listings.',
  'USFWS',
  'ArcGIS Online',
  'polygon',
  'EPSG:4326',
  'monthly',
  '[{"type":"ArcGISFeatureService","url":"https://example.gov/arcgis/rest/services/CriticalHabitat/FeatureServer/0","auth":"public","layer_identifier":"0","role":"both","capabilities":["view_map","view_legend","get_extent","identify","query_features","spatial_filter","attribute_filter","describe_fields","statistics","download_features"],"notes":null}]'::jsonb,
  '[{"type":"intersect","url":"https://screening.example.gov/intersect","notes":null}]'::jsonb,
  array['esa','critical habitat','species']
)
on conflict (primary_id) do update set
  resource_area_id = excluded.resource_area_id,
  data_name = excluded.data_name,
  data_layer_name = excluded.data_layer_name,
  primary_bool = excluded.primary_bool,
  source = excluded.source,
  description = excluded.description,
  last_updated = excluded.last_updated,
  quality_description = excluded.quality_description,
  layer_owner_org = excluded.layer_owner_org,
  layer_system = excluded.layer_system,
  geometry_type = excluded.geometry_type,
  spatial_reference = excluded.spatial_reference,
  update_cadence = excluded.update_cadence,
  access_endpoints = excluded.access_endpoints,
  screening_endpoints = excluded.screening_endpoints,
  keywords = excluded.keywords;

-- Catalogue profiles. The second illustrative profile demonstrates that an
-- operational layer can be shared across catalogues without tying the standard
-- to a particular agency or source inventory.
insert into public.catalogue_versions (
  catalog_id,
  catalog_version,
  name,
  organization,
  description,
  catalogue_type,
  default_loaded,
  keywords,
  resource_area_ids,
  visibility
)
values
(
  'example-environmental-screening',
  'geospatial-catalog-v0.2-example',
  'Example Environmental Screening Catalogue',
  'Example Program',
  'Operational layers and illustrative policy interpretations.',
  'screening',
  true,
  array['environmental screening','wetlands','critical habitat'],
  array['ra-example-wetlands'],
  'public'
),
(
  'example-planning-inventory',
  'example-planning-inventory-v1',
  'Example Planning Inventory',
  'Example Partner',
  'Illustrative profile retaining shared layers and incomplete research records.',
  'hybrid',
  false,
  array['planning','inventory'],
  array['ra-example-wetlands','ra-example-agriculture'],
  'public'
)
on conflict (catalog_id, catalog_version) do update set
  name = excluded.name,
  organization = excluded.organization,
  description = excluded.description,
  catalogue_type = excluded.catalogue_type,
  default_loaded = excluded.default_loaded,
  keywords = excluded.keywords,
  resource_area_ids = excluded.resource_area_ids,
  visibility = excluded.visibility;

-- Policy Statements
with nwi as (
  select data_layer_id from public.data_layers where primary_id = 'usfws-nwi' limit 1
),
ch as (
  select data_layer_id from public.data_layers where primary_id = 'usfws-critical-habitat' limit 1
)
insert into public.policy_statements (
  data_layer_id,
  catalog_id,
  catalog_version,
  policy_name,
  jurisdiction,
  organization,
  description,
  reference,
  narrative,
  outcomes,
  process_model,
  trigger_type,
  intersect_required,
  buffer_distance_m,
  predicate,
  predicate_required,
  status
)
values
(
  (select data_layer_id from nwi),
  'example-environmental-screening',
  'geospatial-catalog-v0.2-example',
  'Wetlands screening indicates potential Clean Water Act considerations',
  'Federal',
  'USACE',
  'Intersection with mapped wetlands suggests coordination may be needed.',
  '33 CFR Parts 320-332; district guidance as applicable',
  'If the project footprint intersects mapped wetlands, flag for early coordination. Screening is not a jurisdictional determination.',
  '[{
    "outcome_code": "additional_review_indicated",
    "applies_when": "condition_matched",
    "label": "Additional review indicated",
    "classification": "screening_flag",
    "basis_type": "interim_interpretation",
    "basis_description": "Conservative screening shortcut used because the catalog does not yet encode definitive project- and jurisdiction-specific policy guidance.",
    "narrative": "The project footprint intersects mapped wetlands. The catalog does not contain enough project- or jurisdiction-specific policy logic to determine the applicable requirements.",
    "actions": [{
      "action_type": "human_review",
      "label": "Review with an appropriate water resources specialist",
      "description": "Interim screening shortcut pending more definitive policy guidance.",
      "disposition": "recommended",
      "organization": null,
      "role": "water_resources_specialist",
      "parameters": null
    }],
    "document_text": [
      { "document": "ce_record", "field": "wetlands_present", "text": "Yes", "combine": "set", "priority": 1 },
      { "document": "ce_record", "field": "resource_findings", "text": "{{layer.data_name}}: the project footprint intersects {{metrics.feature_count}} mapped feature(s). Review with a water resources specialist." }
    ]
  }, {
    "outcome_code": "no_mapped_findings",
    "applies_when": "condition_not_matched",
    "label": "No mapped findings",
    "classification": "informational",
    "basis_type": "screening_practice",
    "basis_description": "This outcome is explicitly defined by the example catalogue and is not inferred by the schema.",
    "narrative": "The evaluated dataset returned no mapped intersection. Apply the catalogue''s stated scope and limitations.",
    "actions": [],
    "document_text": [
      { "document": "ce_record", "field": "wetlands_present", "text": "No", "combine": "set", "priority": 0 },
      { "document": "ce_record", "field": "resource_findings", "text": "{{layer.data_name}}: no mapped features intersect the project footprint." }
    ]
  }]'::jsonb,
  'NEPA-SCREENING-GENERIC',
  'intersect',
  true,
  null,
  null,
  false,
  'active'
),
(
  (select data_layer_id from ch),
  'example-environmental-screening',
  'geospatial-catalog-v0.2-example',
  'Critical habitat intersection suggests ESA consultation planning',
  'Federal',
  'USFWS',
  'Intersection with critical habitat indicates potential effect determination pathway.',
  'ESA Section 7; USFWS consultation guidance',
  'If the footprint intersects designated critical habitat, flag for ESA Section 7 coordination and effect analysis.',
  '[{
    "outcome_code": "effect_analysis_indicated",
    "applies_when": "condition_matched",
    "label": "Effect analysis indicated",
    "classification": "consultation_planning",
    "basis_type": "policy_interpretation",
    "basis_description": "Catalog interpretation of the cited authority and guidance for early screening; the responsible agency retains the effect determination.",
    "narrative": "The project footprint intersects designated critical habitat. Evaluate the affected species and the action''s potential effects under the applicable agency process.",
    "actions": [{
      "action_type": "evaluate_effects",
      "label": "Evaluate potential effects on listed species and critical habitat",
      "description": null,
      "disposition": "recommended",
      "organization": "USFWS",
      "role": null,
      "parameters": null
    }, {
      "action_type": "consultation",
      "label": "Determine whether consultation is applicable",
      "description": "Consultation depends on the action, responsible agency, and effect determination.",
      "disposition": "conditional",
      "organization": "USFWS",
      "role": null,
      "parameters": null
    }]
  }]'::jsonb,
  'NEPA-SCREENING-GENERIC',
  'compound',
  true,
  null,
  '{
    "and": [
      { "==": [ { "var": "metrics.intersects" }, true ] },
      { ">":  [ { "var": "metrics.feature_count" }, 0 ] }
    ]
  }'::jsonb,
  true,
  'active'
)
on conflict (data_layer_id, policy_name, jurisdiction, organization) do update set
  catalog_id = excluded.catalog_id,
  catalog_version = excluded.catalog_version,
  description = excluded.description,
  reference = excluded.reference,
  narrative = excluded.narrative,
  outcomes = excluded.outcomes,
  process_model = excluded.process_model,
  trigger_type = excluded.trigger_type,
  intersect_required = excluded.intersect_required,
  buffer_distance_m = excluded.buffer_distance_m,
  predicate = excluded.predicate,
  predicate_required = excluded.predicate_required,
  status = excluded.status;

-- Shared operational layer memberships. Candidate and gap membership rows may
-- instead set operational_data_layer_id to null and link a research record.
insert into public.catalogue_layer_memberships (
  catalog_id,
  catalog_version,
  entry_id,
  record_type,
  operational_data_layer_id,
  source_references,
  screening_readiness,
  readiness_message,
  data_gaps,
  entry_snapshot,
  display_order
)
select
  profile.catalog_id,
  profile.catalog_version,
  layer.primary_id,
  'operational_layer',
  layer.data_layer_id,
  '{}'::text[],
  'ready',
  'Operational endpoint and screening behavior verified.',
  '{}'::text[],
  jsonb_build_object(
    'data_layer_id', layer.primary_id,
    'data_name', layer.data_name,
    'source', layer.source,
    'screening_readiness', 'ready'
  ),
  row_number() over (partition by profile.catalog_id order by layer.primary_id)
from public.data_layers layer
cross join (
  values
    ('example-environmental-screening', 'geospatial-catalog-v0.2-example'),
    ('example-planning-inventory', 'example-planning-inventory-v1')
) as profile(catalog_id, catalog_version)
where layer.primary_id in ('usfws-nwi', 'usfws-critical-habitat')
on conflict (catalog_id, catalog_version, entry_id) do update set
  record_type = excluded.record_type,
  operational_data_layer_id = excluded.operational_data_layer_id,
  source_references = excluded.source_references,
  screening_readiness = excluded.screening_readiness,
  readiness_message = excluded.readiness_message,
  data_gaps = excluded.data_gaps,
  entry_snapshot = excluded.entry_snapshot,
  display_order = excluded.display_order,
  updated_at = now();

commit;
