## NEPA GIS Screening Catalog

**Data Standard Overview (part of version 1.3 of the NEPA and Permitting Data and
Technology Standard)**

### 1. Purpose

This data standard defines a structured catalog of GIS datasets used in
NEPA environmental review and screening workflows.\
It enables agencies to:

-   Maintain a shared library of authoritative GIS layers.
-   Map datasets to resource areas (for discovery and reuse).
-   Attach policy interpretations explaining what screening conditions mean,
    which outcomes they produce, and which optional workflow actions follow.
-   Support both human understanding and automated screening.
-   Provide consistent, defensible early stage environmental risk
    identification.

This is a screening and decision support system, not a regulatory
determination engine.

**Statutory basis.** Geospatial information is one of the categories of data
that section 209(b)(1)(B)(ii) of NEPA (42 U.S.C. 4347) requires CEQ's data
standards to cover. This catalog supports the integrated GIS analysis tools
described in section 209(b)(2)(A)(ii)(V), and the automated project screening
and public screening criteria described in section 209(b)(2)(A)(ii)(II) and
(III). Under section 209(b)(2)(A)(ii)(II), automated project screening may not
be used to unlawfully restrict any activity on Federal land. A screening result
identifies matters for review. It does not by itself restrict an activity.

------------------------------------------------------------------------

### 2. Conceptual Model

The catalog separates related concepts that must not be collapsed into a single
binary decision. `DataLayer` is the primary catalog entity; `ResourceArea` is a
controlled vocabulary used to classify layers.

  Concept             Answers the Question
  ------------------- ---------------------------------------------------
  Catalogue Registry  Which catalogue profiles can be loaded together?
  Data Layer          What data are we using?
  Resource Area       What environmental domain does it relate to?
  Policy Statement    Which condition should be evaluated, and under what authority and context?
  Policy Outcome      What explicit interpretation applies to an evaluation state?
  Policy Action       What optional next step is associated with an outcome?
  Screening Result    What did the analysis and policy evaluation find for this project?

Core relationship:

Catalogue Registry → verified Data Layer → Policy Statements → Policy Outcomes → optional Actions

Resource Areas classify operational layers, candidates, and documented data
needs.

The Catalogue Registry groups operational layers, research candidates, and
explicit gaps into loadable profiles. A layer may belong to more than one
profile, while each policy statement has a catalogue owner so loading a data
catalogue does not silently import another catalogue's policy assumptions.

Screening Result records the evaluated layers, conditions, and emitted outcomes.

#### 2.1 Screening modes

Every screening follows the same chain:

source → evidence → condition → outcome → actions and document text

Sources differ in how the evidence is gathered and what shape it has. The
catalog names three screening modes. A DataLayer declares its mode in
`screening_mode`, so a client knows the shape of the evidence before it
screens.

  Mode         Source                                   Evidence in the result                      Example
  ------------ ---------------------------------------- ------------------------------------------- -------------------------------
  `features`   A GIS layer the client queries itself    `intersects`, counts, distances and         A wetlands feature service
                                                        `vertical_overlap`
  `answers`    A service that answers fixed questions   `answer`: yes or no for the question        NEPAssist
  `findings`   A service that lists what is present     `findings` and `completeness`               A species inventory service

Policies, outcomes, actions, document text, catalogue profiles and the
screening result work the same way in every mode. Only the source and the
evidence differ.

What a DataLayer is depends on its mode:

- in `features` mode, a dataset;
- in `answers` mode, one question a service answers;
- in `findings` mode, a whole service, or one of the resource types it
  reports.

A layer without `screening_mode` is `features`. For records written before the
field existed, a layer whose result records `answer` is `answers`.

Three rules hold in every mode:

1. **Describing the data is separate from what it means.** The source
   supplies evidence. The policy supplies the meaning.
2. **A negative is never inferred.** Missing data, a failed call, a missing
   credential or an incomplete list is indeterminate, not a no.
3. **Every result traces back** to its source, the source's version or date,
   and the policy that interpreted it.

Some fields apply only in some modes:

- **Distance.** A policy's `buffer_distance_m` and proximity distances apply
  in `features` mode, where the client runs the query. In `answers` and
  `findings` modes the service's own search distance governs (`distance_m` on
  a shared screening service, section 3.1.1). A policy for such a layer leaves
  `buffer_distance_m` null and must not claim a different distance.
- **Vertical extent.** Vertical extent and `vertical_overlap` (section 3.1.3)
  apply in `features` mode. In a service mode they apply only if the service
  accepts a vertical extent and says so.
- **What absence means.**
  - In `features` mode, a completed query that returns nothing is a real no
    within the layer's coverage.
  - In `answers` mode, a no is the service's own no.
  - In `findings` mode, an item missing from the list is a no only when the
    result's `completeness` says so (section 5.2).

