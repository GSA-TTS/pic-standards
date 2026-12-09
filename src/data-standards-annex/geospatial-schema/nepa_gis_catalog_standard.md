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
  last_updated          Data currency
  quality_description   Known limitations
  layer_owner_org       Steward organization
  access_endpoints      How to retrieve the data
  screening_endpoints   Optional prebuilt screening APIs
  update_cadence        Expected refresh cycle
  status                active, deprecated, retired
  visibility            public, or restricted to authorized users

Each access endpoint has a `type`, `url` and `auth`, and may say:

  Field              Description
  ------------------ ---------------------------------------------------------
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
status (optional) - attributes_sample (optional) - raster_sample (optional)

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

- [Categorical exclusion language from NEPAssist results](guides/ce-document-text/README.md):
  turning NEPAssist yes/no answers into the extraordinary circumstances section
  of a categorical exclusion record.
- [Polygon screening](guides/polygon-screening/README.md): screening a drawn
  footprint against feature services, with buffers and failed queries, and
  filling a screening report.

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
✔ Separate condition matches from policy outcomes and workflow actions\
✔ Support automation without hiding assumptions\
✔ Enable reuse across agencies and workflows\
✔ Preserve defensibility and transparency\
✔ Preserve candidates and data needs without adopting a source's schema\
✔ Keep screening readiness separate from metadata completeness\
✔ Record catalogue provenance for every layer and policy result\
✔ Allow incremental expansion without schema change\
✔ Allow explicit non-match outcomes but never infer an inverse policy result\
✔ Map outcomes to document language as data, not code\
✔ Treat screening as advisory, not determinative
