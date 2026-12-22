## NEPA Categorical Exclusions Catalog

**Data Standard Overview (part of version 1.3 of the NEPA and Permitting Data and
Technology Standard; CE file schema version 1.3)**

### 1. Purpose

This data standard defines how an agency publishes its categorical exclusions
(CEs) as structured data.

It enables agencies to:

- Publish a versioned, complete inventory of their CEs.
- Record CEs adopted from other agencies (including CEs established by
  Congress) and trace them to the originating CE.
- Show where each CE comes from, as the agency reports it: administratively
  created by the agency, established by Congress, or adopted under section
  109(c) of NEPA.
- Keep core CE text separate from presentation, conditions and extraordinary
  circumstances.
- Group their CEs under their own tags.
- Record lifecycle, identity and source references for each record.
- Support search, filtering and reuse in CE tools.

This standard is the source of truth for agency CE files. CE Explorer
implements it: its harvester accepts files that are valid under this standard,
version 1.3, without conversion, and applies the same rules.

The catalog supports screening and workflow preparation. It does not make
legal applicability determinations by itself.

**Statutory basis.** Section 109 of NEPA (42 U.S.C. 4336c), as amended by
section 1108 of the Bipartisan American Affordability and Jobs Act of 2026,
requires each agency to notify CEQ of all of its CEs, stating whether each was
administratively created, established by Congress, or adopted from another
agency, and to notify CEQ of each new CE. It requires CEQ to keep an accurate,
publicly available record of each CE. This standard records those three origins
and the source of each CE. The statute does not prescribe a file format:
publishing a file under this standard is how CEQ plans to keep its record
accurate. See CEQ's CE inventory guidance for the notification deadlines and
procedures. The statutes, regulations and agency procedures that establish each
CE remain the authoritative legal sources.

------------------------------------------------------------------------

### 2. Conceptual Model

  Concept                         Answers the Question
  ------------------------------- ---------------------------------------------
  Agency and release              Who publishes this file, and which release is it?
  Catalog coverage                What does the file cover, and is it complete?
  Core exclusion                  What is the CE, and is it active?
  Exclusion detail                How is the CE titled and grouped for readers?
  Condition                       What limits or procedures apply to the CE?
  Extraordinary circumstance      Which circumstances call for further review under the agency's procedures?
  Adoption lineage                Was the CE adopted, and from which CE?
  Tag                             What is the CE about, in the agency's own categories?
  Reference                       Which document, and which part of it, supports a record?

One file holds one agency catalog. Child records join to a core exclusion by
`source_exclusion_id`:

    file -> core_exclusions -> exclusion_details (0 or 1 per CE)
                            -> exclusion_conditions (0 or more per CE)
                            -> exclusion_extraordinary_circumstances (0 or more per CE)
                            -> adopted_categorical_exclusions (1 per adopted CE)
                            -> tags (0 or more per CE: a defined tag or free text)
    file -> tags (tag definitions, 0 or more per file)

------------------------------------------------------------------------

### 3. File Structure