------------------------------------------------------------------------

### 3. Entity Definitions

#### 3.0 CatalogueRegistry and Catalogue Profile

A catalogue is a container for a set of geospatial data used in simple,
intersect-based screening. At its core it's a list of things a project might be
in or nearby, such as a wetland or an ozone nonattainment area.

It's more than a list, because it also holds the context for the result of each
intersection:

- **Policy:** what it means to be in, or not in, a wetland.
- **Document text (optional):** template text, mapped to fields in a document,
  that the result triggers.

A client can screen against several catalogues at once. A data layer can belong
to more than one catalogue, but each policy belongs to exactly one.

A CatalogueRegistry is a versioned delivery manifest for clients that screen
against more than one catalogue. Each profile has a stable `catalog_id`, its
own version and steward, and a declared type (`screening`, `research`, or
`hybrid`). A profile may cite the authorities that define or organize it;
layer-specific interpretations remain in PolicyStatement records.
`default_catalogue_ids` supports clients that do not yet make an explicit
selection. Summary counts are derived presentation metadata, not normative
catalogue fields.

A profile may also carry, for finding and listing it:

- `keywords` and `resource_area_ids`, the topics it mainly covers;
- `visibility`, `public` or `restricted`;
- `entry_order`, the `entry_id` values in the order clients should list the
  profile's entries. Every listed entry must belong to the profile; entries
  not listed follow in registry order. In the database this is
  `catalogue_layer_memberships.display_order`.

Registry entries separate three concerns:

- `catalog_ids` records all catalogue memberships for a shared layer.
- `record_type` distinguishes an `operational_layer`, `dataset_candidate`, or
  documented `data_need`.
- `screening_readiness` is `ready`, `not_ready`, or `not_screenable` and
  determines whether a spatial query may be run.
- `data_gaps` contains extensible catalogue-defined codes independently of
  readiness; the standard does not prescribe codes from a particular intake
  source.

Only a `ready` entry contains an `operational_layer` conforming to the
DataLayer schema. Candidate and data-need entries remain discoverable,
but `operational_layer` is null. Screening them produces `status: skipped` and
`metrics: null`; it must never synthesize a negative intersection result.

A registry may also list `screening_services`: services that several layers
share (section 3.1.1).

`catalogue-registry.schema.json` defines the exchange shape and
`example-data/catalogue_registry.json` demonstrates a shared operational layer
alongside a generic documented data need.

Source inventories may be spreadsheets, documents, APIs, databases, interviews,
or other formats. Their raw fields and review workflows are intentionally
non-normative. A registry entry may retain opaque `source_references`, but source
formats must be transformed into the stable concepts above rather than copied
into this standard.

#### 3.1 DataLayer (Primary Entity)

Represents a GIS dataset used in screening.

A DataLayer describes metadata, access, quality, and how to use the
dataset, but does not encode regulatory meaning.

Key fields:

  Field                 Description
  --------------------- ----------------------------------
  data_layer_id         Stable identifier
  data_name             Human-readable dataset name
  data_layer_name       Service or file layer name
  resource_area_id      Link to ResourceArea
  primary               Preferred dataset for this topic
  source                Publishing authority
  description           Intended screening use
  geometry_type         point, line, polygon, raster
  spatial_reference     CRS such as EPSG:4326
  vertical_extent       Where the resource sits vertically (section 3.1.3)
  last_updated          Data currency
  quality_description   Known limitations
  layer_owner_org       Steward organization
  access_endpoints      How to retrieve the data
  screening_endpoints   Optional prebuilt screening APIs
  screening_mode        `features`, `answers` or `findings` (section 2.1)
  update_cadence        Expected refresh cycle
  status                active, deprecated, retired
  visibility            public, or restricted to authorized users

Each access endpoint has a `type`, `url` and `auth`, and may say:

  Field              Description
  ------------------ ---------------------------------------------------------
  auth_details       How to authenticate (section 3.1.2)
  layer_identifier   The layer within the service, when it holds more than one
                     (an ArcGIS layer index, a WMS layer name)
  role               `visualization`, `analysis` or `both` (default): whether
                     the endpoint draws the layer, is queried for screening,
                     or both. A layer may have one endpoint for each role
  capabilities       Operations the endpoint supports: `view_map`,
                     `view_tiles`, `view_legend`, `get_extent`, `identify`,
                     `get_feature_info`, `query_features`, `spatial_filter`,
                     `attribute_filter`, `describe_fields`, `statistics`,
                     `range_query`, `download_features`, `download_raster`

