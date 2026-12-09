-- Load the example catalog (example-data/categorical-exclusions.json).
-- Requires 001 to 005. Rerunnable: loading the same release replaces its rows.
--
-- The JSON is embedded so this file runs from any SQL client or migration
-- tool: plain SQL can't read a file from the client's disk. The JSON between
-- the $catalog$ markers must match the example file; npm run validate:annex
-- checks this. To load the file itself instead, from this folder with psql:
--
--   echo "select public.ce_load_catalog(:'catalog'::jsonb);" |
--     psql -v catalog="$(cat categorical-exclusions.json)"
--
-- ce_load_catalog loads any catalog file the same way.

begin;

select public.ce_load_catalog($catalog$
{
  "schema_version": "1.2",
  "agency": {
    "abbreviation": "EDNR",
    "name": "Example Department of Natural Resources",
    "legal_reference": {
      "citation": "EDNR NEPA Implementing Procedures",
      "url": "https://example.gov/ednr/nepa-procedures"
    }
  },
  "published": {
    "version": "2026-02",
    "last_updated": "2026-02-12",
    "current_as_of": "2026-02-12"
  },
  "catalog": {
    "scope": "agency",
    "is_complete_catalog": true,
    "name": "EDNR NEPA Implementing Procedures"
  },
  "references": [
    {
      "citation": "EDNR NEPA Implementing Procedures",
      "url": "https://example.gov/ednr/nepa-procedures",
      "source_kind": "implementing_procedures",
      "role": "basis"
    }
  ],
  "categorical_exclusions": {
    "core_exclusions": [
      {
        "source_exclusion_id": "EDNR-0001",
        "citation": "EDNR Procedures, App. B, B1.1",
        "ce_core": "Routine facility maintenance with no expansion of operational footprint.",
        "adopted": false,
        "status": "active",
        "identity": {
          "status": "ceq_issued",
          "issuer": "Council on Environmental Quality"
        },
        "references": [
          {
            "citation": "EDNR NEPA Implementing Procedures",
            "locator": "App. B, B1.1",
            "url": "https://example.gov/ednr/nepa-procedures",
            "source_kind": "implementing_procedures",
            "role": "basis"
          }
        ]
      },
      {
        "source_exclusion_id": "EDNR-0002",
        "citation": "EDNR Procedures, App. B, B1.2",
        "ce_core": "Repair of existing trails within their established alignment.",
        "adopted": false,
        "status": "active",
        "identity": {
          "status": "provisional"
        }
      },
      {
        "source_exclusion_id": "EDNR-0003",
        "citation": "EDNR Procedures, App. A, A1",
        "ce_core": "Personnel, budget and other administrative actions.",
        "adopted": false,
        "status": "deprecated",
        "status_note": "No longer a categorical exclusion: administrative actions are not major Federal actions. Retained for reference.",
        "identity": {
          "status": "provisional"
        }
      },
      {
        "source_exclusion_id": "EDNR-0004",
        "citation": "EDNR Procedures, App. C, EDOT-44",
        "ce_core": "Example Department of Transportation Installation of signs, fencing and pavement markings within an existing right-of-way.",
        "adopted": true,
        "status": "active",
        "identity": {
          "status": "provisional"
        },
        "ce_core_annotations": [
          {
            "type": "deletion",
            "start": 0,
            "end": 36,
            "text": "Example Department of Transportation"
          }
        ]
      },
      {
        "source_exclusion_id": "EDNR-0005",
        "citation": "Example Public Lands Act § 12(b)",
        "ce_core": "Construction of a boat ramp or fishing pier of not more than 0.5 acre at an existing developed recreation site.",
        "adopted": false,
        "status": "active",
        "identity": {
          "status": "provisional"
        },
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
            "url": "https://example.gov/ednr/nepa-procedures",
            "source_kind": "implementing_procedures",
            "role": "related"
          }
        ]
      }
    ],
    "exclusion_details": [
      {
        "source_exclusion_id": "EDNR-0001",
        "display_title": "B1.1 — Routine facility maintenance",
        "section_header": "Facilities and infrastructure",
        "section_header_id": "header-ednr-facilities",
        "source_url": "https://example.gov/ednr/nepa-procedures#b1-1"
      },
      {
        "source_exclusion_id": "EDNR-0002",
        "display_title": "B1.2 — Trail repair",
        "section_header": "Facilities and infrastructure",
        "section_header_id": "header-ednr-facilities",
        "source_url": "https://example.gov/ednr/nepa-procedures#b1-2"
      },
      {
        "source_exclusion_id": "EDNR-0003",
        "display_title": "A1 — Administrative actions",
        "section_header": "Administrative actions",
        "section_header_id": "header-ednr-administrative",
        "intro_text": "Appendix A lists actions that were formerly categorical exclusions."
      },
      {
        "source_exclusion_id": "EDNR-0004",
        "display_title": "EDOT-44 — Signs, fencing and pavement markings",
        "section_header": "Categorical exclusions adopted from other agencies",
        "section_header_id": "header-ednr-adopted"
      },
      {
        "source_exclusion_id": "EDNR-0005",
        "display_title": "D1 — Boat ramps and fishing piers",
        "section_header": "Established by statute",
        "section_header_id": "header-ednr-statutory",
        "intro_text": "Established by statute: the Example Public Lands Act makes these actions categorical exclusions."
      }
    ],
    "exclusion_conditions": [
      {
        "source_exclusion_id": "EDNR-0001",
        "condition_id": "condition-ednr-integral",
        "condition_text": "The action must not threaten a violation of applicable statutory, regulatory or permit requirements.",
        "requirement_type": "application_condition",
        "references": [
          {
            "citation": "EDNR NEPA Implementing Procedures",
            "locator": "Section 4.2(a)",
            "source_kind": "implementing_procedures",
            "role": "condition"
          }
        ]
      },
      {
        "source_exclusion_id": "EDNR-0002",
        "condition_id": "condition-ednr-integral",
        "condition_text": "The action must not threaten a violation of applicable statutory, regulatory or permit requirements.",
        "requirement_type": "application_condition",
        "references": [
          {
            "citation": "EDNR NEPA Implementing Procedures",
            "locator": "Section 4.2(a)",
            "source_kind": "implementing_procedures",
            "role": "condition"
          }
        ]
      },
      {
        "source_exclusion_id": "EDNR-0002",
        "condition_id": "condition-ednr-trail-alignment",
        "condition_text": "Work stays within the trail's established alignment and width.",
        "requirement_type": "application_condition"
      },
      {
        "source_exclusion_id": "EDNR-0001",
        "condition_id": "condition-ednr-document",
        "condition_text": "EDNR documents each determination that relies on this categorical exclusion.",
        "requirement_type": "documentation_requirement"
      },
      {
        "source_exclusion_id": "EDNR-0002",
        "condition_id": "condition-ednr-document",
        "condition_text": "EDNR documents each determination that relies on this categorical exclusion.",
        "requirement_type": "documentation_requirement"
      },
      {
        "source_exclusion_id": "EDNR-0004",
        "condition_id": "condition-ednr-document",
        "condition_text": "EDNR documents each determination that relies on this categorical exclusion.",
        "requirement_type": "documentation_requirement"
      }
    ],
    "exclusion_extraordinary_circumstances": [
      {
        "source_exclusion_id": "EDNR-0001",
        "extraordinary_circumstance_id": "ec-ednr-listed-species",
        "circumstance_text": "The action may affect listed species or designated critical habitat."
      },
      {
        "source_exclusion_id": "EDNR-0002",
        "extraordinary_circumstance_id": "ec-ednr-listed-species",
        "circumstance_text": "The action may affect listed species or designated critical habitat."
      },
      {
        "source_exclusion_id": "EDNR-0004",
        "extraordinary_circumstance_id": "ec-ednr-listed-species",
        "circumstance_text": "The action may affect listed species or designated critical habitat."
      }
    ]
  },
  "adopted_categorical_exclusions": [
    {
      "source_exclusion_id": "EDNR-0004",
      "adopted_from_agency": "Example Department of Transportation",
      "adopted_from_agency_abbreviation": "EDOT",
      "adopted_from_source_exclusion_id": "EDOT-0044",
      "adopted_from_citation": "EDOT Procedures, Section 3.1(44)",
      "adopted_text": "Example Department of Transportation Installation of signs, fencing and pavement markings within an existing right-of-way.",
      "adopted_text_annotations": [
        {
          "type": "deletion",
          "start": 0,
          "end": 36,
          "text": "Example Department of Transportation"
        }
      ],
      "adoption_scope": "partial",
      "adopted_from_locator": "Section 3.1(44)(a)",
      "adoption_notice_date": "2026-01-20",
      "adoption_notice_url": "https://example.gov/ednr/notices/adoption-edot-44",
      "adoption_authority_citation": "NEPA section 109 (42 U.S.C. 4336c)",
      "effective_from": "2026-01-20",
      "notes": "EDNR adopts paragraph (a) only and strikes the originating agency's name."
    }
  ]
}
$catalog$::jsonb);

commit;
