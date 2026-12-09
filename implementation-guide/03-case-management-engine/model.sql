-- Load the example's roles and process models from model.json: Project
-- Initiation and Categorical Exclusion Review, with their steps and gates.
-- Run after extension.sql. Safe to run more than once.
-- The JSON between the $model$ markers must match model.json; the tests check this.

BEGIN;

INSERT INTO engine.role (role_key, name) VALUES
  ('analyst', 'NEPA analyst'),
  ('specialist', 'Resource specialist'),
  ('coordinator', 'NEPA coordinator'),
  ('approver', 'Authorizing official'),
  ('administrator', 'Administrator')
ON CONFLICT (role_key) DO NOTHING;

CREATE TEMPORARY TABLE example_model (doc jsonb) ON COMMIT DROP;
INSERT INTO example_model VALUES ($model$
{
  "legal_structure": [
    {
      "id": 301,
      "created_at": "2026-01-20T00:00:00Z",
      "title": "Categorical exclusions and extraordinary circumstances",
      "citation": "43 CFR 46.205 and 46.215",
      "description": "When an agency may use a categorical exclusion, and the extraordinary circumstances that prevent its use.",
      "issuing_authority": "Department of the Interior",
      "url": "https://www.ecfr.gov/current/title-43/subtitle-A/part-46/subpart-C"
    }
  ],
  "process_model": [
    {
      "id": 301,
      "created_at": "2026-01-20T00:00:00Z",
      "title": "Project Initiation",
      "model_code": "project-initiation",
      "model_kind": "intake",
      "model_version": "1.0.0",
      "effective_date": "2026-01-20",
      "description": "Describe a proposed action and choose its level of NEPA review. Routes the case to the review model for that level.",
      "agency": "Example Land Agency",
      "legal_structure_id": 301,
      "start": true,
      "parent_models": null
    },
    {
      "id": 302,
      "created_at": "2026-01-20T00:00:00Z",
      "title": "Categorical Exclusion Review",
      "model_code": "categorical-exclusion-review",
      "model_kind": "agency_review",
      "model_version": "1.0.0",
      "effective_date": "2026-01-20",
      "description": "Document that a proposed action fits a categorical exclusion and that no extraordinary circumstance applies, then have it reviewed and decided.",
      "agency": "Example Land Agency",
      "legal_structure_id": 301,
      "legal_structure_text": "43 CFR 46.205, 46.215",
      "start": false,
      "parent_models": [
        301
      ]
    }
  ],
  "decision_element": [
    {
      "id": 3011,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 301,
      "legal_structure_id": 301,
      "title": "Proposed action",
      "sort_order": 1,
      "required": true,
      "element_type": "form",
      "process_model_internal_reference_id": "1",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "What the agency proposes to do, where, and why.",
      "user_role": "analyst",
      "form_data": {
        "type": "object",
        "properties": {
          "summary": {
            "type": "string",
            "title": "Summary of the proposed action"
          },
          "location_text": {
            "type": "string",
            "title": "Location"
          },
          "purpose": {
            "type": "string",
            "title": "Purpose and need"
          }
        },
        "required": [
          "summary",
          "location_text",
          "purpose"
        ]
      }
    },
    {
      "id": 3012,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 301,
      "legal_structure_id": 301,
      "title": "NEPA review level",
      "sort_order": 2,
      "required": true,
      "element_type": "form",
      "process_model_internal_reference_id": "2",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "The level of review the action needs. The answer routes the case.",
      "user_role": "analyst",
      "form_data": {
        "type": "object",
        "properties": {
          "nepa_review_level": {
            "type": "string",
            "title": "Level of review",
            "enum": [
              "categorical_exclusion",
              "environmental_assessment",
              "environmental_impact_statement"
            ]
          },
          "rationale": {
            "type": "string",
            "title": "Why this level"
          }
        },
        "required": [
          "nepa_review_level",
          "rationale"
        ]
      }
    },
    {
      "id": 3013,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 301,
      "legal_structure_id": 301,
      "title": "Route to categorical exclusion review",
      "element_type": "gate",
      "process_model_internal_reference_id": null,
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "Starts a Categorical Exclusion Review as a child case.",
      "parent_step_ids": [
        3012
      ],
      "branch_condition": {
        "path": "nepa_review_level",
        "equals": "categorical_exclusion"
      },
      "route_model": 302
    },
    {
      "id": 3014,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 301,
      "legal_structure_id": 301,
      "title": "Other level of review",
      "element_type": "gate",
      "process_model_internal_reference_id": null,
      "category": "core",
      "end_gate": true,
      "multiple_assignments": false,
      "description": "Levels this example does not model end the initiation case here.",
      "parent_step_ids": [
        3012
      ],
      "branch_condition": {
        "path": "nepa_review_level",
        "in": [
          "environmental_assessment",
          "environmental_impact_statement"
        ]
      },
      "end_gate_result": "approved",
      "end_gate_outcome": "Routed to a review not modeled in this example"
    },
    {
      "id": 3021,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Categorical exclusion",
      "sort_order": 1,
      "required": true,
      "element_type": "form",
      "process_model_internal_reference_id": "1",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "Which categorical exclusion covers the action, and why it fits.",
      "user_role": "analyst",
      "form_data": {
        "type": "object",
        "properties": {
          "exclusion": {
            "type": "string",
            "title": "Categorical exclusion",
            "enum": [
              "ELA-CE-1 Maintenance of existing roads and structures",
              "ELA-CE-2 Minor realignment of existing trails",
              "ELA-CE-3 Temporary placement of monitoring equipment"
            ]
          },
          "fit": {
            "type": "string",
            "title": "How the action fits the exclusion"
          }
        },
        "required": [
          "exclusion",
          "fit"
        ]
      }
    },
    {
      "id": 3022,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Land use plan conformance",
      "sort_order": 2,
      "required": true,
      "element_type": "form",
      "process_model_internal_reference_id": "2",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "Whether the action conforms to the governing land use plan.",
      "user_role": "analyst",
      "form_data": {
        "type": "object",
        "properties": {
          "conforms": {
            "type": "boolean",
            "title": "The action conforms to the plan"
          },
          "plan": {
            "type": "string",
            "title": "Plan name"
          },
          "decision_reference": {
            "type": "string",
            "title": "Plan decision that allows the action"
          }
        },
        "required": [
          "conforms",
          "plan"
        ]
      }
    },
    {
      "id": 3023,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Extraordinary circumstances",
      "sort_order": 3,
      "required": true,
      "element_type": "form",
      "process_model_internal_reference_id": "3",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "Whether any extraordinary circumstance applies (43 CFR 46.215). A categorical exclusion cannot be used if one does.",
      "user_role": "analyst",
      "evaluation_method": "Each circumstance is answered no or yes with an explanation. Any yes means the categorical exclusion cannot be used.",
      "form_data": {
        "type": "object",
        "properties": {
          "a": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(a) Significant effects on public health or safety"
          },
          "b": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(b) Significant effects on natural resources and unique geographic characteristics"
          },
          "c": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(c) Highly controversial environmental effects"
          },
          "d": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(d) Highly uncertain effects or unique or unknown environmental risks"
          },
          "e": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(e) Precedent for future actions with potentially significant effects"
          },
          "f": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(f) Cumulatively significant effects with other actions"
          },
          "g": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(g) Significant effects on listed or eligible historic properties"
          },
          "h": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(h) Significant effects on listed species or critical habitat"
          },
          "i": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(i) Violation of a law protecting the environment"
          },
          "j": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(j) Disproportionately high and adverse effects on low-income or minority populations"
          },
          "k": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(k) Limits on access to or use of Indian sacred sites"
          },
          "l": {
            "type": "string",
            "enum": [
              "no",
              "yes"
            ],
            "title": "(l) Contribution to the spread of noxious weeds or invasive species"
          },
          "explanations": {
            "type": "object",
            "title": "Explanations",
            "additionalProperties": {
              "type": "string"
            }
          }
        },
        "required": [
          "a",
          "b",
          "c",
          "d",
          "e",
          "f",
          "g",
          "h",
          "i",
          "j",
          "k",
          "l"
        ]
      }
    },
    {
      "id": 3024,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Other obligations",
      "sort_order": 4,
      "required": true,
      "element_type": "form",
      "process_model_internal_reference_id": "4",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "Consultations and permits the action needs regardless of the level of review.",
      "user_role": "analyst",
      "form_data": {
        "type": "object",
        "properties": {
          "endangered_species_consultation": {
            "type": "string",
            "enum": [
              "not_needed",
              "complete",
              "in_progress"
            ]
          },
          "historic_preservation_consultation": {
            "type": "string",
            "enum": [
              "not_needed",
              "complete",
              "in_progress"
            ]
          },
          "notes": {
            "type": "string"
          }
        },
        "required": [
          "endangered_species_consultation",
          "historic_preservation_consultation"
        ]
      }
    },
    {
      "id": 3025,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Interdisciplinary team review",
      "sort_order": 5,
      "required": true,
      "element_type": "form",
      "process_model_internal_reference_id": "5",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": true,
      "description": "Each resource specialist confirms the record for their resource, or marks it not relevant.",
      "user_role": "analyst",
      "assignment_items": [
        {
          "item": "wildlife",
          "label": "Wildlife",
          "role": "specialist"
        },
        {
          "item": "cultural",
          "label": "Cultural resources",
          "role": "specialist"
        },
        {
          "item": "hydrology",
          "label": "Hydrology",
          "role": "specialist"
        }
      ],
      "form_data": {
        "type": "object",
        "properties": {
          "concurs": {
            "type": "boolean",
            "title": "I concur with the record for my resource"
          },
          "skipped": {
            "type": "boolean",
            "title": "Not relevant to this action"
          },
          "comments": {
            "type": "string"
          }
        }
      }
    },
    {
      "id": 3026,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "NEPA coordinator review",
      "sort_order": 6,
      "required": true,
      "element_type": "review",
      "process_model_internal_reference_id": "6",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "The coordinator checks the record. Approve, or send named steps back to the analyst.",
      "user_role": "coordinator",
      "review_scope": [
        3021,
        3022,
        3023,
        3024,
        3025
      ],
      "form_data": {
        "type": "object",
        "properties": {
          "decision": {
            "type": "string",
            "enum": [
              "approved",
              "revision_needed"
            ]
          },
          "comments": {
            "type": "string"
          },
          "return_to": {
            "type": "array",
            "items": {
              "type": "string",
              "enum": [
                "1",
                "2",
                "3",
                "4"
              ]
            },
            "title": "Steps to send back"
          }
        },
        "required": [
          "decision"
        ]
      }
    },
    {
      "id": 3027,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Authorizing official decision",
      "sort_order": 7,
      "required": true,
      "element_type": "review",
      "process_model_internal_reference_id": "7",
      "category": "core",
      "end_gate": false,
      "multiple_assignments": false,
      "description": "The official decides whether the categorical exclusion applies.",
      "user_role": "approver",
      "review_scope": [
        3021,
        3022,
        3023,
        3024,
        3025
      ],
      "form_data": {
        "type": "object",
        "properties": {
          "decision": {
            "type": "string",
            "enum": [
              "approved",
              "rejected"
            ]
          },
          "comments": {
            "type": "string"
          },
          "official_name": {
            "type": "string"
          },
          "official_title": {
            "type": "string"
          }
        },
        "required": [
          "decision"
        ]
      }
    },
    {
      "id": 3028,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Categorically excluded",
      "element_type": "gate",
      "process_model_internal_reference_id": null,
      "category": "core",
      "end_gate": true,
      "multiple_assignments": false,
      "description": "End gate when the official approves.",
      "parent_step_ids": [
        3027
      ],
      "branch_condition": {
        "path": "decision",
        "equals": "approved"
      },
      "end_gate_result": "approved",
      "end_gate_outcome": "Categorically excluded"
    },
    {
      "id": 3029,
      "created_at": "2026-01-20T00:00:00Z",
      "process_model": 302,
      "legal_structure_id": 301,
      "title": "Not categorically excluded",
      "element_type": "gate",
      "process_model_internal_reference_id": null,
      "category": "core",
      "end_gate": true,
      "multiple_assignments": false,
      "description": "End gate when the official rejects. The initiation case reopens so a different level can be chosen.",
      "parent_step_ids": [
        3027
      ],
      "branch_condition": {
        "path": "decision",
        "equals": "rejected"
      },
      "end_gate_result": "rejected",
      "end_gate_outcome": "Not categorically excluded"
    }
  ]
}
$model$);

INSERT INTO public.legal_structure
SELECT r.* FROM example_model, jsonb_populate_recordset(NULL::public.legal_structure, doc -> 'legal_structure') r
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.process_model
SELECT r.* FROM example_model, jsonb_populate_recordset(NULL::public.process_model, doc -> 'process_model') r
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.decision_element
SELECT r.* FROM example_model, jsonb_populate_recordset(NULL::public.decision_element, doc -> 'decision_element') r
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('public.legal_structure', 'id'), greatest(max(id), 1)) FROM public.legal_structure;
SELECT setval(pg_get_serial_sequence('public.process_model', 'id'), greatest(max(id), 1)) FROM public.process_model;
SELECT setval(pg_get_serial_sequence('public.decision_element', 'id'), greatest(max(id), 1)) FROM public.decision_element;

COMMIT;
