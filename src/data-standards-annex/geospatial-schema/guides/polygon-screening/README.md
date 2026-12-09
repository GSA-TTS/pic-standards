# Guide: Polygon screening

A planner draws the footprint of a proposed trailhead and parking area on a
map and asks one question: what mapped resources should we know about? A
polygon screening tool answers it with the catalogue:

1. Screen the footprint against each selected data layer.
2. Evaluate each layer's policies.
3. Report the outcomes, filling a screening report with their document text.

A catalogue is a container for a set of geospatial data used in simple,
intersect-based screening. At its core it's a list of things a project might be
in or nearby, such as a wetland or an ozone nonattainment area, with the
context for the result of each intersection. See
[section 3.0 of the standard](../../nepa_gis_catalog_standard.md#30-catalogueregistry-and-catalogue-profile).

This guide follows one run. The footprint is near critical habitat, inside a
flood hazard area, and the wetlands service fails.

## Files

| File | What it is |
|---|---|
| [`data_layers.json`](data_layers.json) | Three feature-service layers: critical habitat, flood hazard areas, wetlands |
| [`policy_statements.json`](policy_statements.json) | One policy per layer, with outcomes and screening report text |
| [`screening_result.json`](screening_result.json) | The run: footprint, layer metrics, policy evaluations and the filled report fields |

`npm run validate:annex` checks every file against the schemas. It also checks
that the result's `document_fields` are exactly what its outcomes produce.

## 1. The footprint

The user draws one polygon in WGS 84. The screening result keeps it as the
`footprint`, a GeoJSON feature with `crs: "EPSG:4326"`, so the run can be
reproduced.

## 2. Screen each layer

The layers are feature services. For each selected layer the tool sends a
count query, such as an ArcGIS REST `query` request posted as a form:

```
geometry=<footprint as Esri JSON>&geometryType=esriGeometryPolygon&inSR=4326
&spatialRel=esriSpatialRelIntersects&returnCountOnly=true&f=json
```

It records the answers in the layer's `metrics`:

| Step | When | Writes |
|---|---|---|
| Intersect | Always | `intersects` (count > 0) and `feature_count` |
| Buffer | Once for each distinct `buffer_distance_m` in the layer's policies: buffer the footprint and count again | One `proximity` entry: `{distance_m, feature_count, status}` |
| Measure | Optionally, when something intersects | `intersect_area_m2`, `attributes_sample` |

The layer `status` is:

- `warning` when something was found, within the footprint or a buffer;
- `ok` when nothing was found;
- `error` when the query failed, with `metrics: null`. A failed query is
  never recorded as a count of zero.

In this run:

| Layer | Status | Metrics |
|---|---|---|
| Critical habitat | `warning` | Nothing inside the footprint; 2 features within 500 m |
| Flood hazard areas | `warning` | 1 area intersecting, about 1,840 m² |
| Wetlands | `error` | `null`: the service timed out |

## 3. Evaluate the policies

| Policy | Condition | Evaluation |
|---|---|---|
| Critical habitat within 500 meters | `within_distance`, `buffer_distance_m: 500` | Matched, from the 500 m proximity count |
| Footprint in a special flood hazard area | `intersect` | Matched |
| Footprint in a mapped wetland | `intersect` | Indeterminate: no metrics |

The rules:

- **A `within_distance` condition matches** when its proximity count is above
  zero, or the footprint itself intersects.
- **A missing metric makes the evaluation indeterminate.** That covers a
  failed layer query, or a failed buffer query (a proximity entry with
  `status: error`).
- **Each evaluation emits only the outcomes the catalogue defines for its
  state.** The wetlands policy defines an indeterminate outcome, so the report
  says the layer was not screened. A policy without one would add nothing,
  not a false "none found".

## 4. Fill the screening report

The outcomes write to three fields of the `screening_report` document:

| Field | Combine | Written by |
|---|---|---|
| `findings` | `append` | Every outcome: one line per layer |
| `follow_up` | `append` | Outcomes that call for more work |
| `overall` | `set` | Every outcome. "Further review indicated" has priority 2, "Incomplete: some layers could not be screened" priority 1, "No mapped resources found" priority 0 |

The templates use the run's metrics. For example, the critical habitat
finding is:

```
{{layer.data_name}}: {{metrics.proximity.0.feature_count}} feature(s) within {{metrics.proximity.0.distance_m}} m of the footprint.
```

Result:

| Field | Value |
|---|---|
| `findings` | USFWS Critical Habitat: 2 feature(s) within 500 m of the footprint.<br>FEMA Flood Hazard Areas: the footprint intersects 1 area(s), about 1840 square meters.<br>National Wetlands Inventory: not screened (The wetlands service timed out). |
| `follow_up` | Evaluate whether critical habitat is in the action area (ESA section 7; 50 CFR 402.02 (action area)).<br>Prepare a floodplain evaluation (Executive Order 11988).<br>Screen for wetlands again, or check the National Wetlands Inventory directly. |
| `overall` | Further review indicated |

Each value lists the policy outcomes that produced it.

## Notes

- **Screen only what is selected.** Showing a layer on the map is not the same
  as screening it. The result lists exactly the layers screened, and
  `catalogue_versions` records which catalogue was used.
- **Buffers belong to policies.** The tool buffers only at distances a policy
  asks for, so every proximity count has a reason to exist.
- **A report is advisory.** It flags what to look at; it doesn't decide
  significance or replace consultation.
- **The same catalogue fills other documents.** Point the same outcomes at a
  different `document`, such as a categorical exclusion record
  ([guide](../ce-document-text/README.md)), and the run fills that document
  instead.
