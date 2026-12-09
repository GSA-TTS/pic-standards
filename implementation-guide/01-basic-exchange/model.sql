-- Load the published model from model.json: the legal structure, the
-- Right-of-Way Application (SF-299) process model and its five sections.
-- Run after src/database/schema-v1.3.0.sql. Safe to run more than once.
-- The JSON between the $model$ markers must match model.json; the tests check this.

BEGIN;

CREATE TEMPORARY TABLE example_model (doc jsonb) ON COMMIT DROP;
INSERT INTO example_model VALUES ($model$
{
  "legal_structure": [
    {
      "id": 101,
      "created_at": "2026-01-15T00:00:00Z",
      "title": "Rights-of-way on public lands",
      "citation": "43 U.S.C. 1761; 43 CFR part 2800",
      "description": "Authority to grant rights-of-way across public lands for roads, pipelines, transmission lines, communication sites and similar facilities.",
      "issuing_authority": "Congress; Department of the Interior",
      "url": "https://www.ecfr.gov/current/title-43/subtitle-B/chapter-II/subchapter-B/part-2800"
    }
  ],
  "process_model": [
    {
      "id": 101,
      "created_at": "2026-01-15T00:00:00Z",
      "title": "Right-of-Way Application (SF-299)",
      "model_code": "sf299-row",
      "model_kind": "application",
      "model_version": "1.0.0",
      "effective_date": "2026-01-15",
      "description": "Application for a right-of-way across federal land, completed by the applicant in five sections and reviewed section by section by the agency.",
      "notes": "Worked example from the NEPA data standard implementation guide.",
      "bpmn_model": {
        "format": "application/bpmn+xml",
        "bpmn_version": "2.0",
        "process_id": "sf299_row",
        "xml": "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<definitions xmlns=\"http://www.omg.org/spec/BPMN/20100524/MODEL\"\n             xmlns:bpmndi=\"http://www.omg.org/spec/BPMN/20100524/DI\"\n             xmlns:dc=\"http://www.omg.org/spec/DD/20100524/DC\"\n             xmlns:di=\"http://www.omg.org/spec/DD/20100524/DI\"\n             id=\"sf299_row_definitions\"\n             targetNamespace=\"https://example.gov/process-models/sf299-row\">\n  <process id=\"sf299_row\" name=\"Right-of-Way Application (SF-299)\" isExecutable=\"false\">\n    <laneSet id=\"lanes\">\n      <lane id=\"lane_applicant\" name=\"Applicant\">\n        <flowNodeRef>start</flowNodeRef>\n        <flowNodeRef>complete_sections</flowNodeRef>\n        <flowNodeRef>submit_application</flowNodeRef>\n      </lane>\n      <lane id=\"lane_agency\" name=\"Agency\">\n        <flowNodeRef>review_sections</flowNodeRef>\n        <flowNodeRef>determine_outcome</flowNodeRef>\n        <flowNodeRef>outcome_gateway</flowNodeRef>\n        <flowNodeRef>end_approved</flowNodeRef>\n      </lane>\n    </laneSet>\n    <startEvent id=\"start\" name=\"Application started\">\n      <outgoing>flow_start</outgoing>\n    </startEvent>\n    <userTask id=\"complete_sections\" name=\"Complete application sections\">\n      <documentation>One task per decision element. Each save writes the section's process_decision_payload.</documentation>\n      <incoming>flow_start</incoming>\n      <incoming>flow_returned</incoming>\n      <outgoing>flow_complete</outgoing>\n    </userTask>\n    <userTask id=\"submit_application\" name=\"Submit application\">\n      <incoming>flow_complete</incoming>\n      <outgoing>flow_submit</outgoing>\n    </userTask>\n    <userTask id=\"review_sections\" name=\"Review each section\">\n      <documentation>The agency records result, result_bool and result_notes on each section's payload.</documentation>\n      <incoming>flow_submit</incoming>\n      <outgoing>flow_review</outgoing>\n    </userTask>\n    <businessRuleTask id=\"determine_outcome\" name=\"Determine application outcome\" implementation=\"##unspecified\">\n      <documentation>Evaluates the decision application_outcome in this model's DMN_model.</documentation>\n      <incoming>flow_review</incoming>\n      <outgoing>flow_outcome</outgoing>\n    </businessRuleTask>\n    <exclusiveGateway id=\"outcome_gateway\" name=\"Outcome?\">\n      <incoming>flow_outcome</incoming>\n      <outgoing>flow_approved</outgoing>\n      <outgoing>flow_returned</outgoing>\n    </exclusiveGateway>\n    <endEvent id=\"end_approved\" name=\"Application approved\">\n      <incoming>flow_approved</incoming>\n    </endEvent>\n    <sequenceFlow id=\"flow_start\" sourceRef=\"start\" targetRef=\"complete_sections\" />\n    <sequenceFlow id=\"flow_complete\" sourceRef=\"complete_sections\" targetRef=\"submit_application\" />\n    <sequenceFlow id=\"flow_submit\" sourceRef=\"submit_application\" targetRef=\"review_sections\" />\n    <sequenceFlow id=\"flow_review\" sourceRef=\"review_sections\" targetRef=\"determine_outcome\" />\n    <sequenceFlow id=\"flow_outcome\" sourceRef=\"determine_outcome\" targetRef=\"outcome_gateway\" />\n    <sequenceFlow id=\"flow_approved\" name=\"approved\" sourceRef=\"outcome_gateway\" targetRef=\"end_approved\">\n      <conditionExpression>outcome = \"approved\"</conditionExpression>\n    </sequenceFlow>\n    <sequenceFlow id=\"flow_returned\" name=\"returned\" sourceRef=\"outcome_gateway\" targetRef=\"complete_sections\">\n      <conditionExpression>outcome = \"returned\"</conditionExpression>\n    </sequenceFlow>\n  </process>\n  <bpmndi:BPMNDiagram id=\"diagram\">\n    <bpmndi:BPMNPlane id=\"plane\" bpmnElement=\"sf299_row\">\n      <bpmndi:BPMNShape id=\"lane_applicant_di\" bpmnElement=\"lane_applicant\" isHorizontal=\"true\">\n        <dc:Bounds x=\"100\" y=\"60\" width=\"900\" height=\"160\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"lane_agency_di\" bpmnElement=\"lane_agency\" isHorizontal=\"true\">\n        <dc:Bounds x=\"100\" y=\"220\" width=\"900\" height=\"160\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"start_di\" bpmnElement=\"start\">\n        <dc:Bounds x=\"162\" y=\"122\" width=\"36\" height=\"36\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"complete_sections_di\" bpmnElement=\"complete_sections\">\n        <dc:Bounds x=\"250\" y=\"100\" width=\"120\" height=\"80\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"submit_application_di\" bpmnElement=\"submit_application\">\n        <dc:Bounds x=\"420\" y=\"100\" width=\"120\" height=\"80\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"review_sections_di\" bpmnElement=\"review_sections\">\n        <dc:Bounds x=\"420\" y=\"260\" width=\"120\" height=\"80\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"determine_outcome_di\" bpmnElement=\"determine_outcome\">\n        <dc:Bounds x=\"590\" y=\"260\" width=\"120\" height=\"80\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"outcome_gateway_di\" bpmnElement=\"outcome_gateway\" isMarkerVisible=\"true\">\n        <dc:Bounds x=\"765\" y=\"275\" width=\"50\" height=\"50\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNShape id=\"end_approved_di\" bpmnElement=\"end_approved\">\n        <dc:Bounds x=\"882\" y=\"282\" width=\"36\" height=\"36\" />\n      </bpmndi:BPMNShape>\n      <bpmndi:BPMNEdge id=\"flow_start_di\" bpmnElement=\"flow_start\">\n        <di:waypoint x=\"198\" y=\"140\" />\n        <di:waypoint x=\"250\" y=\"140\" />\n      </bpmndi:BPMNEdge>\n      <bpmndi:BPMNEdge id=\"flow_complete_di\" bpmnElement=\"flow_complete\">\n        <di:waypoint x=\"370\" y=\"140\" />\n        <di:waypoint x=\"420\" y=\"140\" />\n      </bpmndi:BPMNEdge>\n      <bpmndi:BPMNEdge id=\"flow_submit_di\" bpmnElement=\"flow_submit\">\n        <di:waypoint x=\"480\" y=\"180\" />\n        <di:waypoint x=\"480\" y=\"260\" />\n      </bpmndi:BPMNEdge>\n      <bpmndi:BPMNEdge id=\"flow_review_di\" bpmnElement=\"flow_review\">\n        <di:waypoint x=\"540\" y=\"300\" />\n        <di:waypoint x=\"590\" y=\"300\" />\n      </bpmndi:BPMNEdge>\n      <bpmndi:BPMNEdge id=\"flow_outcome_di\" bpmnElement=\"flow_outcome\">\n        <di:waypoint x=\"710\" y=\"300\" />\n        <di:waypoint x=\"765\" y=\"300\" />\n      </bpmndi:BPMNEdge>\n      <bpmndi:BPMNEdge id=\"flow_approved_di\" bpmnElement=\"flow_approved\">\n        <di:waypoint x=\"815\" y=\"300\" />\n        <di:waypoint x=\"882\" y=\"300\" />\n      </bpmndi:BPMNEdge>\n      <bpmndi:BPMNEdge id=\"flow_returned_di\" bpmnElement=\"flow_returned\">\n        <di:waypoint x=\"790\" y=\"275\" />\n        <di:waypoint x=\"790\" y=\"80\" />\n        <di:waypoint x=\"310\" y=\"80\" />\n        <di:waypoint x=\"310\" y=\"100\" />\n      </bpmndi:BPMNEdge>\n    </bpmndi:BPMNPlane>\n  </bpmndi:BPMNDiagram>\n</definitions>\n"
      },
      "legal_structure_id": 101,
      "legal_structure_text": "43 CFR part 2800",
      "screening_description": "Use this process when a project needs to cross or occupy federal land for a linear facility or site, such as a road, pipeline, power line or fiber optic cable.",
      "screening_desc_json": {
        "applies_when": [
          {
            "question": "Does the project cross or occupy federal land?",
            "answer": true
          },
          {
            "question": "Is the use a road, pipeline, transmission or communication line, or similar facility?",
            "answer": true
          }
        ]
      },
      "agency": "Example Land Agency",
      "DMN_model": {
        "format": "application/dmn+xml",
        "dmn_version": "1.3",
        "decisions": {
          "application_outcome": "Outcome of the whole application, from the section review results."
        },
        "xml": "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<definitions xmlns=\"https://www.omg.org/spec/DMN/20191111/MODEL/\"\n             id=\"sf299_row_decisions\"\n             name=\"Right-of-Way Application decisions\"\n             namespace=\"https://example.gov/process-models/sf299-row\">\n  <decision id=\"application_outcome\" name=\"Application outcome\">\n    <decisionTable id=\"application_outcome_table\" hitPolicy=\"FIRST\">\n      <input id=\"input_rejected\" label=\"Sections rejected\">\n        <inputExpression id=\"input_rejected_expression\" typeRef=\"number\">\n          <text>sections_rejected</text>\n        </inputExpression>\n      </input>\n      <input id=\"input_unreviewed\" label=\"Sections not yet reviewed\">\n        <inputExpression id=\"input_unreviewed_expression\" typeRef=\"number\">\n          <text>sections_unreviewed</text>\n        </inputExpression>\n      </input>\n      <output id=\"output_outcome\" name=\"outcome\" typeRef=\"string\">\n        <outputValues id=\"output_outcome_values\">\n          <text>\"returned\",\"in_review\",\"approved\"</text>\n        </outputValues>\n      </output>\n      <rule id=\"rule_returned\">\n        <description>Any rejected section returns the application to the applicant.</description>\n        <inputEntry id=\"rule_returned_rejected\"><text>&gt; 0</text></inputEntry>\n        <inputEntry id=\"rule_returned_unreviewed\"><text>-</text></inputEntry>\n        <outputEntry id=\"rule_returned_outcome\"><text>\"returned\"</text></outputEntry>\n      </rule>\n      <rule id=\"rule_in_review\">\n        <description>Review continues while any section is unreviewed.</description>\n        <inputEntry id=\"rule_in_review_rejected\"><text>0</text></inputEntry>\n        <inputEntry id=\"rule_in_review_unreviewed\"><text>&gt; 0</text></inputEntry>\n        <outputEntry id=\"rule_in_review_outcome\"><text>\"in_review\"</text></outputEntry>\n      </rule>\n      <rule id=\"rule_approved\">\n        <description>Every section approved.</description>\n        <inputEntry id=\"rule_approved_rejected\"><text>0</text></inputEntry>\n        <inputEntry id=\"rule_approved_unreviewed\"><text>0</text></inputEntry>\n        <outputEntry id=\"rule_approved_outcome\"><text>\"approved\"</text></outputEntry>\n      </rule>\n    </decisionTable>\n  </decision>\n</definitions>\n"
      }
    }
  ],
  "decision_element": [
    {
      "id": 1011,
      "created_at": "2026-01-15T00:00:00Z",
      "process_model": 101,
      "legal_structure_id": 101,
      "title": "Project Information",
      "sort_order": 1,
      "required": true,
      "element_type": "form",
      "description": "Basic facts about the project. Field names match the project table, so the applicant portal copies these answers onto the project record.",
      "form_data": {
        "type": "object",
        "title": "Project Information",
        "properties": {
          "title": {
            "type": "string",
            "title": "Project title"
          },
          "description": {
            "type": "string",
            "title": "Project description"
          },
          "sector": {
            "type": "string",
            "title": "Sector",
            "enum": [
              "energy",
              "transportation",
              "telecommunications",
              "water",
              "other"
            ]
          },
          "type": {
            "type": "string",
            "title": "Project type",
            "description": "For example pipeline, road, fiber optic line."
          },
          "sponsor": {
            "type": "string",
            "title": "Applicant organization"
          },
          "location_text": {
            "type": "string",
            "title": "Location (narrative)"
          },
          "start_date": {
            "type": "string",
            "format": "date",
            "title": "Estimated start date"
          }
        },
        "required": [
          "title",
          "description",
          "sector",
          "sponsor"
        ]
      },
      "evaluation_method": "Reviewed by agency staff. The reviewer records result (Approved or Rejected), result_bool and result_notes on the section payload.",
      "category": "core",
      "process_model_internal_reference_id": "sf299.project",
      "response_data": {
        "type": "object",
        "description": "Shape of the agency review recorded on each payload for this section.",
        "properties": {
          "result": {
            "enum": [
              "Approved",
              "Rejected"
            ]
          },
          "result_bool": {
            "type": "boolean",
            "description": "true when approved, false when rejected; null until reviewed."
          },
          "result_notes": {
            "type": "string",
            "description": "Reviewer feedback shown to the applicant."
          }
        },
        "required": [
          "result",
          "result_bool"
        ]
      },
      "other": {
        "sf299_items": [],
        "bpmn_task": "complete_sections"
      }
    },
    {
      "id": 1012,
      "created_at": "2026-01-15T00:00:00Z",
      "process_model": 101,
      "legal_structure_id": 101,
      "title": "Applicant Information",
      "sort_order": 2,
      "required": true,
      "element_type": "form",
      "description": "Who is applying and how to reach them (SF-299 items 1 to 4).",
      "form_data": {
        "type": "object",
        "title": "Applicant Information",
        "properties": {
          "applicant_name": {
            "type": "string",
            "title": "1. Applicant name"
          },
          "mailing_address": {
            "type": "string",
            "title": "1. Mailing address"
          },
          "phone": {
            "type": "string",
            "title": "1. Telephone"
          },
          "email": {
            "type": "string",
            "format": "email",
            "title": "1. Email"
          },
          "authorized_agent": {
            "type": "string",
            "title": "2. Authorized agent, if any"
          },
          "applicant_type": {
            "type": "string",
            "title": "4. Applicant is a",
            "enum": [
              "individual",
              "corporation",
              "partnership",
              "state_or_local_government",
              "other"
            ]
          }
        },
        "required": [
          "applicant_name",
          "mailing_address",
          "email",
          "applicant_type"
        ]
      },
      "evaluation_method": "Reviewed by agency staff. The reviewer records result (Approved or Rejected), result_bool and result_notes on the section payload.",
      "category": "core",
      "process_model_internal_reference_id": "sf299.applicant",
      "response_data": {
        "type": "object",
        "description": "Shape of the agency review recorded on each payload for this section.",
        "properties": {
          "result": {
            "enum": [
              "Approved",
              "Rejected"
            ]
          },
          "result_bool": {
            "type": "boolean",
            "description": "true when approved, false when rejected; null until reviewed."
          },
          "result_notes": {
            "type": "string",
            "description": "Reviewer feedback shown to the applicant."
          }
        },
        "required": [
          "result",
          "result_bool"
        ]
      },
      "other": {
        "sf299_items": [
          "1",
          "2",
          "3",
          "4"
        ],
        "bpmn_task": "complete_sections"
      }
    },
    {
      "id": 1013,
      "created_at": "2026-01-15T00:00:00Z",
      "process_model": 101,
      "legal_structure_id": 101,
      "title": "Right-of-Way Description and Location",
      "sort_order": 3,
      "required": true,
      "element_type": "form",
      "description": "What will be built and where (SF-299 items 7 and 8). The location is a gis_data record attached to the project; this section stores its id.",
      "form_data": {
        "type": "object",
        "title": "Right-of-Way Description and Location",
        "properties": {
          "facility_description": {
            "type": "string",
            "title": "7. Description of the facility and its use"
          },
          "length_miles": {
            "type": "number",
            "minimum": 0,
            "title": "8. Length (miles)"
          },
          "width_feet": {
            "type": "number",
            "minimum": 0,
            "title": "8. Width (feet)"
          },
          "term_years": {
            "type": "integer",
            "minimum": 1,
            "title": "7. Term requested (years)"
          },
          "legal_description": {
            "type": "string",
            "title": "8. Legal description of the lands"
          },
          "location_gis_data_id": {
            "type": "integer",
            "title": "8. Map of the right-of-way",
            "description": "id of the gis_data record holding the route as GeoJSON.",
            "x-pic-reference": "gis_data"
          }
        },
        "required": [
          "facility_description",
          "length_miles",
          "width_feet",
          "legal_description",
          "location_gis_data_id"
        ]
      },
      "evaluation_method": "Reviewed by agency staff. The reviewer records result (Approved or Rejected), result_bool and result_notes on the section payload.",
      "category": "core",
      "process_model_internal_reference_id": "sf299.right-of-way",
      "response_data": {
        "type": "object",
        "description": "Shape of the agency review recorded on each payload for this section.",
        "properties": {
          "result": {
            "enum": [
              "Approved",
              "Rejected"
            ]
          },
          "result_bool": {
            "type": "boolean",
            "description": "true when approved, false when rejected; null until reviewed."
          },
          "result_notes": {
            "type": "string",
            "description": "Reviewer feedback shown to the applicant."
          }
        },
        "required": [
          "result",
          "result_bool"
        ]
      },
      "other": {
        "sf299_items": [
          "7",
          "8"
        ],
        "bpmn_task": "complete_sections"
      }
    },
    {
      "id": 1014,
      "created_at": "2026-01-15T00:00:00Z",
      "process_model": 101,
      "legal_structure_id": 101,
      "title": "Environmental Information",
      "sort_order": 4,
      "required": true,
      "element_type": "form",
      "description": "Effects on the environment and supporting documents (SF-299 items 13 to 15). Attachments are document records; this section stores their ids.",
      "form_data": {
        "type": "object",
        "title": "Environmental Information",
        "properties": {
          "affected_resources": {
            "type": "string",
            "title": "13. Effects on air, water, soil, vegetation and cultural resources"
          },
          "wildlife_effects": {
            "type": "string",
            "title": "14. Effects on fish, wildlife and plants"
          },
          "hazardous_materials": {
            "type": "boolean",
            "title": "15. Will hazardous materials be used or stored?"
          },
          "attachment_document_ids": {
            "type": "array",
            "title": "Supporting documents",
            "items": {
              "type": "integer",
              "x-pic-reference": "document"
            }
          }
        },
        "required": [
          "affected_resources",
          "wildlife_effects",
          "hazardous_materials"
        ]
      },
      "evaluation_method": "Reviewed by agency staff. The reviewer records result (Approved or Rejected), result_bool and result_notes on the section payload.",
      "category": "core",
      "process_model_internal_reference_id": "sf299.environmental",
      "response_data": {
        "type": "object",
        "description": "Shape of the agency review recorded on each payload for this section.",
        "properties": {
          "result": {
            "enum": [
              "Approved",
              "Rejected"
            ]
          },
          "result_bool": {
            "type": "boolean",
            "description": "true when approved, false when rejected; null until reviewed."
          },
          "result_notes": {
            "type": "string",
            "description": "Reviewer feedback shown to the applicant."
          }
        },
        "required": [
          "result",
          "result_bool"
        ]
      },
      "other": {
        "sf299_items": [
          "13",
          "14",
          "15"
        ],
        "bpmn_task": "complete_sections"
      }
    },
    {
      "id": 1015,
      "created_at": "2026-01-15T00:00:00Z",
      "process_model": 101,
      "legal_structure_id": 101,
      "title": "Certification",
      "sort_order": 5,
      "required": true,
      "element_type": "form",
      "description": "The applicant certifies that the information is true and complete.",
      "form_data": {
        "type": "object",
        "title": "Certification",
        "properties": {
          "certified": {
            "type": "boolean",
            "const": true,
            "title": "I certify that the information provided is true and complete."
          },
          "signer_name": {
            "type": "string",
            "title": "Name of person signing"
          },
          "signed_date": {
            "type": "string",
            "format": "date",
            "title": "Date signed"
          }
        },
        "required": [
          "certified",
          "signer_name",
          "signed_date"
        ]
      },
      "evaluation_method": "Reviewed by agency staff. The reviewer records result (Approved or Rejected), result_bool and result_notes on the section payload.",
      "category": "core",
      "process_model_internal_reference_id": "sf299.certification",
      "response_data": {
        "type": "object",
        "description": "Shape of the agency review recorded on each payload for this section.",
        "properties": {
          "result": {
            "enum": [
              "Approved",
              "Rejected"
            ]
          },
          "result_bool": {
            "type": "boolean",
            "description": "true when approved, false when rejected; null until reviewed."
          },
          "result_notes": {
            "type": "string",
            "description": "Reviewer feedback shown to the applicant."
          }
        },
        "required": [
          "result",
          "result_bool"
        ]
      },
      "other": {
        "sf299_items": [
          "certification"
        ],
        "bpmn_task": "complete_sections"
      }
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

-- Keep the ID counters ahead of the fixed example IDs.
SELECT setval(pg_get_serial_sequence('public.legal_structure', 'id'), greatest(max(id), 1)) FROM public.legal_structure;
SELECT setval(pg_get_serial_sequence('public.process_model', 'id'), greatest(max(id), 1)) FROM public.process_model;
SELECT setval(pg_get_serial_sequence('public.decision_element', 'id'), greatest(max(id), 1)) FROM public.decision_element;

COMMIT;
