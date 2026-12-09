alter table "public"."case_event" add column "data_record_version" text;

alter table "public"."case_event" add column "data_source_agency" text;

alter table "public"."case_event" add column "data_source_system" text;

alter table "public"."case_event" add column "last_updated" timestamp with time zone;

alter table "public"."case_event" add column "record_owner_agency" text;

alter table "public"."case_event" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."comment" add column "data_record_version" text;

alter table "public"."comment" add column "data_source_agency" text;

alter table "public"."comment" add column "data_source_system" text;

alter table "public"."comment" add column "last_updated" timestamp with time zone;

alter table "public"."comment" add column "record_owner_agency" text;

alter table "public"."comment" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."decision_element" add column "data_record_version" text;

alter table "public"."decision_element" add column "data_source_agency" text;

alter table "public"."decision_element" add column "data_source_system" text;

alter table "public"."decision_element" add column "expected_evaluation_data" jsonb;

alter table "public"."decision_element" add column "last_updated" timestamp with time zone;

alter table "public"."decision_element" add column "record_owner_agency" text;

alter table "public"."decision_element" add column "response_data" jsonb;

alter table "public"."decision_element" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."document" add column "data_record_version" text;

alter table "public"."document" add column "data_source_agency" text;

alter table "public"."document" add column "data_source_system" text;

alter table "public"."document" add column "document_files" jsonb;

alter table "public"."document" add column "last_updated" timestamp with time zone;

alter table "public"."document" add column "record_owner_agency" text;

alter table "public"."document" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."document" alter column "document_summary" set data type jsonb using "document_summary"::jsonb;

alter table "public"."document" alter column "document_toc" set data type jsonb using "document_toc"::jsonb;

alter table "public"."engagement" add column "data_record_version" text;

alter table "public"."engagement" add column "data_source_agency" text;

alter table "public"."engagement" add column "data_source_system" text;

alter table "public"."engagement" add column "last_updated" timestamp with time zone;

alter table "public"."engagement" add column "record_owner_agency" text;

alter table "public"."engagement" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."gis_data" add column "data_record_version" text;

alter table "public"."gis_data" add column "data_source_agency" text;

alter table "public"."gis_data" add column "data_source_system" text;

alter table "public"."gis_data" add column "last_updated" timestamp with time zone;

alter table "public"."gis_data" add column "record_owner_agency" text;

alter table "public"."gis_data" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."gis_data_element" add column "data_record_version" text;

alter table "public"."gis_data_element" add column "data_source_agency" text;

alter table "public"."gis_data_element" add column "data_source_system" text;

alter table "public"."gis_data_element" add column "last_updated" timestamp with time zone;

alter table "public"."gis_data_element" add column "record_owner_agency" text;

alter table "public"."gis_data_element" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."legal_structure" add column "data_record_version" text;

alter table "public"."legal_structure" add column "data_source_agency" text;

alter table "public"."legal_structure" add column "data_source_system" text;

alter table "public"."legal_structure" add column "last_updated" timestamp with time zone;

alter table "public"."legal_structure" add column "record_owner_agency" text;

alter table "public"."legal_structure" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."process_decision_payload" add column "data_record_version" text;

alter table "public"."process_decision_payload" add column "data_source_agency" text;

alter table "public"."process_decision_payload" add column "data_source_system" text;

alter table "public"."process_decision_payload" add column "last_updated" timestamp with time zone;

alter table "public"."process_decision_payload" add column "record_owner_agency" text;

alter table "public"."process_decision_payload" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."process_decision_payload" alter column "result_data" set data type jsonb using "result_data"::jsonb;

alter table "public"."process_instance" add column "data_record_version" text;

alter table "public"."process_instance" add column "data_source_agency" text;

alter table "public"."process_instance" add column "data_source_system" text;

alter table "public"."process_instance" add column "last_updated" timestamp with time zone;

alter table "public"."process_instance" add column "process_code" text;

alter table "public"."process_instance" add column "record_owner_agency" text;

alter table "public"."process_instance" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."process_model" add column "data_record_version" text;

alter table "public"."process_model" add column "data_source_agency" text;

alter table "public"."process_model" add column "data_source_system" text;

alter table "public"."process_model" add column "last_updated" timestamp with time zone;

alter table "public"."process_model" add column "record_owner_agency" text;

alter table "public"."process_model" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."project" add column "data_record_version" text;

alter table "public"."project" add column "data_source_agency" text;

alter table "public"."project" add column "data_source_system" text;

alter table "public"."project" add column "last_updated" timestamp with time zone;

alter table "public"."project" add column "record_owner_agency" text;