A screening client should query an endpoint whose role is `analysis` or
`both` and whose capabilities include the operation the policy condition
needs, such as `spatial_filter` for an intersection. `type` includes `COG`
for Cloud-Optimized GeoTIFF rasters.

`visibility` says who may see the catalog record. Who may use the data is
in `use_constraints` and each endpoint's `auth`.

These endpoint, visibility, keyword and ordering properties follow the USGS
Spatial Data Catalog, so its layer and collection records map onto
DataLayer records and catalogue profiles.

Design principle: DataLayer captures fitness for screening, not legal
authority.

#### 3.1.1 Shared screening services

Some services answer many questions in one call. NEPAssist, for example,
returns a yes, no or on-demand answer for each of dozens of layers. Each
question stays its own DataLayer, because resource areas, policies, outcomes
and document text all attach to layers. The service is described once, in the
registry's `screening_services`, and each layer points to it.

A screening service record has:

  Field                 Description
  --------------------- ---------------------------------------------------------
  service_id            Stable identifier, unique in the registry
  name, description     What the service is
  url                   The address a client calls
  auth, auth_details    The access it needs (section 3.1.2)
  request_schema_ref    Where the request format is described
  response_schema_ref   Where the response format is described
  answer_values         The values the service returns, grouped as `yes`, `no`
                        and `not_computed`
  distance_m            The search distance the service uses, if fixed

A layer points to the service from a screening endpoint:

``` json
"screening_endpoints": [
  { "type": "custom", "service_id": "nepassist", "response_key": "NRHP" }
]
```

- `service_id` names the shared service. The endpoint then needs no `url` of
  its own.
- `response_key` selects this layer's answer in the service's response. Two
  layers on one service must not use the same key.

A client calls the service once for all the layers that name it, then reads
each layer's answer by its key. These rules apply:

- **A missing key.** If the response has no entry for a layer's
  `response_key`, record the layer as `skipped`, with `metrics: null`.
- **A value under `not_computed`,** such as NEPAssist's `ondemand`, is also
  `skipped`. It is not a no.
- **A failed call.** If the call fails, record every layer it serves as
  `error`, with `metrics: null`. Their policy evaluations are indeterminate.
- **Distance.** The service's `distance_m` governs. A policy for such a layer
  leaves `buffer_distance_m` null and must not claim a different distance.
  Record the service's distance in `metrics.answer.distance_m`.

The screening result records each call in `service_calls` (section 5).

`screening-service.schema.json` defines the record. A catalogue may also
exchange its services as a separate list, as
`guides/ce-document-text/screening_services.json` does.

#### 3.1.2 Authentication

Each access endpoint says what kind of access it needs in `auth`: `public`,
`api_key`, `oauth2`, `vpn` or `other`. A screening endpoint or a shared
screening service may say the same. A screening endpoint without `auth`
inherits it from the service it names, and is otherwise `public`.

`auth_details`, next to `auth`, tells a client how to connect without
knowledge of the service built in:

  Field              Description
  ------------------ ---------------------------------------------------------
  scheme             `api_key`, `oauth2_client_credentials`,
                     `oauth2_authorization_code` or `bearer`
  location, name     For an API key: `header` or `query`, and the header or
                     parameter name, such as `X-API-Key`
  token_url          For OAuth: the token endpoint
  authorization_url  For the authorization code flow: the authorization
                     endpoint
  scopes             For OAuth: the scopes to request
  registration_url   Where to request access
  contact            Who to ask for access, when there is no registration page
  credential_ref     A name the client uses to look up its own stored
                     credential, so layers on one service share a credential

``` json
{
  "auth": "api_key",
  "auth_details": {
    "scheme": "api_key",
    "location": "header",
    "name": "X-API-Key",
    "registration_url": "https://screening.example.gov/request-access",
    "credential_ref": "example-screening"
  }
}
```

Two rules apply:

- **A catalogue never contains a secret.** Catalogues are shared and
  published, so a record describes authentication but must not hold a key,
  token or password. `credential_ref` is a label for the client's own
  credential store, not the credential.
- **A missing credential is not a no.** A client without the credential a
  layer needs records the layer as `skipped` and gives the reason in
  `message`. It must never record a negative finding.

#### 3.1.3 Vertical extent

Overlap on a flat map overstates risk at sea. A cable trench on the seafloor,
a vessel route at the surface and pile driving through the water column all
intersect a seafloor habitat layer and a surface species layer in the same
area.

A project footprint and a DataLayer may each state a `vertical_extent`:

  Field            Description
  ---------------- -----------------------------------------------------------
  zones            Every zone occupied: `surface`, `water_column`, `seafloor`
                   or `subseafloor`. Required
  min, max         Optional range of depths or elevations
  vertical_datum   The datum the range is measured from, such as MLLW, MSL or
                   NAVD88
  units            `m`, `ft` or `fathom`
  positive         `down` for depths, `up` for elevations

