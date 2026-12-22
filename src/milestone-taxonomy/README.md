# Milestone taxonomy

Version 1.0.0, release candidate. For version 1.3 of the Environmental Review and Authorization Data Standards.

Milestones are **Tier 1 case events** (Entity 6: Case Events). This folder holds the standard list of milestone types that Tier 1 events use as their Event Type, and a crosswalk from the Federal Permitting Dashboard's milestone types.

The standard has no separate milestone entity. A milestone is a case event with `tier` 1. Lower tiers stay available for more detailed process events (tier 2) and tasks (tier 3), linked to their milestone through Parent Case Event ID.

| File | What it is |
|---|---|
| [`milestone-types.json`](milestone-types.json) | The milestone types: stable ID, name, category, definition, typical actor and, for some types, the values to use in Outcome |
| [`milestone-types.schema.json`](milestone-types.schema.json) | JSON Schema for `milestone-types.json` |
| [`permitting-dashboard-crosswalk.csv`](permitting-dashboard-crosswalk.csv) | Each Permitting Dashboard milestone type and the standard type it maps to |

## Why case events

Section 1121 of the BAAJA adds a new NEPA section 209. Section 209(b)(1)(B)(ii) names case events and milestones among the kinds of data CEQ's data standards must cover, and section 209 also requires a standard taxonomy for identifying and tracking data types, relationships and values. The standard's Project, Process and Case Event entities already carry this information. Defining milestones as Tier 1 case events, with a shared list of types, is intended to support that requirement without a new entity. It also matches the Permitting Dashboard's Project, Action and Milestone hierarchy:

| Permitting Dashboard | Data standard |
|---|---|
| Project | Project (Entity 1) |
| Action | Process (Entity 2) |
| Milestone | Case Event (Entity 6) with Tier 1 |

## Recording a milestone

| Case event field | For a milestone |
|---|---|
| Tier (`tier`) | `1` |
| Event Type (`type`) | A milestone type ID from `milestone-types.json`, such as `application_complete`, or an agency type (see below) |
| Event Name (`name`) | The agency's name for the milestone, such as "Initial PCN received". It can differ from the type's name |
| Status (`status`) | `planned`, `in progress`, `paused`, `completed`, `cancelled` or `not applicable` |
| Event Date (`datetime`) | The actual date once the milestone is completed. Until then, the current target date |
| Baseline Date (`baseline_date`) | The first target date set for the milestone. Do not change it when the schedule changes |
| Target Date (`target_date`) | The current target date. Update it when the schedule changes, and keep it after the milestone is completed |
| Outcome (`outcome`) | For types that list `outcome_values`, one of those values, such as `denied` for `authorization_decision`. Set it when the milestone is completed; `validate:data` checks it only on completed milestones |
| Related Process ID (`parent_process_id`) | The process the milestone belongs to |
| Public Access (`public_access`) | Set separately. Being a milestone does not make an event public, and a lower-tier event can be public |

### Planned, revised and completed

- **Planned.** Create the milestone with status `planned`, Baseline Date and Target Date set to the planned date, and Event Date set to the same date.
- **Revised.** When the schedule changes, update Target Date and Event Date. Leave Baseline Date alone. Record the reason in Description, or as a Tier 2 event under the milestone. A deadline extension is its own milestone (`deadline_extended`).
- **Completed.** Set status `completed` and Event Date to the actual date. Keep Target Date, so the actual date can be compared with both the baseline and the latest target.
- **Not needed.** Set status `not applicable` for a milestone that usually applies to the process but does not in this case, and `cancelled` for one that was planned and then dropped.

The sample data in [`src/json/all_entities.json`](../json/all_entities.json) shows each case.

### Supplemental reviews

A supplemental EA or EIS is its own process, with Parent Process ID set to the original process. It uses the same milestone types, such as `eis_noi_published` and `eis_draft_noa_published`. There are no separate supplemental types.