| Field | Required | Meaning |
|---|---|---|
| `schema_version` | Yes | `1.3` for new files. `1.0`, `1.1` and `1.2` are accepted unchanged |
| `agency` | Yes | `abbreviation` (uppercase, matches the PIC registry), optional `name`, and `legal_reference` (`citation` and HTTPS `url`) |
| `published` | Recommended | `version` (the agency's release label), `last_updated`, `current_as_of` |
| `catalog` | Yes from 1.1 | `scope` (`agency`, `bureau` or `program`), `is_complete_catalog`, optional `name` |
| `references` | No | Documents the catalog as a whole is drawn from |
| `categorical_exclusions` | Yes | The four CE tables below. All four arrays are required, and may be empty |
| `adopted_categorical_exclusions` | When any CE is adopted | One lineage record per adopted CE |
| `tags` | No (1.3 only) | The agency's tag definitions (section 4.8) |

`published.version` is the agency's own release label and is independent of
`schema_version`. `last_updated` is when the CE content last changed.
`current_as_of` is the date through which the agency has checked that the
release is current.

`catalog.is_complete_catalog` is the agency's statement that the file holds
every CE in the declared scope. CE Explorer relies on it: a complete agency
catalog replaces all of that agency's non-authoritative baseline records. It is
an assertion to review, not proof.

------------------------------------------------------------------------

### 4. Records

#### 4.1 Core exclusion

| Field | Required | Meaning |
|---|---|---|
| `source_exclusion_id` | Yes | Stable identifier for the CE (section 4.7) |
| `citation` | Yes | The agency's citation or code, such as `App. B, B5.15`. Shown to readers; not an identifier |
| `ce_core` | Yes | The operative CE text. For an adopted CE, the text as this agency states it |
| `adopted` | No (default false) | True when adopted from another agency |
| `status` | No (default `active`) | `active` or `deprecated`. Tools hide deprecated CEs by default but keep them |
| `status_note` | No | Why the CE has its status |
| `effective_from`, `effective_to` | No | When the CE was in effect |
| `identity` | No | How the ID was issued: `status` (`bootstrap`, `ceq_issued`, `provisional`), `issuer`, `issuance_reference`, `legacy_ids` |
| `review` | No | `status` (`unreviewed`, `reviewed`); a reviewed record needs `reviewed_at` and `reviewing_organization` |
| `references` | No | Documents that establish the CE. Where the agency's sources identify a statute as the CE's basis, include a `statute` basis reference (section 4.5.1) |
| `tags` | No (1.3 only) | Tags on this CE (section 4.8) |
| `ce_core_annotations` | No (1.2 or later) | Deletion marks on `ce_core` (section 4.6) |

#### 4.2 Exclusion detail

At most one per CE. All fields except `source_exclusion_id` are optional.

| Field | Meaning |
|---|---|
| `display_title` | A short title for this CE |
| `section_header`, `section_header_id` | The heading of the source section that groups this CE with others, and a stable ID for it. Use the same pair on every CE in the section |
| `intro_text` | Context the source prints before the CE or its group |
| `source_url` | HTTPS link to the authoritative text of this CE |
| `header` | Legacy field kept for files written before `display_title` and `section_header` were separate |

#### 4.3 Conditions and extraordinary circumstances

Each record attaches one qualifier to one CE. A qualifier that applies to
several CEs is repeated on each, with the same ID:

- `exclusion_conditions`: `source_exclusion_id`, `condition_text`, optional
  `condition_id`, `requirement_type` and `references`.
- `exclusion_extraordinary_circumstances`: `source_exclusion_id`,
  `circumstance_text`, optional `extraordinary_circumstance_id` and
  `references`.

Every record that shares a `condition_id` or `extraordinary_circumstance_id`
must carry an identical definition: the same text, type and references. A CE
lists each shared qualifier once.

`requirement_type` says what kind of requirement a condition is:

- `application_condition`: a limit the proposal must meet to use the CE.
- `application_procedure`: a step the agency follows when applying the CE.
- `documentation_requirement`: what the agency must record.
- `interpretive_guidance`: how to read the CE's terms.

An agency's NEPA procedures identify extraordinary circumstances and the
process the agency follows if one is present. These records list the ones
that apply to each CE.

#### 4.4 Adoption lineage

When a core exclusion has `adopted: true`, the file must contain exactly one
`adopted_categorical_exclusions` record for it, and no other CE may have one.

| Field | Required | Meaning |
|---|---|---|
| `source_exclusion_id` | Yes | The adopted CE in this catalog |
| `adopted_from_agency_abbreviation` | Yes | The originating agency |
| `adopted_from_source_exclusion_id` | Yes | The originating agency's ID for the CE. Tools link adoptions by this ID, never by citation text |
| `adopted_text` | Yes | The adopted text as this agency adopted it. It stands even if the origin later changes |
| `adopted_from_agency`, `adopted_from_citation` | No | Readable context |
| `adoption_scope` | No | `full`, `partial` or `modified`. A `partial` adoption requires `adopted_from_locator` |
| `adopted_from_locator`, `adopted_from_version` | No | The exact part and edition adopted |
| `adoption_date`, `adoption_notice_date`, `adoption_notice_url`, `adoption_authority_citation` | No | The adoption event and its authority |
| `effective_from`, `effective_to` | No | When the adoption was in effect |
| `notes`, `references` | No | Context and supporting documents |
| `adopted_text_annotations` | No (1.2 or later) | Deletion marks on `adopted_text` |

The originating agency's own record is not changed by an adoption. CE Explorer
adds the resolved link to the originating CE in its download file; that link
is not part of an agency catalog.

#### 4.5 References

A reference has a required `citation` and optional `url` (HTTPS), `locator`
(section, paragraph or page), `document_version`, `document_date`,
`source_kind` (`implementing_procedures`, `regulation`, `statute`,
`adoption_notice`, `guidance`, `other`) and `role` (`basis`, `condition`,
`extraordinary_circumstance`, `adoption`, `related`).

Only references on a core exclusion's own row describe where the CE comes
from. References on details, conditions, extraordinary circumstances,
adoption records and the file as a whole do not.

#### 4.5.1 CEs with a statutory basis

Some CEs come from a statute rather than from the agency's own procedures, for
example a provision that says certain actions "shall be categorically
excluded." This standard records what the agency's sources say about a CE's
basis. It does not decide whether a statute established a CE; that is a
question for the agency and CEQ.

When the agency's sources identify a statute as the basis of a CE, the core
exclusion's `references` should include a reference with `"role": "basis"` and
`"source_kind": "statute"` that cites the provision, with the U.S. Code
section in `locator` and a `url` where one exists. The regulation, handbook or
procedures in which the agency lists the CE go in separate references with
`"role": "related"`. This example is fictional:

```json
"references": [
  {
    "citation": "Example Public Lands Act of 2024, § 12(b)",
    "locator": "99 U.S.C. 1234(b)",
    "url": "https://example.gov/statutes/example-public-lands-act#sec-12",
    "source_kind": "statute",
    "role": "basis"
  },
  {
    "citation": "EDNR NEPA Implementing Procedures",
    "locator": "App. D, D1",
    "source_kind": "implementing_procedures",
    "role": "related"
  }
]
```

Two cases need care:

- **A statute directs the agency to establish a CE.** If the agency's own
  procedures create the CE, its basis is those procedures
  (`implementing_procedures` or `regulation`). Cite the statute with
  `"role": "related"`.
- **A statute and a regulation both state the CE.** If the statute provides the
  CE and a regulation repeats or implements it, the statute is the `basis` and
  the regulation is `related`. If the agency's sources treat the regulation as
  the basis, record it that way.

Tools read a CE's origin from the file in this order:

1. **Adopted:** `adopted` is true.
2. **Statutory basis:** otherwise, any `basis` reference on the core row has
   `source_kind` `statute`. One such reference is enough, even if the CE has
   other `basis` references.
3. **Agency procedures:** otherwise.

Tools should present the second case as what the agency reports, for example
"statutory basis reported by the agency," not as a legal finding.

An adopted CE is shown as adopted, whatever the basis of the originating CE.
The adopting agency does not add a `statute` basis reference to its own row.
The adoption record names the originating CE, and tools can follow
`adopted_from_source_exclusion_id` to the originating agency's record.

Agencies may also show the basis to readers, for example with a U.S. Code
citation as the CE's `citation`, a `section_header` such as "Established by
statute", or `intro_text`. These are conventions for readers. Tools do not
rely on them.

The check (section 5) cannot tell whether a statute is the basis of a CE, so it
does not report a missing `statute` reference.

#### 4.6 Deletion marks

Agencies sometimes print words struck through, for example the originating
agency's name in an adopted CE. Plain text cannot show this, so a deletion mark
records it without changing the text:

```json
{ "type": "deletion", "start": 0, "end": 11, "text": "Coast Guard" }
```

`start` and `end` count Unicode code points from zero, with `end` excluded.
`text` must equal that span exactly. Marks are listed in order, do not
overlap, and number at most 64. They require `schema_version` 1.2 or later.

#### 4.7 Identifiers

`source_exclusion_id` values are issued, or their form is guided, by CEQ. They
are not invented by the agency at publication time, derived from citations,
or assigned by PIC. An ID stays the same in every release for the same CE.
Across agencies, a CE is identified by the pair (`agency.abbreviation`,
`source_exclusion_id`). `identity.status` records where an ID came from:

- `bootstrap`: from the CEQ-compiled baseline, not a formal CEQ issuance.
- `ceq_issued`: formally issued by CEQ.
- `provisional`: used until an ID is issued.

#### 4.8 Tags

Tags let an agency group its CEs under its own categories, such as a resource
area or a kind of activity. They are optional and require `schema_version` 1.3.

Tags differ from section headings. `section_header` (section 4.2) is where a CE
sits in the agency's document: one heading per CE, following the document's
layout. Tags are what a CE is about: a CE can have several, and a tag can apply
to CEs in different sections.

**Tag definitions.** The top-level `tags` array, once per file, defines the
agency's tags:

| Field | Required | Meaning |
|---|---|---|
| `tag_id` | Yes | ID of the tag, unique in the file. At most 64 characters |
| `name` | Yes | The tag as readers see it. At most 120 characters |
| `category` | No | Free text naming the agency's category for the tag, such as `Resource area`. At most 120 characters |
| `description` | No | What the tag covers. At most 1,000 characters |

A file defines at most 500 tags.

**Tags on a CE.** A core exclusion's `tags` array lists the tags that apply to
it, at most 50. Each item is exactly one of:

- `{ "tag_id": "…" }`: a tag defined in the same file;
- `{ "name": "…" }`: a free-text tag with no definition, at most 120 characters.

```json
"tags": [
  { "tag_id": "recreation" },
  { "name": "Trail work" }
]
```

Tags are scoped to the agency's file. A `tag_id` means nothing outside it, and
nothing links one agency's tags to another's, even when the IDs or names match.
An adopted CE does not inherit the originating CE's tags; the adopting agency
tags its own row.

Agency tags are not PIC's classifications (section 6). Those are PIC's
cross-agency labels, kept outside agency files.

------------------------------------------------------------------------

### 5. Rules Beyond the JSON Schema

`categorical-exclusions.schema.json` checks each record's shape. A valid
catalog must also meet these rules. `npm run check:ce -- FILE` checks a file
against the schema and these rules, and CE Explorer's harvester applies them
too:

- `source_exclusion_id` is unique in `core_exclusions`.
- Every detail, condition, extraordinary circumstance and adoption record
  names an existing core exclusion.
- A CE has at most one detail record.
- Records sharing a qualifier ID have identical definitions, and a CE does
  not list the same qualifier ID twice.
- Every adopted CE has exactly one adoption record, and every adoption record
  belongs to a CE marked adopted.
- `effective_from` is not after `effective_to`.
- Deletion marks are ordered, do not overlap, stay within the text, and match it.
- `tag_id` is unique in the top-level `tags` list.
- Every `tag_id` on a CE is defined in the same file's `tags` list.
- A CE does not list the same tag twice: the same `tag_id`, or the same
  free-text `name`.

CE Explorer's harvester also checks that `agency.abbreviation` matches the
agency it fetched the file for, and warns when an ID changes for a known
citation. Those checks depend on CE Explorer's registry of agencies, so they
are not part of this standard.

------------------------------------------------------------------------

### 6. Database Model

The SQL files store a catalog in normalized PostgreSQL tables:

- `001_create_ce_catalog.sql` and `002_rename_source_identifiers.sql` create
  the original tables.
- `003_align_with_source_contract.sql` aligns them with this standard. It
  renames `code_or_citation` to `citation`, `link` to `source_url` and
  `adopted_notes` to `notes`, adds the lifecycle, identity, review, reference,
  qualifier and adoption columns, and relaxes NOT NULL where the JSON field is
  optional.
- `004_load_catalog_function.sql` adds `ce_load_catalog(jsonb)`, which loads
  one catalog document into the tables. Loading a release again replaces its
  rows.
- `005_agency_tags.sql` accepts `schema_version` 1.3 and adds agency tags:
  `ce_catalog_tags` holds a catalog's tag definitions, and `ce_exclusion_tags`
  the tags on each CE, each row either a defined tag or a free-text name, in
  file order. It replaces `ce_load_catalog` with a version that also loads tags.
- `example-data/seed_migration.sql` loads the example catalog with
  `ce_load_catalog`.

Lists of references and deletion marks are stored as `jsonb` in the JSON
shape. A release is keyed by (`agency_abbreviation`, `version`).

The `ce_exclusion_classifications` table holds PIC's category and tags. These
are a PIC overlay and are not part of an agency catalog. Agency tags (section
4.8) are stored in their own tables, apart from it.

------------------------------------------------------------------------

### 7. Examples

- [`example-data/categorical-exclusions.json`](./example-data/categorical-exclusions.json):
  a small fictional catalog that uses every part of the standard except tags.
- [`example-data/categorical-exclusions-tagged.json`](./example-data/categorical-exclusions-tagged.json):
  a short version 1.3 catalog with defined and free-text tags, and an untagged CE.
- [`worked-implementations/`](./worked-implementations/README.md): short
  excerpts of real catalogs (DOE's live file and a PIC-drafted EPA file) and of
  CE Explorer's download file.
- [`guides/ce-data-file-update-guide.md`](./guides/ce-data-file-update-guide.md)
  ([PDF](./guides/ce-data-file-update-guide.pdf)): how to update an agency's
  data file by hand, with a script that checks it against this standard.
- [`guides/ce-file-hosting-guide.md`](./guides/ce-file-hosting-guide.md)
  ([PDF](./guides/ce-file-hosting-guide.pdf)): what an agency's web team needs
  to set up so the CE Explorer harvester can download the agency's data file.

------------------------------------------------------------------------

### 8. Changes in Version 1.3

- **Added tags.** An optional top-level `tags` list defines the agency's tags,
  and an optional `tags` list on each core exclusion applies them, by ID or as
  free text (section 4.8). Tags require `schema_version` 1.3.
- **Deletion marks** are allowed in version 1.2 or later.
- **Statutory basis.** Section 4.5.1 describes how to record a CE whose basis,
  as the agency's sources identify it, is a statute.

Every file valid under versions 1.0, 1.1 and 1.2 stays valid without changes,
and a version 1.3 file without tags is valid. To move a file to 1.3, change
`schema_version` to `1.3`; nothing else is required.

------------------------------------------------------------------------

### 9. Changes from the v0.1 Draft

Version 1.2 replaced the v0.1 draft. It brings in what CE Explorer's first
implementation showed agency files need, so the standard and CE Explorer use
one format.

- **Top level.** `metadata` and the per-dataset `metadata` objects are replaced
  by `schema_version`, `agency`, `published`, `catalog` and `references`.
  `adopted_categorical_exclusions` is now an array of lineage records.
- **Relational only.** The flat `exclusions` and `adopted_exclusions`
  structures are removed. `structure_type` is gone.
- **Renamed fields.** `code_or_citation` is now `citation` (required).
  `legal_reference.link` is now `url` (required, HTTPS).
  `exclusion_details[].link` is now `source_url` (optional). `adopted_notes`
  is now `notes`. The detail `header` is kept but superseded by
  `display_title` and `section_header`.
- **Classifications removed** from the agency file. Category and tags are a
  PIC overlay.
- **Added:** catalog coverage, lifecycle, identity, review, structured
  references, condition requirement types, shared qualifier IDs, section
  headings, the adopted text snapshot, adoption details and deletion marks.
- **Record timestamps** (`created_at`, `updated_at`) are no longer in the file.
  The database keeps them.

To convert a v0.1 relational file: move `metadata` into `agency`, rename the
fields above, move each dataset's `version`, `last_updated` and
`current_as_of` into `published`, add `catalog`, turn
`adoption_relationships` into the `adopted_categorical_exclusions` array with
each CE's `adopted_text`, and set `schema_version` to `1.3`, the current version.

------------------------------------------------------------------------

### 10. Intended Use in NEPA Workflows

The catalog supports:

- CE inventory publication and maintenance.
- CE filtering by qualifiers, status, source and the agency's tags.
- Adopted CE lineage tracking.
- Standardized CE data exchange between tools.
- Grounding CE assistant and explorer interfaces in a consistent schema.

It does not replace legal interpretation, agency policy review, or program-level
NEPA judgment.