alter table "public"."project" add column "retrieved_timestamp" timestamp with time zone;

alter table "public"."user_role" add column "data_record_version" text;

alter table "public"."user_role" add column "data_source_agency" text;

alter table "public"."user_role" add column "data_source_system" text;

alter table "public"."user_role" add column "last_updated" timestamp with time zone;

alter table "public"."user_role" add column "record_owner_agency" text;

alter table "public"."user_role" add column "retrieved_timestamp" timestamp with time zone;



alter table "public"."comment" rename column "public_acess" to "public_access";

comment on column "public"."comment"."public_access" is 'Whether comment should be viewed by public';

-- Column comments for the columns added above, matching schema-v1.2.0.sql.

comment on column public.case_event.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.case_event.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.case_event.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.case_event.data_record_version is 'This is the version of this data record.';
comment on column public.case_event.last_updated is 'This is the last update of the data record in the system.';
comment on column public.case_event.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.comment.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.comment.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.comment.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.comment.data_record_version is 'This is the version of this data record.';
comment on column public.comment.last_updated is 'This is the last update of the data record in the system.';
comment on column public.comment.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.decision_element.response_data is 'This jsonb field should contain the structure of data that will be returned by the logic engine - for example, if the response will be a json object containing a series of boolean yes/no indicators, this should specify the schema. ';
comment on column public.decision_element.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.decision_element.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.decision_element.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.decision_element.data_record_version is 'This is the version of this data record.';
comment on column public.decision_element.last_updated is 'This is the last update of the data record in the system.';
comment on column public.decision_element.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.document.document_files is 'This jsonb field should contain any document files if applicable; this is an optional way of storing or transmitting files and is not necessary as this is primarily a data record for metadata about the document rather than the document itself. ';
comment on column public.document.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.document.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.document.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.document.data_record_version is 'This is the version of this data record.';
comment on column public.document.last_updated is 'This is the last update of the data record in the system.';
comment on column public.document.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.engagement.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.engagement.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.engagement.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.engagement.data_record_version is 'This is the version of this data record.';
comment on column public.engagement.last_updated is 'This is the last update of the data record in the system.';
comment on column public.engagement.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.gis_data.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.gis_data.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.gis_data.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.gis_data.data_record_version is 'This is the version of this data record.';
comment on column public.gis_data.last_updated is 'This is the last update of the data record in the system.';
comment on column public.gis_data.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.gis_data_element.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.gis_data_element.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.gis_data_element.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.gis_data_element.data_record_version is 'This is the version of this data record.';
comment on column public.gis_data_element.last_updated is 'This is the last update of the data record in the system.';
comment on column public.gis_data_element.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.legal_structure.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.legal_structure.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.legal_structure.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.legal_structure.data_record_version is 'This is the version of this data record.';
comment on column public.legal_structure.last_updated is 'This is the last update of the data record in the system.';
comment on column public.legal_structure.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.process_decision_payload.data_annotation is 'Additional field for annotation related to payload';
comment on column public.process_decision_payload.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.process_decision_payload.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.process_decision_payload.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.process_decision_payload.data_record_version is 'This is the version of this data record.';
comment on column public.process_decision_payload.last_updated is 'This is the last update of the data record in the system.';
comment on column public.process_decision_payload.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.process_instance.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.process_instance.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.process_instance.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.process_instance.data_record_version is 'This is the version of this data record.';
comment on column public.process_instance.last_updated is 'This is the last update of the data record in the system.';
comment on column public.process_instance.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.process_instance.process_code is 'This is an optional field that can annotate the process instance with an agency''s internal reference for coding, such as a CE code.  ';
comment on column public.process_model.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.process_model.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.process_model.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.process_model.data_record_version is 'This is the version of this data record.';
comment on column public.process_model.last_updated is 'This is the last update of the data record in the system.';
comment on column public.process_model.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.project.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.project.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.project.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.project.data_record_version is 'This is the version of this data record.';
comment on column public.project.last_updated is 'This is the last update of the data record in the system.';
comment on column public.project.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
comment on column public.user_role.record_owner_agency is 'This is the owner of the original data, generally the authoritative data source.';
comment on column public.user_role.data_source_agency is 'This is the agency from which this data record was sent or retrieved or in which it is stored, which may be different than the record owner.';
comment on column public.user_role.data_source_system is 'This is the system from which this data record was sent or retrieved or in which it is stored.';
comment on column public.user_role.data_record_version is 'This is the version of this data record.';
comment on column public.user_role.last_updated is 'This is the last update of the data record in the system.';
comment on column public.user_role.retrieved_timestamp is 'This is the timestamp of a retrieval or transmission (e.g. responding to an API call).';