### Agency types

Where no standard type fits, an agency may use its own Event Type in the form `x-<agency>:<code>`, for example `x-usace:pcn_verification`. Use lowercase letters, digits and hyphens for the agency, and lowercase letters, digits and underscores for the code. These are still Tier 1 milestones. Agencies should ask for a standard type when several agencies need the same one, and should not add agency types for steps that are not significant milestones.

### Milestones and statutory deadlines

A milestone records that an event happened, or is planned, and when. Its type does not decide whether the event starts, extends or ends a deadline under NEPA or another statute; that depends on the statute, the agency's procedures and CEQ guidance. Record a deadline that applies to the process as its own milestone (`deadline_set`), with the deadline as Target Date and its source in Description, and an extension as `deadline_extended`.

### What belongs in Tier 1

Milestones are significant events that matter for interagency reporting, schedules and performance measures. A workflow step, review task or internal approval is not a milestone; record it at Tier 2 or 3 under the milestone it supports.

## Permitting Dashboard

[`permitting-dashboard-crosswalk.csv`](permitting-dashboard-crosswalk.csv) maps each milestone type in the [Permitting Dashboard Full Dataset](https://data.permits.performance.gov/Permitting-Project/Permitting-Dashboard-Full-Dataset/mcm3-xbid/about_data) (`milestone_type`) to a standard type. Equivalent milestones in different groups map to the same type: for example, the initial application milestones in the standard, bridge, Clean Water Act section 402, Army Corps, easement and lease groups all map to `application_received`. The Dashboard's optional milestones have no fixed type; map each by its description.

The crosswalk is this standard's mapping. It has not been confirmed by the Permitting Dashboard's owner, and some rows are a judgment about which type fits best, for example a Coast Guard letter of recommendation to FERC as `consultation_concluded`, or a draft FONSI as `ea_draft_issued`. The `notes` column explains those rows.

The Dashboard's milestone fields map to case event fields:

| Dashboard field | Case event field |
|---|---|
| Milestone ID (`milestone_id`) | An `identifiers` entry with the Dashboard's ID as `value`. The Dashboard has not published a `system` URI; until it does, use one agreed with the Dashboard's owner. `https://www.permits.performance.gov/milestone` is a placeholder, not a published URI |
| Milestone Type (`milestone_type`) | Event Type, through the crosswalk |
| Milestone Short Description (`action_milestone_name`) | Event Name |
| Milestone Group (`action_milestone_group`) | Not needed: the process type and the milestone type's category cover it |
| Milestone Status | Status, in lowercase (`Complete` becomes `completed`) |
| Milestone NA | Status `not applicable` |
| Milestone Baseline Completion Date | Baseline Date |
| Milestone Target Completion Date | Target Date, and Event Date until completed |
| Milestone Actual Completion Date | Event Date once completed |
| Action ID | Related Process ID, with the Dashboard's ID in the process's `identifiers` |
| Project ID | Related Project ID, with the Dashboard's ID in the project's `identifiers` |

## Versioning

The taxonomy has its own version, separate from the data standard, so types can be added without a new version of the standard.

- A type's ID never changes and is never reused.
- Adding a type, or deprecating one, is a minor version. A deprecated type stays in the file with `status: deprecated`, `deprecated_in` and, where there is one, `replaced_by`, so existing records stay valid.
- A definition can be clarified in a patch version, but its meaning cannot change. A new meaning needs a new type.

### Requests and approval

CEQ maintains the taxonomy as part of the standard. To ask for a new type, or a change to a definition, open an issue in [GSA-TTS/pic-standards](https://github.com/GSA-TTS/pic-standards/issues) with the proposed ID, name, definition and an example. CEQ reviews requests with the agencies that would use the type, and a type is added once CEQ approves it.

`npm run validate:data` checks that each Tier 1 event in the sample data uses a type from this list or an agency type, and a status from the list above.