``` json
"vertical_extent": {
  "zones": ["seafloor", "subseafloor"],
  "min": 18, "max": 44,
  "vertical_datum": "MLLW", "units": "m", "positive": "down"
}
```

A range needs its datum, units and direction. Datums can differ by more than
a meter, which matters in shallow water, and nautical charts also use feet
and fathoms. A range without them must not be used for screening, so the
schema rejects it.

A DataLayer's vertical extent is for the whole layer. On the footprint it is
`footprint.vertical_extent` in the screening result.

The client compares the two and records `metrics.vertical_overlap`:

- **`null`** if the project or the layer has no vertical extent;
- **`false`** if they share no zone;
- **`true`** if they share a zone and either one gives no range;
- if they share a zone and both give a range: **`true`** if the ranges
  overlap and **`false`** if they don't. If the ranges are in different
  datums, units or directions and the client can't convert them, **`null`**.

`vertical_overlap` is a metric like `intersects`. A policy tests it with
JsonLogic, so no new trigger type is needed:

``` json
{ "and": [
  { "==": [ { "var": "metrics.intersects" }, true ] },
  { "==": [ { "var": "metrics.vertical_overlap" }, true ] }
] }
```

A policy that doesn't read `vertical_overlap` works as before.

`vertical-extent.schema.json` defines the shape. The concept is called
vertical extent, not depth, so it can later cover heights and depths on land.

------------------------------------------------------------------------

#### 3.2 ResourceArea (Controlled Vocabulary)

Represents an environmental domain used to organize and discover layers. A
resource area classifies a DataLayer; it is not the primary catalog record.

Examples:

- Wetlands
- Critical Habitat
- Historic Properties
- Floodplains

Key fields:

- `resource_area_id` (UUID)
- `name`
- `description`
- `parent_id` (supports hierarchy)

------------------------------------------------------------------------

#### 3.3 PolicyStatement (Interpretation Layer)

Defines what a DataLayer means within a jurisdiction or workflow.

Multiple policies may apply to one dataset because interpretation varies
by agency, geography, program, and process model.

Key fields:

  Field           Description
  --------------- ----------------------------
  policy_id       Stable identifier
  catalog_id      Catalogue profile that owns the interpretation
  data_layer_id   Associated dataset
  policy_name     Short label
  jurisdiction    Where it applies
  organization    Policy owner
  reference       Citation or authority
  narrative       General human-readable explanation
  process_model   Workflow context
  condition       Machine-evaluable trigger
  outcomes        Explicit interpretations for named evaluation states

The condition is not itself a policy disposition. For example, intersection is
a boolean screening metric, while the applicable interpretation could be an
informational flag, additional analysis, consultation planning, a permit
analysis, or another profile-defined outcome.

`outcomes` was added to earlier drafts of this standard without breaking them. Each outcome declares `applies_when` as
`condition_matched`, `condition_not_matched`, or `evaluation_indeterminate`.
An empty array remains valid for legacy or decision-model-only records, but new
executable policy statements should define every outcome they intend to emit.

------------------------------------------------------------------------

#### 3.4 PolicyOutcome and PolicyAction

A PolicyOutcome is an interpretation explicitly defined for a named evaluation
state. It includes a stable code within the policy, a label, a profile-defined
classification, a narrative, and zero or more actions. `basis_type` and
`basis_description` distinguish authority text or implementing guidance from a
policy interpretation, screening practice, or interim interpretation. A
non-match or indeterminate outcome is permitted only when the catalogue authors
it; an implementation must not infer an inverse outcome.

Actions are extensible workflow instructions. Examples include human review,
consultation, permit analysis, effect analysis, or additional data collection.
Human review is one possible action; it is not a built-in binary policy result.

An action may be informational, recommended, required, or conditional. Those
labels describe the cataloged guidance and do not independently establish a
legal obligation.

#### 3.4.1 Document text

An outcome may also carry `document_text`: language that goes into a field of
a document when the outcome is emitted. Examples are the extraordinary
circumstances section of a categorical exclusion record, or the findings of a
screening report. This is the same layer-to-policy mapping, carried one step
further. A screening result emits outcomes, and each outcome's text fills the
document fields it names.

Each entry has:

  Field      Description
  ---------- -----------------------------------------------------------------
  document   Key of the target document, defined by the workflow profile
  field      Key of the field in that document
  text       The language, with optional `{{path}}` placeholders
  combine    `append` (default) or `set`: how text from several outcomes for
             the same field combines
  priority   For `set`: the highest priority supplies the value
  for_each   Optional. A list in the metrics, such as `metrics.findings`: the
             text is repeated for each item (see "Text for each item")
  where      Optional, with `for_each`: which items to repeat the text for

