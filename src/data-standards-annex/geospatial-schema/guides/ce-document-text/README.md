# Guide: Categorical exclusion language from NEPAssist results

An analyst at Example Land Agency is documenting a categorical exclusion (CE)
for a culvert replacement. EPA's NEPAssist tool has screened the project area
and answered dozens of questions such as "Within 0.1 miles of an NWI
wetland?" with yes, no or on demand. The agency wants those answers to fill
the extraordinary circumstances section of its CE record with consistent,
reviewable language, without writing code for each question.

A catalogue is a container for a set of geospatial data used in simple,
intersect-based screening. At its core it's a list of things a project might be
in or nearby, such as a wetland or an ozone nonattainment area, with the
context for the result of each intersection. See
[section 3.0 of the standard](../../nepa_gis_catalog_standard.md#30-catalogueregistry-and-catalogue-profile).

This is the catalogue's layer and policy model applied to a document:

- **Each NEPAssist question is a data layer.** It describes what is screened
  and where the answer comes from.
- **NEPAssist is one shared screening service.** Every layer points to it, so
  a client calls it once for all of them.
- **Each layer has a policy statement.** Its outcomes say what a yes, a no or
  a missing answer means.
- **Each outcome carries `document_text`.** That is the language it puts into
  fields of the CE record.

## Files

| File | What it is |
|---|---|
| [`nepassist-response.json`](nepassist-response.json) | A NEPAssist response, trimmed to three questions |
| [`screening_services.json`](screening_services.json) | NEPAssist as a shared screening service |
| [`data_layers.json`](data_layers.json) | One data layer per NEPAssist question |
| [`policy_statements.json`](policy_statements.json) | One policy per layer, with outcomes and CE record language |
| [`screening_result.json`](screening_result.json) | The NEPAssist answers as a screening result, with the filled CE record fields |

`npm run validate:annex` checks every file against the schemas. It also checks
that the result's `document_fields` are exactly what its outcomes produce, and
that each layer's service and each result's service call exist.

## 1. Describe each NEPAssist question as a data layer

NEPAssist returns one entry per question:

```json
{ "answer": "yes", "layerName": "NRHP", "distVal": "0.1", "distUnits": "miles",
  "questionText": "Within 0.1 miles of a historic property on the National Register of Historic Places?" }
```

First describe NEPAssist once, as a shared screening service
([section 3.1.1 of the standard](../../nepa_gis_catalog_standard.md#311-shared-screening-services)):

```json
{ "service_id": "nepassist", "name": "NEPAssist",
  "url": "https://nepassisttool.epa.gov/nepassist/nepaRESTbroker.aspx", "auth": "public",
  "answer_values": { "yes": ["yes"], "no": ["no"], "not_computed": ["ondemand"] },
  "distance_m": 160.9 }
```

- `answer_values` says which of the service's answers mean yes, no and not
  computed;
- `distance_m` is the distance NEPAssist uses: 0.1 miles, or 160.9 m. The
  policies can't change it, so they leave `buffer_distance_m` null.

Then each question you want to use becomes a data layer:

- `data_layer_name` is NEPAssist's `layerName`;
- `description` is the question;
- `layer_system` is `NEPAssist`;
- `screening_mode` is `answers`;
- a `screening_endpoints` entry names the service and the key of this
  layer's answer:

```json
{ "type": "custom", "service_id": "nepassist", "response_key": "NRHP" }
```

| Data layer | `layerName` | Resource area |
|---|---|---|
| `nepassist-nrhp` | `NRHP` | historic properties |
| `nepassist-critical-habitat` | `ESADesignatedCriticalHabitatAreasPOLY` | critical habitat |
| `nepassist-wetlands` | `NWIWetlands` | wetlands |

## 2. Write a policy for each layer

The condition tests the answer:

```json
{ "trigger_type": "compound", "intersect_required": false, "buffer_distance_m": null,
  "predicate_required": true, "predicate": { "==": [ { "var": "metrics.answer.value" }, "yes" ] } }
```

Each policy defines three outcomes, one per evaluation state:

| NEPAssist answer | Evaluation | Outcome `applies_when` |
|---|---|---|
| `yes` | completed, condition matched | `condition_matched` |
| `no` | completed, condition not matched | `condition_not_matched` |
| `ondemand`, or no response | indeterminate | `evaluation_indeterminate` |

Each outcome writes to two fields of the CE record (document `ce_record`): a
yes/no field and a statement.

| CE record field | Filled by | Combine |
|---|---|---|
| `ec_historic_properties_present` | the National Register policy | `set` |
| `ec_historic_properties_statement` | the National Register policy | `append` |
| `ec_natural_resources_present` | the critical habitat and wetlands policies | `set` |
| `ec_natural_resources_statement` | the critical habitat and wetlands policies | `append` |

The yes/no fields use `set` with priorities:

| Outcome | Text | `priority` |
|---|---|---|
| Matched | `Yes` | 2 |
| Indeterminate | `Not determined` | 1 |
| Not matched | `No` | 0 |

So for the two natural-resource layers, either one answering yes makes the
field Yes. Otherwise, either one unanswered makes it "Not determined". Only
two clear no's make it No.

The statements use `append`, so every layer adds its own sentence. Text can use
placeholders from the evaluation, such as `{{layer.data_name}}` or, for an
unanswered question, `{{result.message}}`.

Excerpt from `policy_statements.json`, the National Register policy's matched
outcome:

```json
{
  "outcome_code": "historic_property_nearby",
  "applies_when": "condition_matched",
  "actions": [ { "action_type": "consultation", "label": "Section 106 review", "disposition": "required" } ],
  "document_text": [
    { "document": "ce_record", "field": "ec_historic_properties_present", "text": "Yes", "combine": "set", "priority": 2 },
    { "document": "ce_record", "field": "ec_historic_properties_statement",
      "text": "NEPAssist reports a property listed on the National Register of Historic Places within 0.1 miles of the project area. The agency will complete review under Section 106 before relying on the categorical exclusion." }
  ]
}
```

## 3. Turn the NEPAssist response into a screening result

For each question that has a data layer:

| NEPAssist answer | Layer `status` | Layer `metrics` | Policy `evaluation_state` |
|---|---|---|---|
| `yes` | `warning` | `{"answer": {"value": "yes", ...}}` | `completed`, `condition_matched: true` |
| `no` | `ok` | `{"answer": {"value": "no", ...}}` | `completed`, `condition_matched: false` |
| `ondemand` | `skipped` | `null` | `indeterminate` |
| no entry for the layer's `response_key` | `skipped` | `null` | `indeterminate` |
| request failed | `error` | `null` | `indeterminate` |

The result records the one call to NEPAssist in `service_calls`, and each
layer result names it in `service_call_id`. If the call had failed, all three
layers would be `error`, and the result would show why.

`metrics.answer` keeps the question, the search distance in meters
(0.1 miles is 160.9 m) and the source, such as `nepassist:NRHP`. An on-demand
or failed answer is never recorded as a no.

Each policy evaluation copies the outcomes defined for its state. The result's
`document_fields` then combines their text (section 3.4.1 of the
[standard](../../nepa_gis_catalog_standard.md)).

## 4. The filled fields

In this example, NEPAssist answered yes for the National Register, no for
critical habitat, and on demand for wetlands:

| Field | Value | From |
|---|---|---|
| `ec_historic_properties_present` | Yes | `historic_property_nearby` |
| `ec_historic_properties_statement` | NEPAssist reports a property listed on the National Register of Historic Places within 0.1 miles of the project area. The agency will complete review under Section 106 before relying on the categorical exclusion. | `historic_property_nearby` |
| `ec_natural_resources_present` | Not determined | `resource_not_determined` (wetlands), which outranks critical habitat's No |
| `ec_natural_resources_statement` | One line for critical habitat (none nearby) and one for wetlands (not answered) | `resource_not_nearby`, `resource_not_determined` |

Every value lists its sources, so a reviewer can trace each sentence to the
policy and outcome that produced it.

## 5. Put the text in the document

The workflow profile defines each document and its fields. How a field reaches
the document is up to the application, for example:

- a form field in a CE record;
- a content control in a Word template;
- a section of a generated PDF.

Treat the filled text as a draft. The analyst should review and edit it
before the CE is documented, because screening flags possible issues but
doesn't decide them.

## Notes

- **One policy per question.** Map only the questions your CE record uses; the
  other questions can stay in the result without document text.
- **Never infer a no.** An on-demand or failed answer is indeterminate, and
  only the language the catalogue writes for that state appears.
- **Keep the language with the policy.** When the agency changes its wording,
  it publishes a new catalogue version, and the screening result records which
  version produced the text (`catalogue_versions`).
