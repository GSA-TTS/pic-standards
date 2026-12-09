# CE Worked Implementations

Small excerpts of real categorical exclusion (CE) catalogs written to this
standard, plus an excerpt of what CE Explorer serves for download. Each catalog keeps a few CEs chosen to show a
different part of the standard. `npm run validate:annex` checks each
`source.json` against the schema and the rules in section 5 of the
[standard](../nepa_ce_catalog_standard.md).

| Path | What it is |
|---|---|
| `doe/source.json` | Four CEs from DOE's live catalog: one active, one deprecated and two adopted |
| `epa/source.json` | Three CEs from the EPA draft catalog, one from each of its sections |
| `download/exclusions-excerpt.json` | Three of the same DOE CEs as they appear in CE Explorer's download file |

## Sources

| File | Source |
|---|---|
| DOE | DOE's published catalog, <https://www.energy.gov/media/366780>, retrieved 2026-10-30 |
| EPA | A draft catalog PIC wrote for EPA (see below), 2026-11-02 |
| Download | CE Explorer's `/data/exclusions.json`, 2026-10-30 |

Each excerpt keeps the source file's metadata and, for the chosen CEs, every
record exactly as published: core exclusion, detail, conditions,
extraordinary circumstances and adoption. There are two changes:
`catalog.is_complete_catalog` is set to `false`, because an excerpt is not
the agency's whole catalog, and links to a hosted copy of DOE's procedures
use the placeholder host `ce-explorer.example.org`. The full DOE file has 132 CEs; the full EPA draft
has 22.

**The EPA catalog is a PIC draft, not an EPA publication.** PIC wrote it from
40 CFR 6.204 and EPA's adoption notices while onboarding EPA. EPA has not
reviewed or attested to it. Use it only as an example of the format.

## What the DOE excerpt shows

Each item names the part of the standard it illustrates.

- **Shared qualifiers (section 4.3).** B5.15 (`d1e65bd7-…`) carries seven
  conditions and DOE's one extraordinary circumstance. Three of the
  conditions, from Section 5.4 of DOE's procedures, are repeated with the same
  ID and identical text on the three active CEs in the excerpt. In the full
  catalog, DOE's 645 condition records use only 13 distinct IDs.
- **Requirement types (section 4.3).** B5.15's conditions use all four:
  `application_condition`, `application_procedure`,
  `documentation_requirement` and `interpretive_guidance`.
- **Lifecycle (section 4.1).** A1 (`23f8d936-…`) is `deprecated`, with a
  `status_note` explaining that it is no longer a CE. It carries no
  conditions, and it is the excerpt's only CE under a shared section heading
  (`Administrative and routine actions`).
- **Identity (section 4.7).** B5.15 is `bootstrap` (from the CEQ baseline)
  with the legacy ID `DOE-1--5-86`. The other three are `provisional`.
- **Adoption (section 4.4).** L14 (`0e5fff43-…`) is adopted from the U.S.
  Coast Guard. Its adoption record has the originating ID (`89bb7f2a-…`), the
  full `adopted_text`, and the adoption notice date and link. The USDA
  adoption (`425e0f25-…`) uses `adoption_scope: partial` with an
  `adopted_from_locator`.
- **Deletion marks (section 4.6).** DOE prints "Coast Guard" struck through
  at the start of L14. Both `ce_core_annotations` and
  `adopted_text_annotations` mark characters 0 to 11.

## What the EPA excerpt shows

- **Section headings (section 4.2).** Each CE sits under a different shared
  heading: actions that need a documented determination (40 CFR
  6.204(a)(1)), actions that do not (6.204(a)(2)), and adopted CEs.
- **Per-CE source links.** Each CE links to its own paragraph in the eCFR.
  The adopted CE links to its Federal Register notice.
- **Shared extraordinary circumstances.** 31 records use 11 IDs; ten of them
  apply to all three CEs.
- **Adoption across agencies.** The adopted CE (`fe88f274-…`) is DOE's B1.35,
  adopted in full. Its record gives the originating locator, notice date and
  link, authority citation, effective date and references.

## The download file

CE Explorer serves every CE it knows as `/data/exclusions.json`. It is a
consumer format, not an agency format. It differs from an agency catalog in these ways:

- **It merges every agency.** Each row has `agency_abbreviation`, because a
  CE is identified by agency and `source_exclusion_id` together.
- **`sources[]` records each input file:** `source_url`,
  `snapshot_sha256`, `fetched_at`, `authoritative`, `source_type`
  (`agency_hosted` or `legacy_seed`), and the agency's `catalog` and
  `published` blocks.
- **`classifications`** hold PIC's category and tags for each CE. For example,
  B5.15 is `Energy & Electric Power`. Agencies do not supply these.
- **`adoption_relationships[].resolved_source_exclusion_id`** is set by PIC
  when it finds the originating CE in the merged data. L14 resolves to the
  Coast Guard record `89bb7f2a-…`.
- **`generated_at` is fixed at the epoch** (1970-01-01), so a harvest that
  changes nothing produces an identical file. `fetched_at` is also the epoch
  for now.
- **CEs from agencies that have not published** come from the
  non-authoritative CEQ Baseline (2025) seed. When an agency publishes a
  complete catalog, all of its baseline records are replaced. On 2026-10-30
  the download held 2,130 CEs from 78 sources, and only DOE was authoritative.

## Loading into the database

With migrations 001 to 005 applied, load either catalog with:

```sql
select public.ce_load_catalog(pg_read_file('/path/to/doe/source.json')::jsonb);
```

Loaded into PostgreSQL 16, the row counts match the files: 4 DOE CEs with 17
conditions, 3 extraordinary circumstances and 2 adoptions, and 3 EPA CEs with
3 conditions, 31 extraordinary circumstances and 1 adoption.