Example: a wetlands policy fills a yes/no field and a statement in a
categorical exclusion record.

``` json
"outcomes": [
  {
    "outcome_code": "resource_nearby",
    "applies_when": "condition_matched",
    "document_text": [
      { "document": "ce_record", "field": "ec_natural_resources_present", "text": "Yes", "combine": "set", "priority": 2 },
      { "document": "ce_record", "field": "ec_natural_resources_statement",
        "text": "NEPAssist reports a mapped wetland within 0.1 miles of the project area ({{layer.data_name}})." }
    ]
  },
  {
    "outcome_code": "resource_not_nearby",
    "applies_when": "condition_not_matched",
    "document_text": [
      { "document": "ce_record", "field": "ec_natural_resources_present", "text": "No", "combine": "set", "priority": 0 },
      { "document": "ce_record", "field": "ec_natural_resources_statement",
        "text": "NEPAssist reports no mapped wetland within 0.1 miles of the project area." }
    ]
  }
]
```

**Placeholders.** `{{path}}` takes a value from the evaluation:

- `policy.*` is the policy statement, such as `{{policy.reference}}`;
- `layer.*` is the data layer, such as `{{layer.data_name}}`;
- `metrics.*` is the layer's metrics, such as `{{metrics.feature_count}}` or
  `{{metrics.proximity.0.distance_m}}`;
- `result.*` is the layer result's `status` and `message`.

A missing value renders as an empty string. Only use metric placeholders in
outcomes for completed evaluations, since an indeterminate evaluation has no
metrics.

**Text for each item.** Some metrics are lists, such as the `findings` of an
inventory service (section 5.2). An entry with `for_each` renders its text
once for each item of the list, each on its own line, in list order. Inside
the text, `item.*` is the item:

``` json
{ "document": "screening_report", "field": "species",
  "for_each": "metrics.findings",
  "where": { "resource_type": "listed_species", "status": ["endangered", "threatened"] },
  "text": "{{item.name}} ({{item.status}}): Section 7 consultation planning indicated." }
```

- `for_each` is a path to a list in the layer's metrics.
- `where` is optional. Each key is a property of the item, and its value is
  the value the item must have, or a list of allowed values. An item must
  match every key. Use it to name only the items the policy is about, usually
  with the same values the policy's condition tests.
- If no item matches, or the list is empty or missing, the entry adds no
  text. Say "none present" or "none reported" in the not-matched or
  indeterminate outcome, not here.
- `for_each` needs `append`. `item.*` placeholders are valid only in an entry
  with `for_each`.
- The lines from one entry count as one text from one source in
  `document_fields`.

**Combining.** Several policies often write to the same field: every
natural-resource layer contributes to one statement, and any one of them can
make the yes/no field Yes.

- **`append`** puts every text on its own line, in the order of the screening
  result's `policy_evaluations`. Use it for statements and lists.
- **`set`** keeps one text: the entry with the highest `priority`, or the
  first on a tie. Use it for single-value fields. For a yes/no field, give the
  matched outcome a higher priority than the indeterminate one, and the
  indeterminate one a higher priority than the not-matched one. Then any match
  gives Yes, any unanswered layer otherwise gives "Not determined", and only an
  all-clear gives No.

All entries for one document field must use the same mode.

The rules for outcomes apply to their text. A document receives text only for
an evaluation state the catalogue defines, so a failed or unanswered query
never produces "No" language unless the catalogue writes an indeterminate
outcome for it. The screening result records the combined values in
`document_fields` (section 5), so the filled text can be audited back to the
outcomes that produced it.

------------------------------------------------------------------------

#### 3.5 ScreeningResult (Evaluation Output)

Records what a screening run found for a project footprint and the catalog
layers evaluated. Screening results contain per-layer status and metrics plus
policy evaluations. They do not change the catalog entities or make regulatory
determinations.

------------------------------------------------------------------------

### 4. Policy Logic Model (JsonLogic)

Policy conditions are expressed using structured trigger fields and optional
JsonLogic, enabling transparent, portable decision rules.

JsonLogic evaluates screening metrics such as: - Intersection presence -
Distance from feature - Attribute filters - Raster values

Example compound condition:

``` json
{
  "and": [
    { "==": [ { "var": "metrics.intersects" }, true ] },
    { ">":  [ { "var": "metrics.feature_count" }, 0 ] }
  ]
}
```

This approach: - Avoids embedding logic in code. - Supports DMN or
workflow integration. - Allows agencies to author policy safely.

