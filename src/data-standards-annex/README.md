# Data Standards for Supporting Data

This directory contains the supporting data standards in version 1.3 of the
Environmental Review and Authorization Data Standards, and implementation artifacts
for NEPA-supporting data systems across multiple domains. Each domain is maintained
in its own subdirectory and can evolve independently while following the common
artifact pattern described below.

Current domains:

- Geospatial screening catalogs (`geospatial-schema`)
- Categorical exclusions (`ce-schema`)

The [standard document for version 1.3](../../docs/data-standard-v1.3.md#data-standards-for-supporting-data)
introduces both as supporting data standards. Both are part of version 1.3. CE files also state
the version of the CE file format they follow (`schema_version`, currently 1.3),
which CE Explorer's harvester checks.

## Statutory basis

Section 209 of NEPA (42 U.S.C. 4347), as amended by the Bipartisan American
Affordability and Jobs Act of 2026 (BAAJA), directs CEQ to publish data
standards for authorization data. The annex standards relate to it as follows:

- **Categorical exclusions.** Section 109 of NEPA (42 U.S.C. 4336c), as amended
  by section 1108 of BAAJA, requires each agency to notify CEQ of its CEs and
  requires CEQ to keep an accurate, publicly available record of them. The CE
  standard is the format CEQ uses for that record. The statute does not
  prescribe a file format.
- **Geospatial screening catalogs.** Geospatial information is one of the
  categories of data in section 209(b)(1)(B)(ii). The catalog supports the
  integrated GIS analysis tools, the automated project screening, and the
  public screening criteria described in section 209(b)(2)(A)(ii)(II), (III)
  and (V).

The annex standards are not the implementation guidance that section 209(b)(2)
directs CEQ to publish, and following them does not by itself meet the minimum
functional requirements listed there.

## Repository structure

### [`geospatial-schema`](./geospatial-schema/)

Primary assets:

- `00*_*.sql`: PostgreSQL baseline and additive migrations for GIS catalogue
  entities, including policy outcomes, multi-catalogue memberships,
  catalogue visibility, keywords and entry order, each layer's screening
  mode, shared screening services, inventory screening, and vertical extent.
- `example-data/seed_migration.sql`: idempotent sample seed migration.
- `example-data/*.json`: starter sample records by entity.
- `*.schema.json`: JSON schema definitions, including the multi-catalogue
  registry, operational layers, shared screening services and endpoint
  authentication, policy outcomes, and screening evaluations.
- `guides/`: worked examples that fill document fields from screening results:
  categorical exclusion language from NEPAssist answers, and polygon screening.
- `guides/ce-document-text/`: turning yes/no screening answers into the
  extraordinary circumstances section of a categorical exclusion record.
- `guides/polygon-screening/`: screening a drawn footprint against feature
  services, with buffers and failed queries, and filling a screening report.
- `guides/inventory-screening/`: screening against services that list the
  species and other resources present, and saying what a missing item means.
- `guides/marine-screening/`: screening a seafloor cable by zone and depth,
  and testing water depth from a bathymetry raster.
- `inventory-request.schema.json`, `inventory-response.schema.json` and
  `inventory-screening.openapi.yaml`: the inventory screening specification,
  the one request and response format for such services.
- `nepa_gis_catalog_standard.md`: geospatial design document.

### [`ce-schema`](./ce-schema/)

Primary assets:

- `categorical-exclusions.schema.json`: CE JSON schema, version 1.3, the
  source of truth for agency CE files. CE Explorer's harvester accepts files
  that are valid under it. `npm run check:ce -- FILE` checks a file against it
  and the cross-record rules.
- `00*_*.sql`: PostgreSQL baseline, migrations for normalized CE storage, and
  a `ce_load_catalog` function that loads a catalog document.
- `example-data/categorical-exclusions.json`: a small fictional catalog.
- `example-data/categorical-exclusions-tagged.json`: a short version 1.3
  catalog with agency tags.
- `example-data/seed_migration.sql`: idempotent seed that loads the example.
- `worked-implementations/`: short excerpts of real DOE and EPA catalogs and
  of CE Explorer's download file.
- `guides/ce-data-file-update-guide.md` (and a PDF copy): how to add and
  change CEs, adoptions, conditions and extraordinary circumstances in an
  agency's data file, and how to check it.
- `guides/ce-file-hosting-guide.md` (and a PDF copy): how to host an agency's
  data file so the CE Explorer harvester can download it.
- `nepa_ce_catalog_standard.md`: CE design document.

## Usage model

Each domain follows the same working pattern:

1. Apply the baseline SQL migration.
2. Load sample data with the provided seed migration.
3. Validate or transform data against the JSON schemas.
4. Extend with additive migrations as standards evolve.

## Notes

- SQL examples target PostgreSQL 13 or later and need no extensions;
  `gen_random_uuid()` is built in.
- Seed scripts are designed to be rerunnable (`ON CONFLICT` where applicable).
- This repository is focused on standards and sample implementation artifacts,
  not a deployed application.
