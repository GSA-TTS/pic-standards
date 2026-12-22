---
title: "Updating CE data files"
subtitle: "How to add and change categorical exclusions, adoptions, conditions, extraordinary circumstances and tags"
date: "December 2026 · Data standard 1.3 · CE file format 1.3"
---

# About this guide

Each agency's categorical exclusions (CEs) live in one **data file**, a JSON file
that follows the categorical exclusion data standard, part of version 1.3 of the
Environmental Review and Authorization Data Standards. The file's format version
(`schema_version`) is 1.3. Files in versions 1.0 to 1.2 are still accepted as they
are. CE Explorer reads agency files in this format. This guide explains how to change a file by hand:

- add, revise or retire a CE, including one with a statutory basis
- record a CE the agency adopted from another agency
- add or change conditions and extraordinary circumstances
- group CEs under the agency's own tags
- update the other fields: dates, titles, references and so on

These instructions are for recording a change **after** the agency has made it.
Establishing, revising, removing or adopting a CE, or changing its conditions or
extraordinary circumstances, follows the agency's NEPA procedures and applicable
CEQ guidance. Editing the data file doesn't take the place of that process: the file
records its result.

All examples use a made-up agency, `EXA`. The IDs are made up but in the same form as
real ones: a CE's ID is a UUID (universally unique identifier: a random
36-character value that no other CE will have) such as
`6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42`, and condition, extraordinary circumstance
and heading IDs are short labels such as `condition-exa-trail-width`.