A direct, unbuffered intersection shortcut is represented as:

``` json
{
  "trigger_type": "intersect",
  "intersect_required": true,
  "buffer_distance_m": null,
  "predicate_required": false
}
```

Some screening services answer a question instead of returning features. For
example, NEPAssist answers "Within 0.1 miles of an NWI wetland?" with yes, no,
or on demand. Such a layer records the answer in `metrics.answer`, and its
policy tests the answer:

``` json
{
  "trigger_type": "compound",
  "intersect_required": false,
  "buffer_distance_m": null,
  "predicate_required": true,
  "predicate": { "==": [ { "var": "metrics.answer.value" }, "yes" ] }
}
```

A raster layer supplies a value to test. For water depth, a bathymetry layer
is sampled within the footprint and recorded in `metrics.raster_sample`. This
predicate matches when any part of the project is in water shallower than
30 m:

``` json
{
  "trigger_type": "compound",
  "intersect_required": false,
  "buffer_distance_m": null,
  "predicate_required": true,
  "predicate": { "<": [ { "var": "metrics.raster_sample.min" }, 30 ] }
}
```

The policy must use the units and direction the layer's description states.

An inventory service lists what is present (`findings` mode, section 5.2).
A policy tests the list as a group with JsonLogic `some`, `all` or `none`, so
one policy covers every item of a kind, including items added to the source
later:

``` json
{
  "trigger_type": "compound",
  "intersect_required": false,
  "buffer_distance_m": null,
  "predicate_required": true,
  "predicate": {
    "some": [
      { "var": "metrics.findings" },
      { "and": [
        { "==": [ { "var": "resource_type" }, "listed_species" ] },
        { "in": [ { "var": "status" }, [ "endangered", "threatened" ] ] }
      ] }
    ]
  },
  "finding_resource_types": [ "listed_species" ]
}
```

`finding_resource_types` lists the resource types the condition tests. It
decides what a non-match means (section 5.2).

The shortcut only establishes whether the condition matched. The policy's
outcomes and actions supply the interpretation. More definitive guidance can
use multiple policy statements, JsonLogic predicates, or an external decision
model without changing the spatial metrics.

------------------------------------------------------------------------

### 5. Screening Result Model

Screening outputs use a standardized structure so policy evaluation is
consistent regardless of source system.

Core metrics include: - intersects (boolean) - feature_count -
intersect_area_m2 - min_distance_m - proximity counts with per-distance query
status (optional) - attributes_sample (optional) - raster_sample (optional) -
vertical_overlap (optional)

`raster_sample` may hold any results. Where they apply, use `value` (at a
point), `min`, `max` and `mean` (within the footprint) and `units`, so
policies can test them the same way across layers.

A service that answers a question instead of returning features records
`answer` in place of `intersects` and `feature_count`:

``` json
"metrics": {
  "answer": {
    "value": "yes",
    "question": "Within 0.1 miles of a historic property on the National Register of Historic Places?",
    "distance_m": 160.9,
    "source": "nepassist:NRHP"
  }
}
```

`value` is `yes` or `no`. An answer the service did not compute, such as
NEPAssist's `ondemand`, is not a no. Record the layer as `skipped` or `error`
with `metrics: null`, and the policy evaluation as `indeterminate`.

When a shared screening service answers several layers (section 3.1.1), the
result records each call in `service_calls`, and each layer result names its
call in `service_call_id`:

``` json
"service_calls": [
  { "call_id": "nepassist-1", "service_id": "nepassist",
    "called_at": "2026-04-02T16:20:00Z", "status": "ok", "message": null }
]
```

A call's `status` is `ok` or `error`. Every layer served by a failed call has
`status: error` and `metrics: null`, so one failed call visibly accounts for
every indeterminate evaluation it caused.

An inventory service records `findings` and `completeness` in place of
`intersects` and `feature_count` (section 5.2).

This creates a clean separation between spatial analysis, metric
generation, and policy evaluation.

Each policy evaluation records:

- `evaluation_state`: `completed`, `indeterminate`, or `not_evaluated`.
- `condition_matched`: boolean for a completed evaluation, otherwise null.
- `outcomes`: zero or more explicitly defined outcomes for the evaluation state.
- `message`: result context, including non-match or failure limitations.
- `references`: citations copied into the result for interpretation and audit.

A screening result also records `document_fields`: the value of each document
field after combining the `document_text` of every emitted outcome (section
3.4.1). Each entry lists its `document`, `field`, `value` and the `sources`:
the policy and outcome codes whose text produced the value.

