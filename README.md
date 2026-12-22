# Environmental Review and Authorization Data Standards

This repository includes a toolkit for implementation of the [Environmental Review and Authorization Data Standards](https://permitting.innovation.gov/resources/data-standard/) (before version 1.3, the NEPA and Permitting Data and Technology Standard), including the API definition, schemas, sample data, and database artifacts. Current version: **1.3, release candidate**: see the [standard document](docs/data-standard-v1.3.md), which is in review. Version 1.2 remains the published version until 1.3 is released.

Sample data is entirely notional to illustrate data structure and does not reflect any actual projects, environmental review or permitting, or other formal position of the US government. No endorsement is implied.

## What's here

| Path                                                       | What it is                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/openapi/openapi.yaml`, `openapi.json`                 | The standard's REST API, as OpenAPI 3.1                                                                                                                 |
| `src/openapi/swagger.json`                                 | The same API as Swagger 2.0                                                                                                                             |
| `src/jsonschema/nepa.schema.json`                          | JSON Schema for a data document: one array of rows per table                                                                                            |
| `src/crosswalk/database_crosswalk.csv`                     | Every column with its database type and description                                                                                                     |
| `src/json/all_entities.json`, `src/yaml/all_entities.yaml` | A sample data document in JSON and YAML                                                                                                                 |
| `src/database/`                                            | PostgreSQL schema and sample data for each version, and upgrade scripts. See [Versions and upgrades](#versions-and-upgrades)                            |
| `docs/data-standard-v1.3.md`                               | The standard document, version 1.3 (release candidate, in review), including the Data Standards for Supporting Data                                     |
| `docs/identifiers.md`                                      | The `identifiers` property added in 1.3: its shape, rules and lookups                                                                                   |
| `implementation-guide/`                                    | Worked examples of systems exchanging data with the standard, version 1.3. See its [README](implementation-guide/README.md)                             |
| `implementation-guide-v1.2/`                               | The same guide for version 1.2, archived. See its [README](implementation-guide-v1.2/README.md)                                                         |
| `src/data-standards-annex/`                                | Standards for categorical exclusions and geospatial screening catalogs, part of version 1.3. See its [README](src/data-standards-annex/README.md)       |
| `src/milestone-taxonomy/`                                  | Milestone types for Tier 1 case events, versioned separately, with a Permitting Dashboard crosswalk. See its [README](src/milestone-taxonomy/README.md) |

## Tables

`project`, `process_instance`, `document`, `comment`, `engagement`, `case_event`, `gis_data`, `gis_data_element`, `decision_element`, `process_model`, `process_decision_payload`, `legal_structure` and `user_role`. Every table also carries the provenance columns `record_owner_agency`, `data_source_agency`, `data_source_system`, `data_record_version`, `last_updated` and `retrieved_timestamp`. The crosswalk CSV describes every column.

## Using the standard

Validate your own data documents (JSON or YAML) against the JSON Schema:

```bash
npm install
node scripts/validate-data.js path/to/data.json path/to/data.yaml
```

A document is an object keyed by table name, each holding an array of rows, like `src/json/all_entities.json`. Unknown tables and columns are rejected; columns the database allows to be empty accept `null`. The validator also checks that each milestone (a `case_event` with `tier` 1) uses a type from the [milestone taxonomy](src/milestone-taxonomy/) and a milestone status.

## Versions and upgrades

| File                                     | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema-v1.0.0.sql`, `seed-v1.0.0.sql`   | Version 1.0 schema and sample data                                                                                                                                                                                                                                                                                                                                                                                          |
| `schema-v1.2.0.sql`, `seed-v1.2.0.sql`   | Version 1.2 schema and sample data                                                                                                                                                                                                                                                                                                                                                                                          |
| `schema-v1.3.0.sql`, `seed-v1.3.0.sql`   | Version 1.3 schema and sample data                                                                                                                                                                                                                                                                                                                                                                                          |
| `schema-v1.0.0-to-1.2.0.sql`             | Upgrades a 1.0 database to 1.2                                                                                                                                                                                                                                                                                                                                                                                              |
| `schema-v1.2.0-to-1.3.0.sql`             | Upgrades a 1.2 database to 1.3. Adds an `identifiers` column to every table (see [identifiers](docs/identifiers.md)); `title` on `process_instance`; project, actor, step and message columns on `case_event`; code, kind and version on `process_model`; order, required and type on `decision_element`; status, respondent, evidence and history on `process_decision_payload`. Also rewrites unclear column descriptions |
| `patch-v1.2.0-comment-public-access.sql` | Renames `comment.public_acess` to `public_access` in databases built from the 1.2 SQL before 2026-11-03. Safe to run more than once                                                                                                                                                                                                                                                                                         |

The SQL is plain PostgreSQL with no extensions, roles or hosting-specific settings. To create a 1.3 database with the sample data:

```bash
createdb nepa
psql -d nepa -v ON_ERROR_STOP=1 -f src/database/schema-v1.3.0.sql -f src/database/seed-v1.3.0.sql
```

An upgraded database (1.0 to 1.2 to 1.3, or 1.2 to 1.3) has the same tables, columns and constraints as a new 1.3 database.

## Changelog

**1.2 → 1.3 (release candidate):** see the changelog in the [standard document](docs/data-standard-v1.3.md#changelog).

- New `identifiers` column on all tables (see [identifiers](docs/identifiers.md))
- process_instance: added title
- process_model: added model_code, model_kind, model_version, effective_date
- decision_element: added sort_order, required, element_type
- process_decision_payload: added status, completed_at, respondent, response_basis, related_document_id, supersedes_payload_id, is_current
- case_event: added parent_project_id, actor, actor_type, related_decision_element_id, response_required, from_party, to_party, baseline_date, target_date
- Milestones are Tier 1 case events: their `type` comes from the [milestone taxonomy](src/milestone-taxonomy/) (versioned separately, with a Permitting Dashboard crosswalk) and their `status` is planned, in progress, paused, completed, cancelled or not applicable
- Clearer descriptions for several case_event, decision_element and process_decision_payload columns
- All new columns are optional, so 1.2 data stays valid, except Tier 1 events whose type or status is not from the milestone lists
- New implementation guide for 1.3; the 1.2 guide is archived
- The standard document adds Data Standards for Supporting Data for categorical exclusions and GIS screening catalogs

**1.2 corrections (2026-11):**

- `comment.public_acess` is renamed to `public_access` in the reference database and the 1.2 SQL; use the patch script for existing databases.
- The JSON Schema is now generated from the reference database. Documents are keyed by table name (`project`, not `projects`), unknown tables and columns are rejected, and nullable columns accept `null`.
- Rules the database does not enforce were removed from the JSON Schema: allowed-value lists (project, process and case event status, GIS purpose) and required fields other than `id` and `created_at`.
- Column types now follow the database: foreign keys are integers, `json`/`jsonb` columns accept any JSON value, and text columns are strings.
- Column descriptions now come from the database's column comments.
- OpenAPI files are OpenAPI 3.1, converted from the PostgREST definition.
- The crosswalk CSV no longer has an `is_generated` column.

**1.1 → 1.2:**

- New provenance properties on all tables (data_record_version, data_source_agency, data_source_system, last_updated, record_owner_agency, retrieved_timestamp)
- decision_element: added expected_evaluation_data, response_data (JSON)
- document: added document_files (JSON)
- process_instance: added process_code
- Type changes: document_summary, document_toc, result_data now JSON format

**1.0 → 1.1:**

- Added SQL database files to toolkit (no data structure changes)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). This project follows the [TTS Code of Conduct](https://handbook.tts.gsa.gov/about-us/code-of-conduct/).

## Public domain

This project is in the worldwide [public domain](LICENSE.md). All contributions are released under the [CC0 1.0 Universal public domain dedication](https://creativecommons.org/publicdomain/zero/1.0/).