The format is published as the categorical exclusion data standard in the
[GSA-TTS/pic-standards](https://github.com/GSA-TTS/pic-standards) repository on
GitHub. Its files are in the folder
[`src/data-standards-annex/ce-schema/`](https://github.com/GSA-TTS/pic-standards/tree/main/src/data-standards-annex/ce-schema)
(from the repository's main page, open `src`, then `data-standards-annex`, then
`ce-schema`):

| File | What it is |
|---|---|
| `categorical-exclusions.schema.json` | The schema: the exact rules a data file must follow |
| `nepa_ce_catalog_standard.md` | The full standard, field by field |
| `example-data/categorical-exclusions.json` | A complete made-up file that uses every part of the standard except tags |
| `example-data/categorical-exclusions-tagged.json` | A short made-up file with tags |
| `worked-implementations/` | Short excerpts of real agency files |

The check described in [Check your work](#check-your-work) is
`scripts/check-ce-file.js` in the same repository.

This guide covers the everyday changes. When you need more detail, the standard
document is the reference.

# Before you start

## Know which file to edit

Edit the agency's **master copy** of its data file: the JSON file the agency
publishes at the address registered with CE Explorer. CE Explorer reads the
published file, so a change only counts once it's in that file. For how CE
Explorer collects it, and what your web team must allow, see the
[CE file hosting guide](ce-file-hosting-guide.md).

- **Don't edit other copies,** such as one downloaded from CE Explorer. They're
  overwritten the next time CE Explorer reads the agency's file.
- **If the file is produced by a tool or script,** change what the tool reads and
  produce the file again. Otherwise your edits are lost the next time it runs.

## What you need

- A text editor that understands JSON. It shows mistakes like a missing comma as you
  type. VS Code works well. If you can't install software, its web version at
  [vscode.dev](https://vscode.dev) opens files on your computer in the browser
  without uploading them.
- A copy of the file to work on. Keep the original until your change passes the check.
- The check, in [Check your work](#check-your-work).

# How the file is organized

The file has four lists of CE information, under `categorical_exclusions`, plus a
list of adopted CEs. Each list is a property of the file whose value is an array of
entries. Every entry that belongs to a CE carries that CE's `source_exclusion_id`.
That ID is what links the entries together.

```text
categorical_exclusions
  core_exclusions                         one entry per CE: its ID, citation and text
  exclusion_details                       at most one entry per CE: titles, headings, link
  exclusion_conditions                    zero or more entries per CE
  exclusion_extraordinary_circumstances   zero or more entries per CE
adopted_categorical_exclusions            one entry per adopted CE
tags                                      optional: the agency's own tags
```

A trimmed-down file looks like this:

```json
{
  "schema_version": "1.3",
  "agency": {
    "abbreviation": "EXA",
    "name": "Example Agency",
    "legal_reference": {
      "citation": "Example Agency NEPA Procedures",
      "url": "https://www.example.gov/nepa"
    }
  },
  "published": {
    "version": "2026-11",
    "last_updated": "2026-11-01",
    "current_as_of": "2026-11-16"
  },
  "catalog": {
    "scope": "agency",
    "is_complete_catalog": true
  },
  "categorical_exclusions": {
    "core_exclusions": [],
    "exclusion_details": [],
    "exclusion_conditions": [],
    "exclusion_extraordinary_circumstances": []
  },
  "adopted_categorical_exclusions": []
}
```

All four properties under `categorical_exclusions` must be present, even when
empty (`[]`). A file in version 1.1 or later must also have the `catalog` block (see
[Agency and catalog](#agency-and-catalog)).

# Rules that always apply

1. **Never change an existing CE's `source_exclusion_id`.** The ID is how CE Explorer
   knows a CE is the same CE across updates. Even if the citation or text changes,
   the ID stays.
2. **Never make up an official ID.** CEQ issues official CE IDs. A new CE that has no
   official ID yet gets a new random ID marked `provisional` (see
   [Adding a CE](#adding-a-ce)).
3. **Every entry must point to a CE that exists.** If a condition, detail, extraordinary
   circumstance or adoption entry uses an ID that isn't in `core_exclusions`, the file
   fails.
4. **Don't use the agency's citation as an ID.** Citations change when an agency renumbers.
5. **Use these formats:**
   - dates are `YYYY-MM-DD`, such as `2026-11-16`
   - links start with `https://`
   - the agency abbreviation is uppercase, such as `EXA` or `DOI-BLM`
6. **Keep the JSON valid.** Text goes in double quotes, items in a list are separated
   by commas, and there's no comma after the last item.

# Adding, revising or retiring categorical exclusions

## Adding a CE

A new CE needs one entry in `core_exclusions`. It should also get one entry in
`exclusion_details`, and, if they apply, condition and extraordinary circumstance
entries.

**Step 1. Make a new ID.** Run one of these commands and copy the result:

- **Mac:** open Terminal (in Applications › Utilities) and run
  `uuidgen | tr A-Z a-z`
- **Windows:** open PowerShell from the Start menu and run
  `[guid]::NewGuid().ToString()`
- **Linux:** in a terminal, run `cat /proc/sys/kernel/random/uuid`

Each run prints a new ID such as `6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42`. Use lowercase
letters, as these commands do.

**Step 2. Add the core entry** to `core_exclusions`:

```json
{
  "source_exclusion_id": "6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42",
  "citation": "EXA Procedures, Appendix A, A5",
  "ce_core": "Routine maintenance of existing trails, including clearing brush and repairing tread.",
  "adopted": false,
  "status": "active",
  "identity": { "status": "provisional" },
  "references": [
    {
      "citation": "EXA NEPA Procedures (2026)",
      "url": "https://www.example.gov/nepa",
      "locator": "Appendix A, A5",
      "source_kind": "implementing_procedures",
      "role": "basis"
    }
  ]
}
```

| Field | What to put in it |
|---|---|
| `source_exclusion_id` | The new ID from step 1. Required. |
| `citation` | How the agency cites the CE. Required. |
| `ce_core` | The CE's text, exactly as the agency publishes it. Required. Use `\n` for a line break between list items. |
| `adopted` | `false` for the agency's own CE. See [Adopted CEs](#adopted-ces). |
| `status` | `active`, or `deprecated` for a retired CE. |
| `identity.status` | `provisional` for a new CE with no CEQ-issued ID. |
| `references` | Where the CE comes from. See [References](#references). |

**Step 3. Add the detail entry** to `exclusion_details`. It controls how the CE is
titled and grouped on the site:

```json
{
  "source_exclusion_id": "6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42",
  "display_title": "A5 Trail maintenance",
  "section_header": "Recreation",
  "section_header_id": "header-exa-recreation",
  "source_url": "https://www.example.gov/nepa#a5"
}
```

| Field | What to put in it |
|---|---|
| `source_exclusion_id` | The CE's ID, the same as its core entry. Required. |
| `display_title` | A short title for this one CE, as it appears on the site. |
| `section_header` | The heading of the section of the agency's procedures that the CE sits in. |
| `section_header_id` | A short ID for that heading, in lowercase with hyphens. |
| `source_url` | A link to the CE's text in the agency's procedures. Starts with `https://`. |
| `intro_text` | Any text the agency prints just before the CE or its group, such as "Established by statute". |
| `header` | Older files only. New entries use `display_title` and `section_header` instead. |

Only `source_exclusion_id` is required. A CE can have **at most one** detail entry.
CEs that share a `section_header` are grouped together. Use the same
`section_header` and `section_header_id` for all of them.

**Step 4.** Add any conditions and extraordinary circumstances. See
[Conditions](#conditions) and
[Extraordinary circumstances](#extraordinary-circumstances).

## Adding a CE with a statutory basis

Some CEs come from a statute rather than from the agency's own procedures, for
example a statute that says certain actions "shall be categorically excluded." The file
records what the agency's own sources say about where a CE comes from; it doesn't
decide that question.

When the agency's sources identify a statute as a CE's basis, add the CE the same way as
any other, with one difference: its `references` should include a reference to the
statute with `"source_kind": "statute"` and `"role": "basis"`. That reference is how CE
Explorer and other tools know the agency reports a statutory basis. List the agency's
regulation or handbook that repeats the CE as a separate reference with
`"role": "related"`. This example is made up:

```json
{
  "source_exclusion_id": "9b7e5d1c-2f4a-4c8e-b6d3-7a1e0f9c5b28",
  "citation": "99 U.S.C. 1234(b)",
  "ce_core": "Construction of a boat ramp or fishing pier of not more than 0.5 acre at an existing developed recreation site.",
  "adopted": false,
  "status": "active",
  "identity": { "status": "provisional" },
  "references": [
    {
      "citation": "Example Public Lands Act of 2024, § 12(b)",
      "locator": "99 U.S.C. 1234(b)",
      "url": "https://example.gov/statutes/example-public-lands-act#sec-12",
      "source_kind": "statute",
      "role": "basis"
    },
    {
      "citation": "EXA NEPA Procedures (2026)",
      "locator": "Appendix A, A9",
      "source_kind": "implementing_procedures",
      "role": "related"
    }
  ]
}
```

- Use `statute` as the basis only when the agency's sources say the statute itself
  provides the CE. A CE the agency created under its own authority uses
  `implementing_procedures` or `regulation` as its basis, even if the agency's
  procedures mention a statute.
- If a statute **directed** the agency to create the CE and the agency's procedures
  created it, the basis is the procedures. Add the statute as a `related` reference.
- Put the reference on the CE's own entry in `core_exclusions`. References on its
  detail, conditions or extraordinary circumstances don't count.
- If the agency **adopted** the CE from another agency, record it as an adopted CE
  instead (see [Adopted CEs](#adopted-ces)) and don't add a `statute` basis reference.
- You can also say so to readers, for example with a section heading such as
  "Established by statute". Tools don't rely on these, so the `statute` reference is
  still needed.

The check can't tell whether a statute is a CE's basis, so it won't warn you if the
`statute` reference is missing.

## Revising a CE's text or citation

Edit `ce_core` or `citation` in place. **Keep the same `source_exclusion_id`.**

Before:

```json
"ce_core": "Routine maintenance of existing trails."
```

After:

```json
"ce_core": "Routine maintenance of existing trails, including clearing brush and repairing tread."
```

Then update `published.last_updated` (see [Dates](#dates-and-versions)).

### Struck-through words

Some agencies print CEs with words struck through, for example where an amendment
removed them. The file keeps those words in `ce_core` and marks them in a
`ce_core_annotations` list. Each mark gives the position of the struck words:
`start` is the number of characters before them, counting from 0, and `end` is
`start` plus the length of the struck words. `text` repeats the words exactly.

```json
"ce_core": "Repair of existing trails and roads, including clearing brush.",
"ce_core_annotations": [
  { "type": "deletion", "start": 26, "end": 35, "text": "and roads" }
]
```

Here "Repair of existing trails " is 26 characters, so "and roads" (9 characters)
runs from 26 to 35.

If you edit text **before** or **inside** marked words, the positions no longer
match and the check fails with
`deletion marks must be ordered, nonoverlapping, in bounds and match the text`. For
example, changing "Repair" to "Repairs" adds a character before the mark, so it
must become `"start": 27, "end": 36`. Edits **after** the last mark are safe.

## Retiring a CE

When an agency removes a CE from its NEPA procedures, retire it in the file. Don't
delete a CE that has previously been published. Mark it retired (`deprecated`) so the
history is kept and the site hides it:

```json
{
  "source_exclusion_id": "0c9e4a71-6d2b-4b3f-a8e5-19f6d7c2e3a0",
  "citation": "EXA Procedures, Appendix A, A2",
  "ce_core": "Issuance of annual fishing permits.",
  "status": "deprecated",
  "status_note": "Removed in the 2026 revision of the EXA procedures.",
  "effective_to": "2026-10-01"
}
```

Leave its detail, condition and extraordinary circumstance entries as they are.

Delete a CE outright only if it was never published, for example a mistake in a
draft. When you do, also delete **every** entry that uses its ID: the detail entry,
conditions, extraordinary circumstances and any adoption entry.

## Revising a CE or replacing it

What matters in the file is whether the CE keeps its ID. Follow how the agency's
procedures describe the change:

- **The agency revised the CE.** Its procedures amend the existing CE, usually
  keeping its number. Edit it in place and keep the ID, as in
  [Revising a CE's text or citation](#revising-a-ces-text-or-citation).
- **The agency removed the CE and established a different one.** Retire the old CE
  (see [Retiring a CE](#retiring-a-ce)) and add the new one with a new ID (see
  [Adding a CE](#adding-a-ce)).

Keeping the ID lets anyone who refers to the CE, such as an adopting agency or a
past decision, follow it through the revision. If it isn't clear which applies, ask
the agency's NEPA staff how the procedures treat the change.

# Adopted CEs

An agency can adopt another agency's CE under NEPA section 109. An adopted CE needs
**two** things, and the file fails if either is missing:

1. A core entry with `"adopted": true`.
2. An entry in `adopted_categorical_exclusions` with the same `source_exclusion_id`.

## Adding an adopted CE

**Step 1. Find the original CE's ID.** Open the other agency's data file in CE
Explorer and find the CE you're adopting. Copy its `source_exclusion_id`. This is how
CE Explorer links the adoption to the original. Don't use the citation for this.

**Step 2. Add the core entry** with a new ID of its own:

```json
{
  "source_exclusion_id": "d84f3b2e-1a7c-4c6d-b9e0-2e5f8a1d7c64",
  "citation": "EXA adoption of DOE CE B1.3",
  "ce_core": "Routine maintenance activities and custodial services for buildings, structures, rights-of-way, infrastructures, and equipment.",
  "adopted": true,
  "status": "active",
  "identity": { "status": "provisional" }
}
```

**Step 3. Add the adoption entry** to `adopted_categorical_exclusions`:

```json
{
  "source_exclusion_id": "d84f3b2e-1a7c-4c6d-b9e0-2e5f8a1d7c64",
  "adopted_from_agency_abbreviation": "DOE",
  "adopted_from_agency": "U.S. Department of Energy",
  "adopted_from_source_exclusion_id": "9b2c7e1a-4f3d-5a8b-b6c2-e1d0f4a7c385",
  "adopted_from_citation": "10 CFR 1021, Appendix B, B1.3",
  "adopted_text": "Routine maintenance activities and custodial services for buildings, structures, rights-of-way, infrastructures, and equipment.",
  "adoption_scope": "full",
  "adoption_date": "2026-06-12",
  "adoption_notice_url": "https://www.example.gov/nepa/adoption-notice-2026-06.pdf",
  "adoption_authority_citation": "NEPA section 109, 42 U.S.C. 4336c",
  "notes": "Adopted by the EXA Lands Office effective 2026-06-12."
}
```

| Field | What to put in it |
|---|---|
| `source_exclusion_id` | The adopting agency's ID for this CE, the same as the core entry. Required. |
| `adopted_from_agency_abbreviation` | The original agency, in uppercase. Required. |
| `adopted_from_agency` | The original agency's full name. |
| `adopted_from_source_exclusion_id` | The original CE's ID from step 1. Required. |
| `adopted_from_citation` | The original agency's citation for the CE. |
| `adopted_text` | The CE text as the **adopting** agency states it. Required. Copy it even if it's identical to the original, because the original may change later. |
| `adoption_scope` | `full`; `partial` if only part was adopted; `modified` if the wording was changed. Explain partial or modified adoptions in `notes`. A `partial` adoption **must** also have `adopted_from_locator`, saying which part was adopted, such as `"(a)(1)-(3)"`. |
| `adopted_from_locator` | Where the adopted CE sits in the original agency's procedures. Required when the scope is `partial`. |
| `adoption_date` | When the adoption took effect. |
| `adoption_notice_date`, `adoption_notice_url` | The date and link for the public notice of adoption. |
| `adoption_authority_citation` | The legal authority for the adoption, such as NEPA section 109. |
| `notes` | Anything a reader needs to know, such as which office adopted the CE or why an adoption is partial or modified. |
| `effective_from`, `effective_to` | Optional. Use them when the adoption starts or stops on a known date; set `effective_to` when an adoption ends (see below). If both are given, the start can't be after the end. |

Each adopted CE has **exactly one** adoption entry. If two offices adopted the same CE,
use one entry: put the earliest date in `adoption_date` and describe both in `notes`.

## Changing or ending an adoption

As with the agency's own CEs, record a change here only after the agency has
completed the process its NEPA procedures and CEQ guidance require. Changing the
wording of an adopted CE, or adopting the originating agency's revised version of
it, goes through the adopting agency's own process. It isn't just a data update.

- **The original agency changed its text, but the adopting agency didn't adopt the
  revised CE.** Leave `adopted_text` alone. It records what was adopted.
- **The adopting agency changed its wording, through the required process.** Update
  both `ce_core` and `adopted_text`, set `adoption_scope` to `modified`, and record
  the new notice in `adoption_notice_date` and `adoption_notice_url`. Explain the
  change in `notes`.
- **The adoption ended.** Retire the core entry (`"status": "deprecated"`, plus a
  `status_note`) and add `effective_to` to the adoption entry. Keep both entries.

# Conditions

Conditions are the requirements and limits that may be incorporated into a CE or
into an agency's process for applying a CE. Examples of conditions include
documentation requirements, acreage caps, and steps to follow before using the CE.
A CE can have any number of conditions, each its own entry in `exclusion_conditions`.

## Adding a condition to one CE

```json
{
  "source_exclusion_id": "6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42",
  "condition_id": "condition-exa-trail-width",
  "condition_text": "Trail work may not widen the existing tread by more than 2 feet.",
  "requirement_type": "application_condition",
  "references": [
    {
      "citation": "EXA NEPA Procedures (2026)",
      "url": "https://www.example.gov/nepa",
      "locator": "Appendix A, A5(b)",
      "source_kind": "implementing_procedures",
      "role": "condition"
    }
  ]
}
```

| Field | What to put in it |
|---|---|
| `source_exclusion_id` | The ID of the CE the condition applies to. Required. |
| `condition_id` | A short label for the condition, such as `condition-exa-trail-width`. Optional, but needed when the same condition applies to several CEs (see below). |
| `condition_text` | The condition's text, exactly as the agency publishes it. Required. |
| `requirement_type` | The kind of condition, from the list below. |
| `references` | Where the condition is stated. Give each reference `"role": "condition"`, which marks it as the source of the condition (see [References](#references)). |

Choose `requirement_type` from this list:

| Value | Use it for |
|---|---|
| `application_condition` | A limit on when the CE can be used, such as "under 5 acres" |
| `application_procedure` | A step to follow when using it, such as "consult the state historic preservation office" |
| `documentation_requirement` | What must be written down, such as "document in a decision memo" |
| `interpretive_guidance` | Agency guidance on how to read or apply the CE |

## Using the same condition for many CEs

When the same condition applies to several CEs, add **one entry per CE**, each with
the CE's own `source_exclusion_id` and the **same** `condition_id`:

```json
{ "source_exclusion_id": "6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42", "condition_id": "condition-exa-documentation",
  "condition_text": "Document the use of this CE in the project file.",
  "requirement_type": "documentation_requirement" },
{ "source_exclusion_id": "a2b7e9d4-3c1f-4e8b-8d56-7f0a2c9e4b13", "condition_id": "condition-exa-documentation",
  "condition_text": "Document the use of this CE in the project file.",
  "requirement_type": "documentation_requirement" }
```

> **Shared entries must match exactly.** Entries that share a `condition_id` are treated as
> one condition. Everything except `source_exclusion_id` must be identical: the text,
> the type and the references. If you change the wording of a shared condition, change
> it in **every** entry with that `condition_id`. Otherwise the check fails with
> `condition_id "…" has a different definition elsewhere`. If the wording should differ for one CE, give that entry
> its own `condition_id`.

A CE can't list the same `condition_id` twice. That fails with
`"…" lists condition_id "…" twice`.

## Changing or removing a condition

- **To change the text,** edit `condition_text` in every entry with that `condition_id`.
- **To remove a condition from one CE,** delete that CE's entry. The other CEs keep
  theirs.
- **To remove it everywhere,** delete every entry with that `condition_id`.

# Extraordinary circumstances

When determining whether it is appropriate to apply a CE to a proposed action,
agencies evaluate the action for extraordinary circumstances. An agency's NEPA
procedures identify applicable extraordinary circumstances and the process the agency
will follow if extraordinary circumstances are present.

In the file, extraordinary circumstances work the same way as conditions, in the
list `exclusion_extraordinary_circumstances`.

## Adding extraordinary circumstances

Most agencies have one list of extraordinary circumstances that applies to every CE.
Add one entry per extraordinary circumstance **for each CE**, reusing the same
`extraordinary_circumstance_id` across CEs:

```json
{
  "source_exclusion_id": "6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42",
  "extraordinary_circumstance_id": "ec-exa-species",
  "circumstance_text": "Adverse effects on species listed, or proposed to be listed, as threatened or endangered.",
  "references": [
    {
      "citation": "EXA NEPA Procedures (2026)",
      "url": "https://www.example.gov/nepa",
      "locator": "Section 4(c)(1)",
      "source_kind": "implementing_procedures",
      "role": "extraordinary_circumstance"
    }
  ]
}
```

With 8 extraordinary circumstances and 100 CEs, that's 800 entries. That's normal.
This kind of change is usually made with a short script rather than by hand.

Entries appear on the site in the order they're listed in the file. To put an
introduction above the list, for example the paragraph that says how extraordinary
circumstances are to be considered, make it the **first** entry for each CE and give
it its own ID:

```json
{
  "source_exclusion_id": "6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42",
  "extraordinary_circumstance_id": "ec-exa-intro",
  "circumstance_text": "Before using a CE, the responsible official considers whether any of the following extraordinary circumstances are present.",
  "references": [
    {
      "citation": "EXA NEPA Procedures (2026)",
      "locator": "Section 4(c)",
      "source_kind": "implementing_procedures",
      "role": "extraordinary_circumstance"
    }
  ]
}
```

Some agencies don't list extraordinary circumstances, and only have a paragraph
saying how they are considered. Record that paragraph as the CE's only entry, in the
same way, with an ID such as `ec-exa-consideration`.

## Changing or removing extraordinary circumstances

The rules are the same as for conditions:

- Entries that share an `extraordinary_circumstance_id` must be identical apart from
  `source_exclusion_id`.
- To change the wording, change it in every entry with that ID.
- To stop an extraordinary circumstance applying to one CE, delete that CE's entry.
- A CE for which the agency's procedures list no extraordinary circumstances simply has
  no entries. We recommend explaining why in its detail entry's `intro_text`. This is
  optional: the check doesn't require it.

# Tags

Tags let the agency group its CEs under its own categories, such as the resource
area or the kind of activity a CE covers. Tags are optional. A file with tags needs
`"schema_version": "1.3"`.

Tags aren't the same as section headings. A CE's `section_header`, in its detail
entry, says where the CE sits in the agency's document, and a CE has only one.
Tags say what the CE is about, and a CE can have several.

There are two kinds of tag:

- A **defined tag** is listed once, in the `tags` list at the top level of the file,
  with an ID, a name and, if you like, a category and a description. CEs refer to it
  by its ID. Use defined tags for the agency's established categories.
- A **free-text tag** is just a name, written on the CE. Use it for a label that
  doesn't need a description.

## Adding a defined tag

**Step 1. Define the tag** in the top-level `tags` list. If the file has no `tags`
list yet, add one after the `catalog` block:

```json
"tags": [
  {
    "tag_id": "tag-exa-recreation",
    "name": "Recreation",
    "category": "Resource area",
    "description": "Actions on trails, campgrounds, boat ramps and other recreation sites."
  }
]
```

| Field | What to put in it |
|---|---|
| `tag_id` | A short label for the tag, used only in this file. Required, and different from every other tag's ID. |
| `name` | The tag as readers should see it. Required. At most 120 characters. |
| `category` | The agency's name for the group the tag belongs to. Optional. Use the same wording on every tag in the group. |
| `description` | What the tag covers. Optional. At most 1,000 characters. |

**Step 2. Tag the CEs.** In each CE's entry in `core_exclusions`, add a `tags` list
with the tag's ID:

```json
{
  "source_exclusion_id": "6f1d2c3a-8b4e-4f7a-9c21-5d3e8a7b1c42",
  "citation": "EXA Procedures, Appendix A, A5",
  "ce_core": "Routine maintenance of existing trails, including clearing brush and repairing tread.",
  "tags": [
    { "tag_id": "tag-exa-recreation" }
  ]
}
```

## Adding a free-text tag

Add an entry with just a `name` to the CE's `tags` list. Here the trail CE gets the
free-text tag "Trail work" as well as the defined tag:

```json
"tags": [
  { "tag_id": "tag-exa-recreation" },
  { "name": "Trail work" }
]
```

Each entry has either `tag_id` or `name`, never both, and is always written in
braces: `{ "name": "Trail work" }`, not `"Trail work"`.

## Changing or removing tags

- **To rename a defined tag,** or change its category or description, edit its entry
  in the top-level `tags` list. Every CE that uses it picks up the change. Don't
  change its `tag_id`.
- **To take a tag off one CE,** delete that entry from the CE's `tags` list.
- **To stop using a defined tag,** take it off every CE first, then delete its
  definition. A CE that still uses a deleted tag fails the check.
- **To turn a free-text tag into a defined tag,** define it, then replace
  `{ "name": "…" }` with `{ "tag_id": "…" }` on each CE that has it.

A few more rules:

- A CE lists each tag once, and has at most 50 tags. A file defines at most 500.
- An adopted CE doesn't get the tags the originating agency gave it. Tag it here
  like any other CE.
- Tags belong to the agency's own file. Another agency's tag with the same ID or
  name isn't connected to yours.

# Other fields

## Dates and versions

The `published` block says how fresh the file is:

| Field | Meaning | When to change it |
|---|---|---|
| `last_updated` | When the CE content last changed | When you change CE text, conditions, extraordinary circumstances or adopted CEs |
| `current_as_of` | The date through which the agency says the file is complete and correct | Each time someone confirms the file is up to date, even with no changes |
| `version` | The agency's own label, such as `2026-11` or `2026-02, as amended` | When the agency issues a new version of its procedures |

`effective_from` and `effective_to` on a CE or an adoption are optional. Use them
when a CE starts or stops on a known date. If both are given, the start can't be
after the end.

## References

References say where something comes from. They can go on the whole file, a CE, a
condition, an extraordinary circumstance or an adoption. Only `citation` is required:

```json
{
  "citation": "EXA NEPA Procedures (2026)",
  "url": "https://www.example.gov/nepa",
  "locator": "Appendix A, A5",
  "document_version": "2026-02",
  "document_date": "2026-02-23",
  "source_kind": "implementing_procedures",
  "role": "basis"
}
```

- **`source_kind`** is one of `implementing_procedures`, `regulation`, `statute`,
  `adoption_notice`, `guidance` or `other`.
- **`role`** is one of the following:
  - `basis`: where the CE itself comes from. For a CE whose basis is a statute, use
    `source_kind` `statute`; see
    [Adding a CE with a statutory basis](#adding-a-ce-with-a-statutory-basis).
  - `condition`: the source of a condition
  - `extraordinary_circumstance`: the source of an extraordinary circumstance
  - `adoption`: a CE adoption notice
  - `related`: other background

## Agency and catalog

- **`agency.abbreviation`** must match the abbreviation CE Explorer has registered for
  the agency. Don't change it. The check script can't verify this; CE Explorer
  rejects the file if it doesn't match.
- **`agency.name`** is the full name.
- **`agency.legal_reference`** is the agency's NEPA procedures, with both `citation`
  and `url`.
- **`catalog.scope`** is `agency`, `bureau` or `program`.
- **`catalog.is_complete_catalog`** is `true` only if the file lists every CE in that
  scope.

## Identity

`identity.status` records where a CE's ID came from:

| Value | Meaning |
|---|---|
| `ceq_issued` | CEQ issued the ID |
| `bootstrap` | The ID came from CE Explorer's original baseline data |
| `provisional` | A temporary ID for a CE that doesn't have an issued one yet |

When a CE moves from one status to another, `legacy_ids` keeps its earlier IDs. Never
remove entries from `legacy_ids`.

## Review

A CE can carry a `review` block recording whether it has been checked:

```json
"review": {
  "status": "reviewed",
  "reviewed_at": "2026-11-16T15:00:00Z",
  "reviewing_organization": "EXA NEPA Office"
}
```

When `status` is `reviewed`, `reviewed_at` and `reviewing_organization` are required.
For a CE that hasn't been checked yet, use `{ "status": "unreviewed" }`.

## Schema version

New files use `"1.3"`. A file in version 1.2 doesn't need to change unless you add
tags, which need `"1.3"`. Struck-through word marks (`*_annotations`) work in version
1.2 or later.

# Check your work

Check the file after every change. The check uses the schema and the cross-record
rules of the CE data standard in pic-standards. CE Explorer applies the same rules when
it reads an agency's file.

## One-time setup

You need [Node.js](https://nodejs.org/) 22 or later and Git. Get pic-standards and
install its tools:

```bash
git clone https://github.com/GSA-TTS/pic-standards.git
cd pic-standards
npm ci
```

## Running the check

From the `pic-standards` folder, run this with the path to your file:

```bash
npm run check:ce -- path/to/source.json
```

You can list several files; each gets its own result.

`OK` means the file passes. Otherwise each problem prints on its own `ERROR` line,
followed by `FAILED`.

The check runs in two passes. First it checks each field: names, types, dates, links
and allowed values. Only when those pass does it check how the entries fit together. So
after fixing one batch of errors, run it again: a second batch may appear.

When pic-standards is updated, run `git pull` and `npm ci` in its folder to get the
latest rules.

## Common errors

Field errors start with the location of the problem, such as
`/adopted_categorical_exclusions/0` (the first adoption entry; counting starts at 0).
Errors about how entries fit together name the list and the entry, such as
`exclusion_conditions[2]` (the third condition).

| The message says… | What it means | How to fix it |
|---|---|---|
| `the file is not valid JSON` | The file can't be read as JSON | Look for a missing or extra comma, or a missing quote or bracket, near the position given |
| `must have required property '…'` | A required field is missing | Add it. Check the spelling of the field name too. |
| `must NOT have additional properties` | A field name isn't in the standard, usually a typo | Fix the name, or remove the field |
| `must match format "date"` | A date isn't written `YYYY-MM-DD` | Rewrite it, for example `2026-11-16` |
| `must match pattern "^https://"` | A link doesn't start with `https://` | Use the `https://` address |
| `must be equal to one of the allowed values` | A value isn't in the allowed list | Use one of the values listed in this guide |
| `must match "then" schema` | Always comes with another message about a conditional rule: a 1.2 file without `catalog`, a `partial` adoption without `adopted_from_locator`, or a `reviewed` CE without its date and organization | Fix the error it accompanies |
| `duplicate source_exclusion_id` | Two CEs have the same ID | Give the newer CE a new ID |
| `no core exclusion "…"` | An entry points to a CE ID that doesn't exist | Fix the ID, or add the missing CE |
| `more than one detail for "…"` | A CE has two detail entries | Merge them into one |
| `is adopted but has no adoption record` or `is not marked adopted` | A CE is marked `adopted: true` with no adoption entry, or the reverse | Add the missing adoption entry, or fix the `adopted` flag |
| `more than one adoption record` | A CE has two adoption entries | Merge them into one |
| `has a different definition elsewhere` | Entries sharing a condition or extraordinary circumstance ID don't match | Make them identical, or give the different one its own ID |
| `lists condition_id "…" twice` (or `extraordinary_circumstance_id`) | A CE lists the same condition or extraordinary circumstance twice | Delete one of the two entries |
| `deletion marks must be ordered, nonoverlapping, in bounds and match the text` | A struck-through word mark no longer matches the text | See [Struck-through words](#struck-through-words) |
| `effective_from is after effective_to` | The dates are the wrong way round | Fix the dates |
| `tags need schema_version "1.3"` | The file has tags but declares an earlier version | Set `schema_version` to `"1.3"` |
| `duplicate tag_id "…"` | Two defined tags have the same ID | Give one of them a new ID, or merge them |
| `is not defined in tags` | A CE uses a `tag_id` that isn't in the top-level `tags` list | Fix the ID, or define the tag |
| `lists tag_id "…" twice` or `lists tag "…" twice` | A CE has the same tag twice | Delete one of the two entries |
| `must NOT have more than 1 properties` | A tag on a CE has both `tag_id` and `name` | Keep one: `tag_id` for a defined tag, `name` for a free-text tag |
| `must be object` | A tag on a CE is written as plain text, such as `"Trail work"` | Write it as `{ "name": "Trail work" }` |

## Before you hand off a file

- [ ] The check prints `OK`.
- [ ] No existing `source_exclusion_id` changed.
- [ ] Every new CE has a detail entry, and has `"identity": { "status": "provisional" }`
      unless CEQ issued its ID.
- [ ] Every CE whose basis, in the agency's sources, is a statute has a reference with
      `"source_kind": "statute"` and `"role": "basis"`.
- [ ] Every adopted CE has `"adopted": true` **and** an adoption entry with the original
      CE's ID.
- [ ] Shared conditions and extraordinary circumstances were changed in every entry.
- [ ] `published.last_updated` and `current_as_of` are up to date.
- [ ] Retired CEs are marked `deprecated` with a `status_note`, not deleted.
