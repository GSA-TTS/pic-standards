# NEPA and Permitting Data and Technology Standard, Version 1.3 (release candidate)

> **Release candidate, in review.** This is the release candidate of version 1.3 of the standard. The current published version is 1.2, available on [permitting.innovation.gov](https://permitting.innovation.gov/resources/data-standard/). The 1.3 database schema is [`src/database/schema-v1.3.0.sql`](../src/database/schema-v1.3.0.sql), and [`src/database/schema-v1.2.0-to-1.3.0.sql`](../src/database/schema-v1.2.0-to-1.3.0.sql) upgrades a 1.2 database.

## Document Revision History

05/30/2025 – **Version 1.0** (Original release)

08/18/2025 – **Version 1.2** (Added provenance properties to all entities and other minor additions)

\[RELEASE CANDIDATE\] – **Version 1.3** (Added identifiers to all entities, new properties for process instances, process models, decision elements, decision payloads, and case events, milestones as Tier 1 case events with a milestone taxonomy, the Implementation Guide, and the Data Standards Annex with CE file format 1.3)

*See Changelog for full details.*

## NEPA and Permitting Data and Technology Standard

A foundational step in modernizing National Environmental Policy Act (NEPA) and permitting systems is to establish a government-wide data and technology standard for NEPA that provides agencies with a common digital language to facilitate interoperability and automatic data exchange among systems.

The Council on Environmental Quality (CEQ) is issuing this initial data and technology standard as part of the [Permitting Technology Action Plan](https://permitting.innovation.gov/resources/action-plan). CEQ will periodically update the data and technology standard and make it available on [permitting.innovation.gov](https://permitting.innovation.gov/). CEQ will notify agencies when updates are published.

### What is a data and technology standard?

A data and technology standard is a representation of knowledge within a particular domain (i.e., a field of knowledge such as environmental review) that defines concepts, categories, and relationships. In the context of NEPA and permitting, the data and technology standard organizes and standardizes various concepts, or “entities” (e.g., projects, processes, and documents) that go into or help define the NEPA or permit review, and how they relate to each other. By establishing a shared vocabulary and structure, a data and technology standard supports data interoperability and improves the ability of different systems and organizations to understand and use data.

### What is the purpose of this NEPA and Permitting Data and Technology Standard?

This data and technology standard outlines a recommended approach for agencies to use to structure system architecture and data in their software systems for managing environmental review processes conducted under NEPA, as well as other related permits and reviews. This data and technology standard provides a set of consistent definitions, formats, and protocols for agencies to use for the most common entities (e.g., projects, processes, documents) related to NEPA reviews and other reviews or permit processes. The goal of this data and technology standard is to improve efficiency, transparency, and integrity in the NEPA and permitting processes by facilitating data interoperability and enhancing decision-making.

### How should agencies implement this NEPA and Permitting Data and Technology Standard?

CEQ encourages agencies to implement this common data structure in the architecture of existing or new software systems. Agencies should do this by cross-walking the entities and properties in this data and technology standard with their current system architecture and identifying which concepts are included and which are not. CEQ is not requiring agencies to initiate new data requests or reporting. Agencies should implement the portions of this data and technology standard that are relevant to the types of reviews, permits, or actions that the agency typically conducts and the level of detail they require. In implementing this data and technology standard, agencies should maintain consistency with the requirements of Title II of the Evidence Act and the open standards listed in Office of Management and Budget memorandum [M-25-05](https://www.whitehouse.gov/wp-content/uploads/2025/01/M-25-05-Phase-2-Implementation-of-the-Foundations-for-Evidence-Based-Policymaking-Act-of-2018-Open-Government-Data-Access-and-Management-Guidance.pdf).

This data and technology standard may contain types of entities or specific details that are not directly applicable to certain agencies. This data and technology standard provides flexibility for agencies to use it for permits, authorizations, and reviews that typically occur in parallel with NEPA reviews, although the examples and descriptions provided primarily relate to NEPA processes. Subject to properly marked sensitive data received from applicants, agencies have discretion to determine which information about specific projects or processes to make available publicly, make available to artificial intelligence (AI), and which to make available to agencies they are collaborating with. Agencies should handle sensitive or otherwise protected data, such as Controlled Unclassified Information (CUI) and Personally Identifiable Information (PII), according to their policies and procedures.

This document should be used in combination with the technical resources made available on [GitHub](https://github.com/GSA-TTS/pic-standards), including various implementations of this data standard in common formats such as json and csv. For guidance to Federal agencies on implementation steps and timing, refer to CEQ’s [Permitting Technology Action Plan](https://permitting.innovation.gov/resources/action-plan).

### Implementation Guide

The Implementation Guide, published with the [technical resources on GitHub](../implementation-guide/), shows through worked examples how systems can exchange data using this data and technology standard. Each example is a complete scenario with data documents that validate against the standard’s JSON Schema, SQL that loads into a database built from the standard, and the application programming interface (API) calls between the systems. The systems in the examples are fictional. The examples are illustrations, not requirements; where an example goes beyond the standard, it says so.

The guide contains:

- **Core Concepts:** How the process model, decision elements, decision payloads, and case events fit together.

- **Example 1, Basic Exchange:** An applicant portal and an agency permitting system handle a right-of-way application: the agency publishes a process model, receives answers section by section, and reports back with case events.

- **Example 2, Identity and Collaboration:** The same exchange between systems that trust each other through user consent, including account linking, exchange messages, and messaging between the applicant and the agency.

- **Example 3, Case Management Engine:** An agency runs categorical exclusion reviews on the standard’s entities, extending them with roles, reviews, and end states.

The guide uses version 1.3 of this data and technology standard. The guide for version 1.2 remains available for systems that implement version 1.2. Guides for the standards for categorical exclusions and GIS screening catalogs are listed in the *Annex: Data Standards for NEPA-Supporting Data*.

### Integration and Relationships Among Entities

This data and technology standard outlines nine entities typically applicable to environmental review or permit processes and how they relate to one another – see below *Entity Relationship Diagram*. Additionally, the data and technology standard defines a set of properties associated with each entity.

Generally, a “Project” (e.g., construction of a bridge) involves one or more related “Process” (e.g., review under NEPA, construction permit, or interagency consultation). Each “Process” will involve multiple steps or “Case Events” that involve the creation or issuance of “Documents” (e.g., Notice of Intent (NOI)). A “Project” generally also has a relationship with one or more types of “GIS Data” that defines the project’s anticipated physical footprint and area(s) of analysis. In general, each entity supports nesting (e.g., an over-arching project that may have several sub-components) to accommodate the variety of ways agencies may track these concepts.

This data and technology standard establishes the relationships between each of these entities by using identifiers (IDs) and cross-references. In implementing these data and technology standards, agencies should adapt the nesting and cross-reference structure to the way that they typically classify these entities.

#### Entity Relationship Diagram

This diagram illustrates how the entities defined in this data and technology standard relate to one another in the context of software system architecture.

**Figure 1.** Entity Relationship Diagram

![Wiring diagram showing the connections and types of relationships between the conceptual entities in the data standard: Project, Process, Case Events, Documents, GIS Data, Outreach Events, Legal Structure, Process Model, and Decision Element.](images/data-standard-v1.3/figure-01-entity-relationships.png)

The types of relationships between entities can also be summarized as:

- **Project → Process:** One-to-many relationship.

- **Process → Documents:** One-to-many relationship.

- **Documents → Public Comments:** One-to-many relationship.

- **Process → Public Engagement Events:** One-to-many relationship.

- **Process → Case Events:** One-to-many relationship.

- **Project → Case Events:** One-to-many relationship (events about the project as a whole).

- **Decision Element → Case Events:** One-to-many relationship (events that complete or track a step in the process model).

- **Document → Decision Payload:** One-to-many relationship (a document that is evidence for a response).

- **Project, Process, Document, Case Event, Engagement Event, and Comment → GIS Data:** One-to-many relationship.

- **GIS Data → GIS Data Element:** One-to-many relationship.

- **Process Model → Process:** One-to-many relationship.

- **Process Model → Decision Elements:** One-to-many relationship.

- **Process → Decision Payload:** One-to-many relationship.

- **Decision Element → Decision Payload:** One-to-many relationship.

- **Legal Structure → Decision Element:** One-to-many relationship.

- **Legal Structure → Process Model:** One-to-many relationship.

- **Process → Project, Process, Document, Case Event, Engagement Event, and Comment → GIS Data:** One-to-many relationship.

- **GIS Data → GIS Data Element:** One-to-many relationship.

This diagram illustrates an example project-process-document structure. For more examples, see *Sample Project – Process – Document Relationships*.

**Figure 2.** Project – Process – Document Relationship Diagram

![Process diagram for a conceptual project with related NEPA and other permitting processes, and supporting documents related to each process. ](images/data-standard-v1.3/figure-02-project-process-document.png)

## Description of Entities and Their Properties

This data and technology standard contains 9 entities; beneath each entity is a list of properties. Agencies could generally determine which properties are required for a given entity - the asterisks (\*) below are suggestions for required properties. A property may also be “required” but only if applicable in a given situation or system. Note that all entities have a unique identification number property representing the record in a database as well as an identifier that can be shared across systems. All database IDs should be unique within the agency or component and entity; agencies should strongly consider using a universally unique ID ([UUID](https://pubs.opengroup.org/onlinepubs/9629399/apdxa.htm)). In some cases, it may be best practice to use an established standard-based ID, such as a [Document Object Identifier](https://www.doi.org/) for documents or datasets. CEQ’s recommended unique ID format for NEPA documents is represented as the “Federal Unique ID” listed under the “Process” entity. Other properties may vary in data type (e.g., paragraph text, alphanumeric, true or false) and length.

The properties below represent the minimum expected data fields (whether those fields are null or contain content); agencies are also free to add additional fields to share more data, such as “Other” or “Notes”, as well as more specific agency data if it adds context or improves communication and data sharing among systems. In this version of the data and technology standard, the allowed *values* of properties are rarely specified to allow maximum flexibility for agencies implementing this standard. The exception is milestones: Tier 1 case events use the milestone types and statuses listed in the milestone taxonomy (see Case Events). Future versions of this data and technology standard may include partial or complete standardization of values, depending on the entity and property.

Common to every entity, but not repeated in the list of properties for each entity below, is provenance data, which is intended for use when data is exchanged between systems by application programming interface (API) or another method.

Provenance data includes the following properties:

- **Data Record Version:** The version of the record, for tracking updates or changes to the data.

- **Data Source Agency:** The name of the agency or organization that provided the data.

- **Data Source System:** The system or database where the data originally came from.

- **Last Updated:** The date and time when the record was last updated.

- **Record Owner Agency:** The agency responsible for maintaining or “owning” this record.

- **Retrieved Timestamp:** The date and time when this record was retrieved from its source.

Beginning in version 1.3, every entity also has an Identifiers property:

- **Identifiers:** Other identifiers for the record, each issued by a named system, so that the record can be found by any of them rather than only by its database ID (e.g., an agency case number, a tracking number on a permitting dashboard, a Federal Register or EIS number, or the record’s ID in the system it came from). Each identifier names the system that issued it and its value, and may also give its type (e.g., case number, source record, document number), a label, the organization that assigned it, a link to the record, its status (active, superseded, or retired), and when it was assigned. A record lists the same system and value at most once.

The Identifiers property follows the approach of established standards such as HL7 FHIR. When a system copies a record from another system, it should list the record’s ID in the original system as an identifier, so that the copy can be traced to its source. Existing identifier properties, such as the Agency ID and Federal Unique ID of a process, remain; agencies should also list them as identifiers, so that records can be looked up the same way for every entity. See [Identifiers](identifiers.md) on GitHub for the full definition and examples.

### Entity 1: Project

A **Project** represents the agency’s activity or decision requiring initiation of a review or permit process. A project may have a relationship to multiple processes (i.e., NEPA review, permit application, or interagency consultation) which each contain information relevant to that specific NEPA or permit process (e.g., agency roles, milestones) – see *Entity 2: Process*.

**Properties:**

- **Project ID\*:** Unique identification number.[^1]

- **Parent Project ID:** Identification number of parent project, if applicable.

- **Project Title\*:** Descriptive name of the project.

- **Project** **Description\*:** Summary of the project’s goals and scope, which could include structured text required by the agencies for specific processes or remain at a high-level project description.

- **Project Sector\*:** High-level project category (e.g., energy, transportation, land management). Sector may be specific to the agency. There is currently no enumerated list to select from, although agencies may use lists such as the sectors for [FAST-41 covered projects](https://www.permitting.gov/projects/apply-now); this field can be considered a “tag” to aid organization.

- **Project** **Type\*:** A sub-type of project sector (e.g., pipeline, highway, habitat restoration), if applicable. There is currently no standard list to select from; this field can be considered a “tag” to aid organization.

- **Project Sponsor\*:** Name of responsible entity, organization, or person and contact card information. Value of this field could be “None – action is led by the lead agency”.

- **Lead Agency\*:** Federal agency that is undertaking the activity or responsible for the decision.

- **Participating Agencies:** Other agencies involved in the activity (distinct from agencies involved in the process; see below for more detail).

- **Location:** Geographic area, including relationship to GIS Object, optionally also stored as a simple property here (e.g., latitude / longitude coordinates of the centroid of the project footprint). Where location is more complex than a point or is multi-state or regional, could be a text response.

- **Funding Source(s) or other Project Reference:** Link to federal, state, local or other funding source(s) by reference (e.g., grant program, loan guarantee, appropriated funds).

- Properties aggregated from relationships (e.g., from processes):

  - **Start Date:** Initiation date for the related review or permit process (as defined by the agency and automatically pulled from related process status).

  - **Current** **Status:** Current phase (e.g., pre-application, in progress, paused, completed, cancelled) of the NEPA, permitting, or other authorization process (may be aggregated from related process status and related milestones or events).

### Entity 2: Process

A **Process** refers to the environmental review, permit, or authorization that an agency is conducting, issuing, or otherwise completing as part of the decision-making process. A process is associated with, or nested beneath, a project – see *Entity 1: Project*. A process will also have documents associated with and nested beneath it – see *Entity 3: Documents*. A type of process may have a defined model associated with it that defines the workflow steps of the process and any relevant decision criteria for the process that is available in a machine-readable format. In implementation, agencies should distinguish a specific “Process Instance” from a generic “Process Model” – see *Process Model* below.

**Properties of the Process Instance:**

- **Process ID\*:** Unique identification number for the process within a project.

- **Parent Process ID:** If applicable, reference to Process ID of parent process (for example, an earlier NEPA process that resulted in a programmatic analysis that the agency is tiering from for the new NEPA review).

- **Related Project ID\*:** Reference to Project ID of parent project (see *Entity 1 – Project*).

- **Process Title:** Descriptive name of the process (e.g., “Big Sky Solar Right-of-Way EA”).

- **Agency ID:** Process-specific ID assigned by agency, if assigned.

- **Federal Unique ID:** Unique identification number

- **Process** **Type\*:** Level of NEPA review or other permit or authorization (for reference see [Federal Environmental Review and Authorization Inventory](https://www.permits.performance.gov/tools/federal-environmental-review-and-authorization-inventory)).

- **Process Status\*:** Indicates status of process (planned, pre-application, in progress, paused, completed, cancelled).

- **Process Stage:** Current stage of process, may be derived from the last case event with this Process ID.

- **Process Description:** Optional description of the process (distinct from project description).

- **Purpose and Need:** Optional purpose and need of the process.

- **Start Date:** Initiation date (may be aggregated from a related case event for the process, as defined by the agency); may be split into target date/actual date/original target date fields, although these are best stored in Case Events (see *Entity 6: Case Events*).

- **Completion Date:** Conclusion date (may be aggregated from a related case event for the process, as defined by the agency); may be split into target date/actual date/original target date fields, although these are best stored in Case Events (see *Entity 6: Case Events*).

- **Process** **Outcome:** Result, if applicable (e.g., Record of Decision (ROD), permit issuance).

- **Public Comment Period:** Start and end dates of time frame for public input.

- **Lead Agency\*:** Federal or other agency that is responsible for conducting, supervising, or facilitating this process.

- **Joint Lead Agency:** If applicable.

- **Cooperating Agencies:** Cooperating agencies.

- **Participating** **Agencies:** Other involved agencies.

- **Process Code:** Stores a code identifying the process instance, e.g., the categorical exclusion code pursuant to which the determination was made.

**Process Model:**

A process model is the “template” for a specific process, such as how an agency prepares an environmental impact statement (EIS). In the data model it refers to a coded representation of this generic process, ideally in a machine-readable format such as business process model notation ([BPMN](https://www.bpmn.org/)), and/or screening criteria that define when or if a process is relevant to a project. Agencies may not yet have process models developed in a machine-readable format; however, agencies can develop process models to represent the existing or future process by which an agency conducts a NEPA or permit review process. Process models contain decision elements (i.e., criteria for either starting the process or advancing/finishing decision trees within the process) and a provision for data to be exchanged at certain steps in the process to support automated pre-screening or use of decision support tools.

**Properties of the Process Model:**

- **Process Model ID\*:** Unique identifier for the process model.

- **Title\*:** Name of process model.

- **Description\*:** Plain language description of the process model.

- **Model Code:** A stable code for the process model that does not change between databases (e.g., “sf299” or “ce-screening”). Other systems should use it, rather than the Process Model ID, to refer to the model.

- **Model Kind:** What kind of process the model describes and who drives it (e.g., screening, application, agency review, manual, or a process run in another system).

- **Model Version:** The version of the model, as its publisher numbers it. This is distinct from Data Record Version, which is the version of the record.

- **Effective Date:** The date this version of the model takes effect.

- **Agency\*:** Agency responsible for carrying out this process.

- **BPMN Model:** If applicable or available, a BPMN representation of the process model.

- **Legal Structure ID:** Reference to ID of the legal structure that defines the business rules for the overall process (see *Entity 9: Legal Structure*).

- **Screening Description\*:** Plain language description of the screening criteria that would lead to starting the process for an individual project.

- **DMN Model:** If applicable or available, a top-level Decision Model Notation representation of the inputs and outputs of the process.

- **Decision Elements\*:** An array of objects that describe conditions (or criteria) for starting a process or resolving a decision tree within a process, including GIS screening.

  - **Decision Element ID\*:** Unique identifier for the decision element.

  - **Legal Reference:** If applicable, citation for the legal structure related to the specific criteria; this may be the ID of a Legal Structure entity (see *Entity 9: Legal Structure*).

  - **Title:** Name of decision element.

  - **Sort Order:** Position of the element among the elements of its process model (or of its parent element), lowest first.

  - **Required:** Whether the element must be completed before the process can move on.

  - **Element Type:** What kind of step the element is (e.g., form, screening, checklist, document, review, system). This is distinct from Category, which describes the element’s legal role.

  - **Description\*:** Plain language description of the condition.

  - **Category:** An option to specify the category of the decision element, for example to distinguish threshold-based conditions (i.e., acreage limitations) from other types of conditions (i.e., extraordinary circumstances). The category describes the element’s legal role (e.g., limitation, condition, core criterion, extraordinary circumstance); see Element Type for what kind of step it is.

  - **Process Model Reference:** An option to specify where in the process model this decision element is used (if there are many steps or decision trees). This should be a stable code that does not change between databases, such as the ID of the matching task in the BPMN model.

  - **Measure:** If applicable, a description of the type of thing being measured in the condition (e.g., threshold of contamination).

  - **Threshold:** Numeric value of the triggering measure (if applicable).

  - **Spatial Indicator\*:** Identifies whether the condition is a spatial relationship.

  - **Intersect:** Identifies whether the spatial relationship is a simple intersection (e.g., floodplain).

  - **Spatial Reference:** A container for reference to the screening criteria (e.g., API call for wetland data).

  - **Form Text:** Text data to display on a screening form for a user to input data.

  - **Form Response:** A description of the type of response expected on the form (e.g., text, select from list, number).

  - **Evaluation Method\*:** A description of how the response is matched against the condition and what the results could be, shared as free text or Decision Model Notation formulation.

  - **Expected Evaluation Data:** A JSON specification of the expected format of the evaluation payload.

  - **Response Data:** A JSON specification of the expected format of the response payload.

**Process Model Decision Elements and Decision Payload:**

The process model and its decision elements form the template and logic structure of how a specific project moves through the process. The elements specify what information needs to be collected to complete the process. This could include simple yes/no questions as well as more complex requirements such as a Purpose and Need statement. The data from a specific project and the evaluation response is contained in a payload, which primarily has a relationship with a specific Process Instance.

**Properties of the Decision Payload:**

- **Decision Payload:** An array of data elements that deliver responses to and/or results of the evaluation criteria above.

  - **Decision Payload ID\*:** Unique identifier for the decision payload.

  - **Decision Element ID\*:** Reference to Decision Element ID for the relevant decision element.

  - **Related Process ID:** Reference to Process ID for related process (if applicable).

  - **Related Project ID:** Reference to Project ID for related project that the data is associated with.

  - **Data Description\*:** Text of the data about the project in response to the evaluation condition.

  - **Data Annotation:** Additional context for the data payload.

  - **Response\*:** Text description of the response from the evaluation mechanism (returned by an evaluation system; not included in submission).

  - **Status:** Status of the response (e.g., draft, submitted, complete, returned, accepted).

  - **Completed At:** When the response was completed or submitted.

  - **Respondent:** Who provided the response: a person, system, or agency.

  - **Response Basis:** How the response was made (e.g., stated by a person, derived by a system such as a GIS screening, suggested by AI, or provided by a reviewer).

  - **Related Document ID:** Reference to Document ID of a document that is evidence for the response, if applicable.

  - **Supersedes Payload ID:** When a response is revised, reference to the earlier payload that this one replaces. The earlier payload is kept and marked as no longer current.

  - **Is Current:** Whether this is the current version of the response; false for a payload that a later payload has replaced.

A reviewer’s decision on a response should be recorded as a Case Event that references the decision element (see *Entity 6: Case Events*), rather than by changing the payload.

### Entity 3: Documents

**Documents** are created during the environmental review, permit, or authorization process. A document will have a relationship with a process – see *Entity 2: Process*. Agencies may track official records only (e.g., a record of environmental consideration or EIS) or use this data structure to track any documents associated with a process (e.g., supporting documents that were created as part of the environmental review).

The data object for the document includes metadata that identifies the document and its context and a container for summary information from the contents of the document that lays out, at a minimum, the table of contents (or heading structure) of the document - see *Document Structures*.

Documents are also likely to have many GIS objects associated with them that provide information on the physical footprint of the project or the analysis conducted. In published documents these GIS objects are typically flattened to images but could be represented as data that is stored along with a published document for future reuse – see *Entity 7: GIS Data*. The document entity is flexible enough to accommodate datasets or other types of content if agencies choose to track these in NEPA or permitting systems.

**Properties:**

- **Document ID\*:** Unique identification number for the document.

- **Related Process ID\*:** Reference to Process ID of parent process for the document.

- **Related Case Event ID\*:** Reference to Case Event ID of event in the process that the document is related to, if applicable.

- **Related Document ID:** If applicable, any related documents (for example, an EIS might reference the NOI here).

- **Document** **Type\*:** For example, NOI, EIS, supplemental EIS, programmatic EIS, ROD, environmental assessment, finding of no significant impact, categorical exclusion determination, other documentation or memorandum to file, etc. Documents may include working documents, drafts, etc. if agencies choose to record these as well.

- **Title\*:** Document title.

- **Volume Title:** Volume title (e.g., Appendix).

- **Document Revision:** Indicates which revision of the document (e.g., first revised Draft EIS).

- **Supplement Number:** If the document is a supplement to another document, this indicates the sequence number of the supplement.

- **Publish** **Date:** Publication or submission date.

- **Prepared By\*:** Responsible entity.

- **Contributing Agencies:** Identifies agencies that contributed to preparation or review of the document.

- **Status:** Document production phase.

- **Public Access:** Disclosable or non-disclosable.

- **URL:** Online link if available.

- **Related Document IDs:** Unique identification number for related document(s).

- **Document Files:** Optionally include actual document files in a JSON file or another container.

### Entity 4: Comments

**Comments** include feedback submitted by individuals or organizations. A comment has a relationship with a document that the individual or organization is providing feedback on as part of a specific environmental review or permit process. This data structure for comments is meant to accommodate both the entire original communication from a commenter and any extracted specific comments; if applicable, this may be supported by nesting comments using parent/child relationships. Agencies that manually organize and review comments could implement this data structure manually. Alternatively, agencies could incorporate this data structure into automated comment processing systems. This data structure may also be used to track grouped comments with a single reply or other aggregation of comments that the agency conducts.

**Properties:**

- **Comment ID\*:** Unique identification number.

- **Commenter Name\*:** Individual or organization.

- **Organization:** Optional organization field.

- **Category:** Optional category to organize types of comments or to tag comments based on the topics addressed in the comment.

- **Content\*:** Text of the comment.

- **Date Submitted\*:** Submission date.

- **Related Document ID\*:** Reference to Document ID of the document to which the comment is related.

- **Related Process ID:** Reference to Process ID of the process (or processes) to which the comment is related.

- **Method of Submission\*:** Online, email, mail, in-person.

- **Document location reference:** If applicable, the part of the document being referenced by the comment.

- **Agency Response:** Formal reply, if applicable.

- **Public Access:** Public or internal to agency.

### Entity 5: Public Engagement Events

Opportunities for interaction in the environmental review or process, including consultation. This entity is meant to be distinct from case events, which are specific points in time when something has happened; it should document windows for involvement such as public meetings, consultations, etc. This entity is designed to be flexible and may not be applicable to all processes or agencies.

**Properties:**

- **Event ID\*:** Unique identification number.

- **Type\*:** Public meeting, notice, solicitation.

- **Date\*:** Event date and time, to include start and end dates if applicable.

- **Location:** Physical, virtual, hybrid. (Note that this may also be encoded as a relationship with a GIS object).

- **Related Process ID\*:** Reference to Process ID of the associated process(es) for this event.

- **Related Document IDs:** Reference to Document ID of the documents released or referenced for this event.

- **Attendance:** Participant count.

### Entity 6: Case Events

A **case event** represents a milestone or step within the environmental review or permit process and is typically tracked in a case management system or other system for task management or a reporting dashboard. A case event will have a relationship to a specific process – see *Entity 2: Process*.

**Milestones.** Milestones are Tier 1 case events. They are the significant events in a process that agencies use for interagency reporting, schedules, and performance measures, such as receipt of a complete application, publication of a notice of intent, or issuance of a decision. This data and technology standard does not define a separate milestone entity. Lower tiers record more detailed process events (Tier 2) and tasks (Tier 3), usually under the milestone they support. The tiers follow the Federal Permitting Dashboard's hierarchy: a Dashboard project corresponds to a Project, a Dashboard action to a Process, and a Dashboard milestone to a Tier 1 case event.

For a milestone:

- **Event Type** is a milestone type from the milestone taxonomy, a standard, machine-readable list of milestone types with stable identifiers, names, and definitions. Equivalent milestones use the same type whatever the authorization: for example, receipt of an initial application is `application_received` for any permit. The taxonomy is versioned separately from this data and technology standard, so types can be added without a new version of the standard. Where no standard type fits, an agency may use its own type in the form `x-<agency>:<code>`.

- **Status** is one of planned, in progress, paused, completed, cancelled, or not applicable.

- **Baseline Date** and **Target Date** record the schedule, and **Event Date** records the actual date once the milestone is completed. When the schedule changes, the agency updates the Target Date and keeps the Baseline Date.

- **Public Access** is set separately. Being a milestone does not make an event public.

See the [milestone taxonomy](../src/milestone-taxonomy/) on GitHub for the list of types, how to record planned, revised, and completed milestones, and a crosswalk from the Federal Permitting Dashboard's milestone types.

**Properties:**

- **Case Event ID\*:** Unique identification number for the case event, assigned by the system.

- **Related Process ID\*:** Reference to Process ID of the associated environmental review or permit process for this event.

- **Related Project ID:** Reference to Project ID of the project the event belongs to. Use it for events about the project as a whole; events about one process also reference the process.

- **Parent Case Event ID:** If applicable, reference to the parent ID of the case event. For example, the milestone a task belongs to, or the message a reply answers.

- **Related Document ID:** Reference to Document ID of the document related to the event.

- **Event Name:** Name of event, if applicable.

- **Event Date\*:** When the event happened, or, for an event not yet completed, when it is currently expected to happen. For a completed milestone, the actual date. Systems should use this, not Last Updated, to order events.

- **Baseline Date:** For a planned event or milestone, the first target date set for it. It does not change when the schedule changes.

- **Target Date:** For a planned event or milestone, the current target date. It is updated when the schedule changes and kept once the event is completed.

- **Event Description:** Description of event.

- **Source:** Link to information about the event. To name the system the record came from, use Data Source System.

- **Event Type\*:** Event class. For a milestone (Tier 1), a milestone type from the milestone taxonomy (e.g., `application_complete`, `eis_noi_published`, `authorization_decision`) or an agency type. For other events, the agency's or system's own codes (e.g., scoping complete, message, task).

- **Public Access:** Indicates whether events can be displayed publicly. (Binary Yes/No).

- **Tier:** Event hierarchy. Tier 1 events are milestones (e.g., publication of the NOI). Tier 2 events are more detailed process events (e.g., scoping complete), and Tier 3 events are tasks (e.g., task assigned to Jane Doe).

- **Status:** Planned, in progress, paused, completed, cancelled, or not applicable. Milestones use only these values; other events should.

- **Outcome:** Result or action taken. For some milestone types, the taxonomy lists the values to use (e.g., approved, approved with conditions, or denied for an authorization decision).

- **Assigned Personnel:** Responsible individuals or agencies.

- **Actor:** Who or what performed the action the event records (a person, system, or agency). This is distinct from Assigned Personnel, who are responsible for it.

- **Actor Type:** What kind of actor performed the action (e.g., person, system, agency, applicant).

- **Following Segment:** Name of segment following this event (e.g., if this is "start of scoping" the next segment is "scoping").

- **Related Engagement Events:** Related engagement event if applicable.

- **Related Decision Element ID:** Reference to the Decision Element (process model step) that the event completes or tracks, if applicable.

- **Response Required:** For an event that is a message or request, whether the recipient is expected to respond. The reply is recorded as a case event whose parent is the message.

- **From Party:** For a message or request, the party it is from (e.g., applicant, lead agency, cooperating agency, or an agency name).

- **To Party:** For a message or request, the party it is addressed to, in the same terms as From Party.

### Entity 7: GIS Data

A container for location-based information, ranging from simple points to complex polygons, as well as maps and “collapsed” geospatial information. These data and technology standards are a layer on top of existing standards (e.g., FGDC, ISO); GIS data stored in the containers specified below should comply with relevant laws and standards (e.g., the Geospatial Data Act of 2018)[^2]. For example, GIS data elements may have to comply with the controlled vocabulary and data and technology standard promulgated through DCAT-US 3.0 for describing geospatial datasets, including coordinate reference systems and geometry. There are three components of the GIS data container:

1.  **Metadata:** Properties that encode relationships and high-level context for the GIS object.

2.  **Map Container:** A container or section for a reference to or file containing a map image.

3.  **Data Container:** A container or section for references to or files/code containing geospatial data itself (e.g., x-y coordinates, GeoJSONs, shape files).

**Uses of GIS Data Layers in NEPA or Permit Processes:**

1.  **Project GIS Data:** Project-specific layers (e.g., project boundaries, analysis areas).

2.  **Analysis GIS Data:** Data layers used for conducting impact analysis (e.g., habitat, wetlands inventory), including data stored or retrieved from outside the agency.

3.  **Base Map Data:** Foundational layers (e.g., streets, elevation, zoning, utilities, and water resources (including wells)).

**Properties:**

- **GIS ID\*:** Unique identification number of the GIS data.

- **Related Entity ID\*:** Reference to the ID of the entity that the GIS object is related to (e.g., project, process, document).

- **Description\*:** Where applicable, a description of the data.

- **Extent\*:** Where applicable, the extent of the data.

- **Date of Creation\*:** Where applicable, when the data was retrieved.

- **Last Updated\*:** Where applicable, when the data was finalized.

- **Source\*:** Origin of data.

- **Creator\*:** Organization or individual.

- **Contact Information:** Contact card for creator.

- **Other:** Additional data from agencies.

- **Container Inventory:** Inventory of map image container and GIS data container, which may include a list of:

  - **Format:** GeoJSON, KML, GML, GeoTIFF, and other examples.

  - **Access Method:** URL, API, direct upload.

  - **Coordinate System:** Spatial reference system.

  - **Bounding Box:** Geographic extent.

  - **Purpose:** Bespoke, analysis, or base map.

  - **Reference to Database:** Whether this object references an identified GIS analysis in an official inventory.

  - **Access Information:** Instructions for access to data.

### Entity 8: User Role

Defines stakeholders interacting with the NEPA or permit technology system. A user role may have connections to the responsibilities outlined in a process model, such as an applicant for a permit or a reviewer for a document. This is distinct from any “contact card” entities, specific users, etc. User role is a general class of entity that may play a role in processes, but this entity should not be considered a substitute for authentication, access, and secure data practices within systems. Agencies are expected to implement user roles such that they are compatible with overall system architecture rather than follow this data specification exactly.

**Properties:**

- **User Role ID\*:** Unique identification number for the user role.

- **Name\*:** Title of the role (e.g., Agency Staff, Agency Reviewer, Public Commenter, Decision Maker).

- **Description:** Responsibilities and access rights.

- **Permissions:** System access levels.

- **Affiliation:** Organization or group.

- **Public:** Role is member of the broader class of public user/stakeholders.

### Entity 9: Legal Structure – Law, Regulation, Policy, or Business Rules

Legal, policy, or process data guiding the process, including thresholds and conditions for level of reviews or other decision criteria.

**Properties:**

- **Legal Structure ID\*:** Unique identification number for the business rule.

- **Title\*:** Official name.

- **Citation\*:** Legal reference.

- **Description:** Summary and relevance.

- **Text Content:** Full text or excerpt.

- **Issuing Authority:** Government body.

- **Effective Date:** Implementation date.

- **Compliance Requirements:** Procedural mandates.

## Document Structures

Documents prepared as part of NEPA processes should append supplemental data that captures data elements related to the process (e.g., identifying other permit processes and applicable comment periods) as well as a summary of the structure of the document, including a table of contents and, where possible, short descriptions of the text found in each section. This document structure summary should capture sub-headings in areas such as alternatives, affected environment, and environmental consequences, but this level of detail is not necessary throughout the document.

Related data elements appended to the document should include at a minimum: Project, Process, high-level Case Events (e.g., milestones for NOI, Notice of Availability of EIS), and GIS data associated with the document, including project location. The complexity of the document structure metadata provided may vary based on the complexity of the NEPA review.

## Sample Project – Process – Document Relationships

The diagrams below illustrate potential arrangements of projects, processes, and documents. Agencies should feel free to nest projects and processes as appropriate for their systems and practices. The processes below are examples to demonstrate relationships and not an exhaustive list of all processes that might be required for a project.

**Figure 3.** Example 1 of Project – Process – Document Relationships

![Process diagram for an example transmission line parent project with related right of way authorization project and associated processes for NEPA, NHPA, ESA, and documents corresponding to each process. ](images/data-standard-v1.3/figure-03-example-1.png)

**Figure 4.** Example 2 of Project – Process – Document Relationships

![Process diagram for an example transmission line project with two related parent processes for a license and right of way authorization. Each parent process is connected to the NEPA, NHPA, and ESA processes and related documents for each process.](images/data-standard-v1.3/figure-04-example-2.png)

**Figure 5.** Example 3 of Project – Process – Document Relationships

![Process diagram for an example Clean Water Act Section 404 permit with three related processes for pre-screening, a categorical exclusion determination, and a permit issuance, and related documents for each process. ](images/data-standard-v1.3/figure-05-example-3.png)

**Figure 6.** Example 4 of Project – Process – Document Relationships

![Process diagram for an example dredging operation with three related processes for a categorical exclusion determination, a Clean Water Act Section 404 permit and a Rivers and Harbors Act Section 10 permit, and documents linked to each process.](images/data-standard-v1.3/figure-06-example-4.png)

**Figure 7.** Example 5 of Project – Process – Document Relationships

![Process diagram for an example financial assistance action with two related processes for pre-screening and a categorical exclusion determination, and documents linked to each process.](images/data-standard-v1.3/figure-07-example-5.png)

**Figure 8.** Example 6 of Project – Process – Document Relationships

![Process diagram for an example farm storage facility parent project with a related financial assistance action and two processes for pre-screening and a categorical exclusion determination, and documents linked to each process.](images/data-standard-v1.3/figure-08-example-6.png)

**Figure 9.** Example 7 of Project – Process – Document Relationships

![Process diagram for an example farm storage facility project with a related financial assistance parent process and two processes for pre-screening and a categorical exclusion determination, and documents linked to each process.](images/data-standard-v1.3/figure-09-example-7.png)

**Figure 10.** Example 8 of Project – Process – Document Relationships

![Process diagram for an example agency grant action with a related financial assistance project and two processes for pre-screening and a categorical exclusion determination, and documents linked to each process.](images/data-standard-v1.3/figure-10-example-8.png)

## Annex: Data Standards for NEPA-Supporting Data

Beginning with version 1.3, this data and technology standard includes an annex of data standards for data that supports NEPA reviews but is outside the nine entities above. Each annex standard defines how agencies publish one kind of supporting data as structured, machine-readable data, so that tools can use it without custom conversion. The annex standards are part of version 1.3 of this data and technology standard. Their JSON Schemas, database files, examples, and guides are in the [Data Standards Annex](../src/data-standards-annex/) of the technical resources on GitHub.

Like the core standard, the annex standards support screening and decision-making. They do not make legal determinations or replace agency judgment.

### Annex A: Categorical Exclusions Catalog

Agencies establish categorical exclusions (CEs) in their NEPA procedures, but the text of CEs, the conditions on their use, and the extraordinary circumstances that apply to them are usually published only in documents. The Categorical Exclusions Catalog standard defines how an agency publishes its CEs as structured data. A machine-readable CE file informs the CE Explorer application, which gathers agencies’ CE files so that users can search and compare CEs across agencies, and any other tool that ingests machine-readable CEs, such as screening tools, case management systems, and tools that help prepare CE documentation.

The standard lets an agency:

- Publish a versioned, complete inventory of its CEs.

- Record CEs adopted from other agencies and trace each one to the originating CE.

- Show where each CE comes from, as the agency reports it: the agency’s own procedures, a statute, or adoption from another agency.

- Keep the core text of each CE separate from its presentation, conditions, and extraordinary circumstances.

- Record the status, identifiers, and source references for each record.

Each agency publishes its catalog as one file. The file names the agency, its legal reference, the release, and what the catalog covers. It lists the agency’s core exclusions, with their titles and grouping for readers, their conditions, and the extraordinary circumstances that apply to them, and it lists the CEs the agency has adopted and the CE each was adopted from. Each record can cite the document, and the part of the document, that supports it. Each CE file states the version of the CE file format it follows; version 1.3 of this standard uses CE file format version 1.3, which adds optional agency tags. Files in earlier CE file format versions remain valid. See the [Categorical Exclusions Catalog standard](../src/data-standards-annex/ce-schema/nepa_ce_catalog_standard.md) on GitHub for the full definition.

Guides:

- [Guide to updating CE data files](../src/data-standards-annex/ce-schema/guides/ce-data-file-update-guide.md): how to add and change CEs, adoptions, conditions, and extraordinary circumstances in an agency’s data file, and how to check the file before publishing it.

- [Guide to hosting CE data files](../src/data-standards-annex/ce-schema/guides/ce-file-hosting-guide.md): how to host an agency’s data file so that CE Explorer can download it.

### Annex B: GIS Screening Catalog

Many NEPA and permitting processes begin by screening a project’s location against geospatial data, for example to find whether a project is in or near a wetland, a floodplain, critical habitat, or an ozone nonattainment area. The GIS Screening Catalog standard takes a modular approach to this screening. A catalog is a container for a set of geospatial data used in simple, intersect-based screening, together with the context for each result: what it means, under agency policy, for a project to be in or near each area, and, optionally, template text for a document that the result triggers. Agencies, regions, field offices, and others can build general catalogs or custom catalogs for their programs, and screening tools can load one or several catalogs to link GIS data to that context.

The standard lets agencies:

- Maintain a shared library of authoritative GIS data layers, classified by resource area (e.g., wetlands, cultural resources) for discovery and reuse.

- Attach policy statements that explain what a screening result means, under what authority, which outcome it produces, and which optional next step follows.

- Map screening outcomes to document text, such as the extraordinary circumstances section of a CE record.

- List data layers that are not yet ready for screening, and documented data needs, without treating them as negative results.

- Record screening results in a consistent form for review.

A catalog registry lists the catalogs that a tool can load, each with its own version and steward. A data layer can belong to more than one catalog, but each policy statement belongs to exactly one, so loading one catalog does not bring in another catalog’s policy assumptions. A missing dataset or failed query is never reported as a negative finding, and screening results do not replace expert review, field validation, or consultation. See the [GIS Screening Catalog standard](../src/data-standards-annex/geospatial-schema/nepa_gis_catalog_standard.md) on GitHub for the full definition.

Guides:

- [Categorical exclusion language from screening results](../src/data-standards-annex/geospatial-schema/guides/ce-document-text/README.md): turning yes/no answers from a screening tool such as NEPAssist into the extraordinary circumstances section of a CE record.

- [Polygon screening](../src/data-standards-annex/geospatial-schema/guides/polygon-screening/README.md): screening a drawn project footprint against map services, including buffers and failed queries, and filling in a screening report.

## Changelog

This section summarizes the changes made to the NEPA and Permitting Data and Technology Standard in each published version.

### Version 1.0 to 1.1:

Added SQL database files to toolkit in GitHub, but did not change any entities or properties in data standard structure.

### Version 1.1 to 1.2:

**Added new provenance properties to all entities:**

- Data record version: The version of the record, for tracking updates or changes to the data.

- Data source agency: The name of the agency or organization that provided the data.

- Data source system: The system or database where the data originally came from.

- Last updated: The date and time when the record was last updated.

- Record owner agency: The agency responsible for maintaining or “owning” this record.

- Retrieved timestamp: The date and time when this record was retrieved from its source.

**Added other new properties to specific entities:**

- Process Instance entity:

  - Process Code: Stores a code identifying the process instance.

- Process Model Decision Element entity:

  - Expected Evaluation Data: Stores expected evaluation information in JSON format.

  - Response Data: Stores response data in JSON format.

- Document entity:

  - Document Files: Stores files related to the document in JSON format.

### Version 1.2 to 1.3 (Release Candidate):

**Added a new Identifiers property to all entities:**

- Identifiers: Other identifiers for the record, each issued by a named system (e.g., an agency case number, or the record’s ID in another system), so that the record can be found by any of them.

**Added other new properties to specific entities:**

- Process Instance entity:

  - Process Title: Descriptive name of the process.

- Process Model entity:

  - Model Code: A stable code for the model that does not change between databases.

  - Model Kind: What kind of process the model describes and who drives it.

  - Model Version: The version of the model, as its publisher numbers it.

  - Effective Date: The date this version of the model takes effect.

- Process Model Decision Element entity:

  - Sort Order: Position of the element within its process model.

  - Required: Whether the element must be completed before the process can move on.

  - Element Type: What kind of step the element is.

- Decision Payload entity:

  - Status and Completed At: The status of the response and when it was completed.

  - Respondent and Response Basis: Who provided the response, and how it was made.

  - Related Document ID: A document that is evidence for the response.

  - Supersedes Payload ID and Is Current: The history of a revised response.

- Case Event entity:

  - Related Project ID: The project an event belongs to.

  - Actor and Actor Type: Who or what performed the action.

  - Related Decision Element ID: The process model step an event completes or tracks.

  - Response Required, From Party, and To Party: Messages and requests between parties.

  - Baseline Date and Target Date: The first and current target dates of a planned event or milestone.

All new properties are optional. Data that conforms to version 1.2 also conforms to version 1.3, except that Tier 1 case events must now use a milestone type and a milestone status (see below). Milestone types and statuses are lowercase and case-sensitive, so a version 1.2 Tier 1 event with a type such as `NOI` or a status such as `Completed` must be mapped to the taxonomy (`eis_noi_published`, `completed`). The sample data validator checks this; the JSON Schema and the database do not.

**Defined milestones as Tier 1 case events:**

- Case Event entity: Tier 1 case events are milestones, so the standard covers milestones without a separate entity. The Tier, Event Type, Status, and Event Date properties now say how milestones use them.

- Added a milestone taxonomy, versioned separately from this standard, with standard milestone types for Event Type, a JSON Schema for it, and a crosswalk from the Federal Permitting Dashboard's milestone types.

**Changed the meaning of existing properties:**

- Case Event entity: Event Date was the date and time of the event. For an event not yet completed, it now holds when the event is expected to happen, so a system that reads version 1.3 data as version 1.2 could take a planned date for an actual one. Check Status before treating Event Date as the actual date.

- Decision Payload entity: the true or false result (`result_bool` in the database) meant whether a response was included in the payload. It now means whether the response meets the element’s criteria.

**Clarified the descriptions of existing properties:**

- Case Event entity: Parent Case Event ID, Source, Tier, Event Type, and Status (with its values).

- Process Model Decision Element entity: Category and Process Model Reference.

- Decision Payload entity: a reviewer’s decision is recorded as a case event rather than by changing the payload.

**Added new sections:**

- Implementation Guide: worked examples of systems exchanging data using the standard.

- Annex: Data Standards for NEPA-Supporting Data, with standards for a Categorical Exclusions Catalog and a GIS Screening Catalog, and guides for each. The Categorical Exclusions Catalog uses CE file format 1.3, which adds optional agency tags; files in CE file formats 1.0 to 1.2 stay valid. It also describes how to record a CE whose basis, as the agency’s sources identify it, is a statute.

**Changed the toolkit on GitHub:**

- Added a database script that upgrades a version 1.2 database to version 1.3.

- The sample data validator also checks that milestones use a milestone type and a milestone status.

- The JSON Schema is now generated from the reference database, and rejects tables and properties that are not in the standard.

- Corrected the name of the Comment entity’s Public Access property in the version 1.2 database files, with a script to correct existing databases.

[^1]: Identification numbers (IDs) may be numeric or alphanumeric and should be unique within the organization; for global uniqueness, a UUID format is recommended.

[^2]: Also see Office of Management and Budget memorandum M-25-05 on *Phase 2: Implementation of the Foundations for Evidence-Based Policymaking Act of 2018: Open Government Data Access and Management Guidance.* Available at: <https://whitehouse.gov/wp-content/uploads/2025/01/M-25-05-Phase-2-Implementation-of-the-Foundations-for-Evidence-Based-Policymaking-Act-of-2018-Open-Government-Data-Access-and-Management-Guidance.pdf>
