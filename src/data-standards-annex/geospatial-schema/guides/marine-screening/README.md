# Guide: Marine screening

An analyst at Example Ocean Agency is screening an export cable for an
offshore project. The cable will be buried up to 2 m below the seafloor, in
water 18 to 42 m deep.

On a flat map, the cable corridor intersects a hardbottom habitat layer, a
pelagic species area and a deep-sea coral area. But the cable is on and below
the seafloor. It doesn't pass through the upper water column, where the
pelagic species lives. Screening by map overlap alone would overstate the
risk.

This guide adds the vertical dimension:

- **The footprint and each layer state a vertical extent:** the zones they
  occupy and, optionally, a depth range.
- **Each layer result records `vertical_overlap`** next to `intersects`.
- **Policies test both.**
- **A bathymetry raster supplies water depth,** which a policy tests against
  a threshold.

See [section 3.1.3 of the standard](../../nepa_gis_catalog_standard.md#313-vertical-extent).
The layers, agency and project here are made up.

## Files

| File | What it is |
|---|---|
| [`data_layers.json`](data_layers.json) | Three habitat and species layers and a bathymetry raster |
| [`policy_statements.json`](policy_statements.json) | One policy per layer |
| [`screening_result.json`](screening_result.json) | The screening result, with the filled report fields |

`npm run validate:annex` checks every file against the schemas. It also checks
that each `vertical_overlap` is what the vertical extents give, and that no
policy treats an unknown overlap as a non-match.

## 1. State the project's vertical extent

The footprint carries it in the screening result:

```json
"vertical_extent": {
  "zones": ["seafloor", "subseafloor"],
  "min": 18, "max": 44,
  "vertical_datum": "MLLW", "units": "m", "positive": "down"
}
```

- `zones` lists every zone the project occupies: `surface`, `water_column`,
  `seafloor` or `subseafloor`.
- `min` and `max` are optional. If you give them, you must also give the
  datum, the units and the direction (`down` for depths).

## 2. State each layer's vertical extent

| Data layer | Vertical extent |
|---|---|
| `hardbottom-habitat` | `seafloor` |
| `pelagic-species-area` | `surface` and `water_column`, 0 to 200 m below MLLW |
| `deep-coral-area` | Not stated by the publisher |
| `bathymetry` | None: it is the depth itself |

A layer's vertical extent covers the whole layer.

## 3. Compare them

The client records `vertical_overlap` in each layer's metrics:

| Case | `vertical_overlap` |
|---|---|
| The project or the layer has no vertical extent | `null` |
| They share no zone | `false` |
| They share a zone, and either gives no range | `true` |
| They share a zone and both give ranges | `true` if the ranges overlap, `false` if not |
| Both give ranges, in datums or units the client can't convert | `null` |

| Data layer | `intersects` | `vertical_overlap` | Why |
|---|---|---|---|
| `hardbottom-habitat` | true | true | Both are on the seafloor |
| `pelagic-species-area` | true | false | No shared zone, although the depth ranges overlap |
| `deep-coral-area` | true | null | The layer has no vertical extent |

## 4. Write policies that test both

```json
{ "trigger_type": "compound", "intersect_required": false, "buffer_distance_m": null,
  "predicate_required": true,
  "predicate": { "and": [
    { "==": [ { "var": "metrics.intersects" }, true ] },
    { "==": [ { "var": "metrics.vertical_overlap" }, true ] } ] } }
```

| Policy | Evaluation | Outcome |
|---|---|---|
| `hardbottom-overlap` | completed, matched | Overlaps: review effects |
| `pelagic-species-overlap` | completed, not matched | No overlap |
| `deep-coral-overlap` | indeterminate | Not determined |

The deep-sea coral policy reads a `vertical_overlap` that is null, so its
evaluation is indeterminate. The missing depth isn't treated as "no overlap".
To resolve it, the catalogue's steward adds a vertical extent to the layer,
or the agency writes a policy for that layer that tests `intersects` alone.

## 5. Test water depth from a raster

The bathymetry layer is sampled within the footprint:

```json
"raster_sample": { "min": 18, "max": 42, "units": "m" }
```

Its policy matches when any part of the project is shallower than 30 m:

```json
"predicate": { "<": [ { "var": "metrics.raster_sample.min" }, 30 ] }
```

This needs no vertical extent at all. Use the units and direction the layer's
description states: this layer is in meters below MLLW, positive down.

## 6. The filled fields

| Field | Value |
|---|---|
| `findings` | One line per layer: hardbottom overlaps; the pelagic species area doesn't; deep-sea coral isn't determined; depth is 18 to 42 m, partly shallower than 30 m |
| `follow_up` | Review effects on hardbottom habitat; review nearshore construction measures |
| `overall` | Further review indicated |

Treat the filled text as a draft for the analyst to review.

## Notes

- **Missing depth is not "no overlap".** A null `vertical_overlap` makes the
  policy indeterminate.
- **Zones decide first.** Depth ranges are compared only when the project
  and the layer share a zone.
- **Always give the datum, units and direction with a range.** Datums can
  differ by more than a meter, and charts also use feet and fathoms.
- **Not in this version:** a depth for each feature in a layer, vertical
  buffers, and underwater sound, which belongs in an outside model.