A completed non-match may emit an outcome only when the catalogue explicitly
defines one with `applies_when: condition_not_matched`; otherwise it reports
context without manufacturing an inverse outcome. A service error is
indeterminate, not a non-match, and may emit only an explicitly defined
`evaluation_indeterminate` outcome.

A failed policy-specific proximity query records `status: error` for that
distance. A condition that requires the failed metric is indeterminate; a
failed query must not be converted to a successful zero count.

A null `vertical_overlap` means the vertical overlap is not known: the
project or the layer has no vertical extent, or their ranges can't be
compared (section 3.1.3). A condition that reads a null `vertical_overlap` is
indeterminate. It must not be treated as a non-match.

Multi-catalogue screening results record `catalogue_versions`, mapping every
loaded `catalog_id` to the exact catalogue version used. Each entry result also
records `catalogue_entry_id`, `catalogue_ids`, and `screening_readiness`; an
operational result also records `data_layer_id`. Each policy evaluation records
the owning `catalog_id`. `catalog_version` remains as a compatibility field and
may identify the registry version.

For `ok` or `warning` layer results, `metrics` contains the evaluated spatial
measurements. For `error` or `skipped`, `metrics` is null. Zero-valued metrics
are reserved for a successfully completed spatial query with no mapped
findings; missing data and unavailable services are not negative findings.

------------------------------------------------------------------------

### 5.1 Guides

- [Inventory screening](guides/inventory-screening/README.md): screening
  against services that list the species and other resources present, and
  saying what a missing item means.
- [Categorical exclusion language from NEPAssist results](guides/ce-document-text/README.md):
  turning NEPAssist yes/no answers into the extraordinary circumstances section
  of a categorical exclusion record.
- [Marine screening](guides/marine-screening/README.md): screening a
  seafloor cable against habitat and species layers by zone and depth, and
  testing water depth from a bathymetry raster.
- [Polygon screening](guides/polygon-screening/README.md): screening a drawn
  footprint against feature services, with buffers and failed queries, and
  filling a screening report.

------------------------------------------------------------------------

### 5.2 Inventory screening specification

An **inventory service** takes a project area and lists what is present:
listed species, critical habitat and other resources, out of thousands that
are possible. Species inventories work this way. They don't fit one DataLayer
per item:

- each species would need its own layer, policy and result line: thousands of
  each, with nearly identical policies;
- the list keeps changing, so the catalogue would always be out of date, and a
  species missing from it would be silently left out of screening;
- an item the service doesn't list often means "not surveyed", not "absent".

So the standard defines one request and response format for inventory
screening. A service may be the source itself, or a thin wrapper in front of
a source API that translates the request and returns the standard response.
Anyone may run a wrapper: the source's owner, an agency or a shared service
provider.

  File                                 What it defines
  ------------------------------------ -----------------------------------------
  `inventory-request.schema.json`      The request
  `inventory-response.schema.json`     The response
  `inventory-screening.openapi.yaml`   The service, as an OpenAPI description

#### In the catalogue

To a catalogue, an inventory service is one DataLayer with
`screening_mode: findings`. Its screening endpoint names a shared screening
service (section 3.1.1) whose record says `implements:
inventory-screening/1.3`. A catalogue may instead use one DataLayer for each
resource type the service reports; each layer's `response_key` is then the
resource type whose findings it carries.

The service's OpenAPI `securitySchemes` must match the `auth_details` of its
catalogue record (section 3.1.2).

#### Request

  Field               Description
  ------------------- --------------------------------------------------------
  footprint           The project footprint: a GeoJSON Feature with its CRS,
                      the same shape as a screening result's `footprint`
  search_distance_m   Optional. How far beyond the footprint to search. The
                      service may use its own distance, and says which it used
  resource_types      Optional. The resource types to report

#### Response

  Field                Description
  -------------------- -------------------------------------------------------
  service_id           The service that answered
  service_version      Its version
  source               The name of the source the findings come from
  data_current_as_of   The date the source data is current to
  search_distance_m    The search distance the service used
  findings             Each item present (below)
  completeness         What a missing item means (below). Required
  errors               Sources that could not be read, and the resource types
                       each affects

Each finding has a `finding_id`, `name` and `resource_type`, and may have a
`scientific_name`, `status` (such as a listing status or conservation rank),
`source`, `distance_m`, `url` and other `attributes`. The service defines its
resource types, such as `listed_species`, `critical_habitat` or
`migratory_bird`.

#### What a missing item means

Every response must say whether an item missing from `findings` means **no**
or **unknown**:

``` json
"completeness": {
  "absence_means": "unknown",
  "statement": "Complete for listed species. Migratory bird records are survey-based.",
  "by_resource_type": [
    { "resource_type": "listed_species", "absence_means": "no" },
    { "resource_type": "migratory_bird", "absence_means": "unknown" }
  ]
}
```

