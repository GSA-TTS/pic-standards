# Guide: Inventory screening

An analyst at Example Land Agency is screening a culvert replacement for
species. Two services can each take the project area and list what's present:

- a federal species inventory, which lists listed species, critical habitat
  and migratory birds;
- a natural heritage inventory, which lists tracked species and natural
  communities with their conservation ranks.

Each can report any of thousands of items, and the lists keep changing. So
the catalogue doesn't hold a data layer for each species. Each service is one
data layer, the service returns its findings in a standard format, and each
policy tests the list as a group.

This is the `findings` screening mode. See
[section 5.2 of the standard](../../nepa_gis_catalog_standard.md#52-inventory-screening-specification).

**The two services here are made up.** They show the shape of a federal
species inventory and of a heritage network's records. Their names, species
and completeness statements are illustrative and don't describe any real
service.

## Files

| File | What it is |
|---|---|
| [`screening_services.json`](screening_services.json) | The two inventory services, with how to authenticate |
| [`data_layers.json`](data_layers.json) | One data layer per service |
| [`policy_statements.json`](policy_statements.json) | Four policies that test the findings as groups |
| [`inventory-request.json`](inventory-request.json) | The request sent to both services |
| [`inventory-response-species.json`](inventory-response-species.json) | The species inventory's response |
| [`inventory-response-heritage.json`](inventory-response-heritage.json) | The heritage inventory's response, with one source unavailable |
| [`screening_result.json`](screening_result.json) | Both responses as a screening result, with the filled report fields |

`npm run validate:annex` checks every file against the schemas. It also checks
that no policy records a "no" where the findings say a missing item is
unknown.

## 1. Describe each service

Each service is a shared screening service that says it follows the inventory
screening specification:

```json
{ "service_id": "example-species-inventory", "name": "Example Species Inventory",
  "url": "https://species-inventory.example.gov/screen",
  "implements": "inventory-screening/1.3",
  "auth": "api_key",
  "auth_details": { "scheme": "api_key", "location": "header", "name": "X-API-Key",
    "registration_url": "https://species-inventory.example.gov/request-access",
    "credential_ref": "example-species-inventory" } }
```

`auth_details` says how to authenticate and where to get a key. It never holds
the key. A client without one records the layer as `skipped`.

Each service then gets one data layer, with `screening_mode: findings` and a
screening endpoint that names the service:

```json
{ "type": "custom", "service_id": "example-species-inventory" }
```

## 2. Call the service

The request is the project footprint:

```json
{ "footprint": { "type": "Feature", "crs": "EPSG:4326", "geometry": { "type": "Polygon", "coordinates": [ ... ] } } }
```

The response lists what's present and says what a missing item means:

```json
{
  "service_id": "example-species-inventory",
  "service_version": "1.0.0",
  "source": "Example Wildlife Agency species inventory",
  "data_current_as_of": "2026-03-28",
  "findings": [
    { "finding_id": "species-0417", "name": "Juniper Wash springsnail",
      "resource_type": "listed_species", "status": "endangered", "distance_m": 0 },
    { "finding_id": "species-1102", "name": "Juniper Wash sedge",
      "resource_type": "listed_species", "status": "candidate", "distance_m": 0 }
  ],
  "completeness": {
    "absence_means": "unknown",
    "by_resource_type": [
      { "resource_type": "listed_species", "absence_means": "no" },
      { "resource_type": "critical_habitat", "absence_means": "no" },
      { "resource_type": "migratory_bird", "absence_means": "unknown" }
    ]
  }
}
```

Here the species inventory is complete for listed species and critical
habitat, so a missing item of those types is absent. Its migratory bird
records come from surveys, so a missing bird is unknown.

The heritage inventory says `unknown` for everything: an area with no records
hasn't necessarily been surveyed. One of its sources didn't respond, so its
response lists that source in `errors` and says `unknown` for the resource
type it affects.

## 3. Write policies over groups of findings

A policy tests the list with JsonLogic `some`:

```json
{ "trigger_type": "compound", "intersect_required": false, "buffer_distance_m": null,
  "predicate_required": true,
  "predicate": { "some": [ { "var": "metrics.findings" },
    { "and": [ { "==": [ { "var": "resource_type" }, "listed_species" ] },
               { "in": [ { "var": "status" }, [ "endangered", "threatened" ] ] } ] } ] },
  "finding_resource_types": [ "listed_species" ] }
```

One policy covers every listed species, including one listed next year.

`finding_resource_types` names the resource types the condition tests. It
decides what a non-match means:

| Condition | Absence for those types | Evaluation | Outcome |
|---|---|---|---|
| Matches | either | `completed`, matched | `condition_matched` |
| Doesn't match | `no` | `completed`, not matched | `condition_not_matched`: "none present" |
| Doesn't match | `unknown` | `indeterminate` | `evaluation_indeterminate`: "none reported" |
| The call failed | | `indeterminate` | `evaluation_indeterminate` |

Each policy writes all three outcomes, with wording to match. Only a complete
inventory can say "no species are present". An incomplete one says "none were
reported".

A matched outcome can also write a line for each finding. `for_each` repeats
the text for each item of `metrics.findings`, and `where` keeps the items the
policy is about:

```json
{ "document": "screening_report", "field": "species",
  "for_each": "metrics.findings",
  "where": { "resource_type": "listed_species", "status": ["endangered", "threatened"] },
  "text": "{{item.name}} ({{item.scientific_name}}): {{item.status}}. Consultation planning indicated." }
```

`item.*` is the finding. The `where` here has the same values the condition
tests, so the candidate species in the response gets no line.

## 4. The screening result

Each layer result records the findings, the completeness and the source:

```json
"metrics": {
  "findings": [ { "finding_id": "species-0417", "name": "Juniper Wash springsnail", ... } ],
  "completeness": { "absence_means": "unknown", "by_resource_type": [ ... ] },
  "findings_source": { "service_id": "example-species-inventory", "service_version": "1.0.0",
    "data_current_as_of": "2026-03-28" }
}
```

The result holds the two findings of the species inventory and the one of
the heritage inventory, not thousands of "not present" lines.

| Policy | Findings | Absence means | Evaluation |
|---|---|---|---|
| `listed-species-present` | One endangered species and one candidate | no | completed, matched |
| `critical-habitat-present` | None | no | completed, not matched |
| `migratory-birds-present` | None | unknown | indeterminate |
| `at-risk-species-recorded` | One species ranked G2 | unknown | completed, matched |

A finding that's present is present, whatever the completeness. So the
heritage policy is a completed match even though that inventory is
incomplete.

## 5. The filled fields

| Field | Value |
|---|---|
| `findings` | One line per policy: listed species are present; no critical habitat is present; no migratory birds were reported, which doesn't confirm none are present; a species ranked G1 or G2 is recorded |
| `species` | One line per finding the policies are about: "Juniper Wash springsnail (Pyrgulopsis exempli): endangered. Consultation planning indicated." and "Juniper Wash milkvetch (Astragalus exempli): ranked G2, recorded 240 m from the footprint." |
| `follow_up` | Plan for consultation; check for migratory birds with a biologist; review the recorded species |
| `overall` | Further review indicated |

Treat the filled text as a draft for the analyst to review.

## Notes

- **Never infer a no.** A missing item is a no only when the response says
  so for that resource type.
- **Completeness comes from the response,** not the catalogue, because it
  can vary by area and date.
- **The service's operator states completeness.** A wrapper in front of a
  source must report what the source actually provides.
- **Text for each finding** uses `for_each`. When nothing matches it adds
  no text, so write "none present" or "none reported" in the other outcomes.