- **`no`** is the preferred case. The response is complete for the project
  area, so an item not listed is absent.
- **`unknown`** means an item not listed may still be present.
- **No indication counts as `unknown`.** The specification requires
  `completeness`, but a client that receives a response without it treats the
  whole response as unknown.
- **It is stated in each response,** not only in the catalogue's description
  of the service, because completeness can vary by area and date.
- **It can differ by resource type.** An entry in `by_resource_type` governs
  for its type. Any other type takes the value for the whole response.
- **A failed source is `unknown`.** A response lists each source it could not
  read in `errors`, and says `unknown` for the resource types affected.

The service's operator is responsible for stating completeness truthfully,
from what the source actually provides.

#### In the screening result

A layer in `findings` mode records:

- `metrics.findings`: the findings, in full. The result holds what is
  present, not a line for each of the thousands of items that aren't;
- `metrics.completeness`: copied from the response, so a reviewer can see
  whether "none" meant no or unknown;
- `metrics.findings_source`: the service, its version, the source and the
  date its data is current to.

An empty `findings` list with a completed call is a valid result. What it
means depends on `completeness`.

#### Evaluating a policy

A policy for a `findings` layer tests the list (section 4). Its evaluation
follows these rules:

- **The condition matches:** the evaluation is `completed`. A finding that is
  present is present, whatever the completeness.
- **The condition doesn't match,** and absence means `no` for every resource
  type in the policy's `finding_resource_types`: the evaluation is
  `completed`, and the policy's `condition_not_matched` outcome may say "none
  present".
- **The condition doesn't match,** and absence means `unknown` for any of
  those types: the evaluation is `indeterminate`. Only the policy's
  `evaluation_indeterminate` outcome applies, with wording such as "none
  reported".
- **A policy without `finding_resource_types`** is a completed non-match only
  when the whole response and every entry in `by_resource_type` say `no`.

Document text for a `findings` layer can name each finding. An entry with
`for_each: metrics.findings` repeats its text for each finding, and `where`
limits it to the findings the policy is about (section 3.4.1). For example:
"Northern long-eared bat (endangered): Section 7 consultation planning
indicated."

------------------------------------------------------------------------

### 6. Data Lifecycle and Governance

Each DataLayer includes lifecycle metadata to ensure defensibility:

  Field                     Purpose
  ------------------------- ------------------------------------
  status                    Track active vs deprecated layers
  supersedes_layer_id       Maintain lineage
  quality_description       Document screening reliability
  update_cadence            Support trust and refresh planning
  created_at / updated_at   Auditability

This supports transparent administrative records.

Policy outcomes and actions require the same governance discipline as layer
metadata. Catalog stewards should document the policy owner, reference,
jurisdiction, process model, and the basis for each outcome or action. Interim
screening shortcuts should use `basis_type: interim_interpretation` or
`screening_practice` rather than being presented as definitive policy
determinations.

Source records are transformed, not copied blindly. Before a candidate becomes
an operational DataLayer, a steward should verify ownership, access, geometry,
spatial reference, currency, quality, use constraints, and screening behavior.
The steward should also verify each authority citation, author explicit policy
conditions and outcomes, and test matched, non-matched, and service-failure
behavior.

The normalized database representation adds `catalogue_versions` and
`catalogue_layer_memberships`, plus an owning catalogue pair on
`policy_statements`. The exchange representation uses
`catalogue-registry.schema.json`. It preserves shared membership without
duplicating operational layers and does not standardize an organization's
research workflow.

------------------------------------------------------------------------

### 7. Intended Use in NEPA Workflows

The catalog supports: - Early project siting analysis - Environmental
risk flagging - Automated checklist population - Cross-agency
consistency - Reusable screening infrastructure - AI-assisted document
preparation grounded in authoritative data

It does not replace expert review, field validation, or consultation
requirements.

------------------------------------------------------------------------

### 8. Design Principles Recap

✔ Separate data description from policy meaning\
✔ Keep one model across the screening modes: features, answers and findings\
✔ Separate condition matches from policy outcomes and workflow actions\
✔ Support automation without hiding assumptions\
✔ Enable reuse across agencies and workflows\
✔ Preserve defensibility and transparency\
✔ Preserve candidates and data needs without adopting a source's schema\
✔ Keep screening readiness separate from metadata completeness\
✔ Record catalogue provenance for every layer and policy result\
✔ Allow incremental expansion without schema change\
✔ Allow explicit non-match outcomes but never infer an inverse policy result\
✔ Require every inventory to say whether a missing item means no or unknown\
✔ Map outcomes to document language as data, not code\
✔ Treat screening as advisory, not determinative
