/**
 * Draft for version 1.3: the identifiers column. Checks the JSON Schema for an
 * identifier list and, with PostgreSQL, the 1.2 to 1.3 migration: every table
 * gets the column, the database check agrees with the schema, and records can
 * be found by any of their identifiers.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const src = path.join(__dirname, '..', 'src');
const schema = JSON.parse(fs.readFileSync(path.join(src, 'jsonschema', 'identifiers.schema.json'), 'utf8'));
const TABLES = [
  'project', 'process_instance', 'document', 'comment', 'engagement', 'case_event', 'gis_data',
  'gis_data_element', 'decision_element', 'process_model', 'process_decision_payload', 'legal_structure', 'user_role'
];

const caseNumber = { system: 'https://permits.example.gov/cases', value: 'ROW-2026-0117', type: 'case_number', label: 'Agency case number' };
const valid = {
  'an empty list': [],
  null: null,
  'a single identifier': [{ system: 'urn:example:dashboard', value: '4411' }],
  'several identifiers with every field': [
    { ...caseNumber, assigner: 'Example Land Agency', url: 'https://permits.example.gov/cases/ROW-2026-0117', status: 'active', assigned_at: '2026-02-12T17:05:00Z' },
    { system: 'https://portal.example', value: '2001', type: 'source_record', entity: 'project' },
    { system: 'https://permits.example.gov/cases', value: 'ROW-2025-0990', type: 'case_number', status: 'superseded' }
  ]
};
const invalid = {
  'a value that is not a list': { system: 'x', value: '1' },
  'an entry without a value': [{ system: 'x' }],
  'an entry without a system': [{ value: '1' }],
  'an empty value': [{ system: 'x', value: '' }],
  'a numeric value': [{ system: 'x', value: 1 }],
  'an unknown key': [{ system: 'x', value: '1', note: 'extra' }],
  'an unknown status': [{ system: 'x', value: '1', status: 'deleted' }]
};

describe('identifiers JSON Schema', () => {
  const ajv = new Ajv({ strict: true, allErrors: true });
  addFormats(ajv);
  const validate = ajv.compile(schema);

  test.each(Object.entries(valid))('accepts %s', (_label, value) => {
    validate(value);
    expect(validate.errors).toBeNull();
  });

  test.each(Object.entries(invalid))('rejects %s', (_label, value) => {
    expect(validate(value)).toBe(false);
  });
});

const adminUrl = process.env.PIC_TEST_DATABASE_URL;
const describeWithDatabase = adminUrl ? describe : describe.skip;

describeWithDatabase('1.2 to 1.3 migration', () => {
  let db;
  const sql = file => fs.readFileSync(path.join(src, 'database', file), 'utf8');

  beforeAll(async () => {
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query('DROP DATABASE IF EXISTS pic_test_identifiers');
    await admin.query('CREATE DATABASE pic_test_identifiers');
    await admin.end();
    const url = new URL(adminUrl);
    url.pathname = '/pic_test_identifiers';
    db = new Client({ connectionString: url.toString() });
    await db.connect();
    await db.query(sql('schema-v1.2.0.sql'));
    await db.query(sql('seed-v1.2.0.sql'));
    await db.query(sql('schema-v1.2.0-to-1.3.0.sql'));
    await db.query(sql('schema-v1.2.0-to-1.3.0.sql')); // a second run must be harmless
  });

  afterAll(() => db && db.end());

  test('every table gets an identifiers column with a check and an index', async () => {
    const { rows } = await db.query(`
      SELECT c.table_name,
             c.data_type,
             EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conname = c.table_name || '_identifiers_valid') AS checked,
             EXISTS (SELECT 1 FROM pg_indexes i WHERE i.indexname = 'idx_' || c.table_name || '_identifiers') AS indexed
      FROM information_schema.columns c
      WHERE c.table_schema = 'public' AND c.column_name = 'identifiers'
      ORDER BY c.table_name`);
    expect(rows).toEqual([...TABLES].sort().map(table => ({ table_name: table, data_type: 'jsonb', checked: true, indexed: true })));
  });

  test('process_instance gets an optional title column', async () => {
    const { rows } = await db.query(`
      SELECT data_type, is_nullable, col_description('public.process_instance'::regclass, ordinal_position) AS comment
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'process_instance' AND column_name = 'title'`);
    expect(rows).toEqual([{ data_type: 'text', is_nullable: 'YES', comment: expect.stringMatching(/name of the process/) }]);
    await db.query("UPDATE public.process_instance SET title = 'Example EA' WHERE id = 1");
  });

  test('case_event gets project, actor, decision element and message columns', async () => {
    const { rows } = await db.query(`
      SELECT column_name, data_type, is_nullable,
             col_description('public.case_event'::regclass, ordinal_position) IS NOT NULL AS commented
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'case_event'
        AND column_name IN ('parent_project_id', 'actor', 'actor_type', 'related_decision_element_id',
                            'response_required', 'from_party', 'to_party')
      ORDER BY column_name`);
    const col = (column_name, data_type) => ({ column_name, data_type, is_nullable: 'YES', commented: true });
    expect(rows).toEqual([
      col('actor', 'text'),
      col('actor_type', 'text'),
      col('from_party', 'text'),
      col('parent_project_id', 'bigint'),
      col('related_decision_element_id', 'bigint'),
      col('response_required', 'boolean'),
      col('to_party', 'text'),
    ]);
  });

  test('the new case_event references point at project and decision_element', async () => {
    const { rows } = await db.query(`
      SELECT conname, confrelid::regclass::text AS target, confdeltype
      FROM pg_constraint
      WHERE conrelid = 'public.case_event'::regclass
        AND conname IN ('case_event_parent_project_id_fkey', 'case_event_related_decision_element_id_fkey')
      ORDER BY conname`);
    expect(rows).toEqual([
      { conname: 'case_event_parent_project_id_fkey', target: 'project', confdeltype: 'n' },
      { conname: 'case_event_related_decision_element_id_fkey', target: 'decision_element', confdeltype: 'n' },
    ]);
    await expect(
      db.query('INSERT INTO public.case_event (parent_project_id) VALUES (999999)')
    ).rejects.toThrow('case_event_parent_project_id_fkey');
  });

  test('a message and its reply can be recorded and the open ones found', async () => {
    const { rows: [{ id: project }] } = await db.query('SELECT id FROM public.project ORDER BY id LIMIT 1');
    const { rows: [{ id: ask }] } = await db.query(
      `INSERT INTO public.case_event (parent_project_id, type, actor, actor_type, from_party, to_party, response_required, status, datetime)
       VALUES ($1, 'message', 'reviewer-17', 'person', 'lead agency', 'applicant', true, 'pending', now()) RETURNING id`, [project]);
    const open = async () => (await db.query(
      `SELECT m.id FROM public.case_event m
       WHERE m.parent_project_id = $1 AND m.response_required
         AND NOT EXISTS (SELECT 1 FROM public.case_event r WHERE r.parent_event_id = m.id)`, [project])).rows.map(r => Number(r.id));
    expect(await open()).toEqual([Number(ask)]);
    await db.query(
      `INSERT INTO public.case_event (parent_project_id, parent_event_id, type, from_party, to_party, status, datetime)
       VALUES ($1, $2, 'message', 'applicant', 'lead agency', 'completed', now())`, [project, ask]);
    expect(await open()).toEqual([]);
  });

  test('existing case_event descriptions are clarified', async () => {
    const { rows } = await db.query(`
      SELECT column_name, col_description('public.case_event'::regclass, ordinal_position) AS comment
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'case_event'
        AND column_name IN ('datetime', 'source', 'status', 'type', 'tier', 'parent_event_id')`);
    const comment = Object.fromEntries(rows.map(r => [r.column_name, r.comment]));
    expect(comment.datetime).toMatch(/not last_updated/);
    expect(comment.source).toMatch(/data_source_system/);
    expect(comment.status).toMatch(/planned, in progress, paused, completed, cancelled or not applicable/);
    expect(comment.type).toMatch(/milestone taxonomy/);
    expect(comment.tier).toMatch(/Tier 1 events are milestones/);
    expect(comment.parent_event_id).toMatch(/reply answers/);
  });

  test('case_event gets baseline and target dates for milestones', async () => {
    expect(await columnsOf('case_event', ['baseline_date', 'target_date'])).toEqual(byName([['baseline_date', 'date'], ['target_date', 'date']]));
  });

  const columnsOf = async (table, names) => (await db.query(`
      SELECT column_name, data_type, is_nullable,
             col_description(('public.' || table_name)::regclass, ordinal_position) IS NOT NULL AS commented
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1 AND column_name = ANY($2)
      ORDER BY column_name`, [table, names])).rows;
  const optional = ([column_name, data_type]) => ({ column_name, data_type, is_nullable: 'YES', commented: true });
  const byName = cols => cols.sort((a, b) => a[0].localeCompare(b[0])).map(optional);

  test.each([
    ['process_model', [['model_code', 'text'], ['model_kind', 'text'], ['model_version', 'text'], ['effective_date', 'date']]],
    ['decision_element', [['sort_order', 'integer'], ['required', 'boolean'], ['element_type', 'text']]],
    ['process_decision_payload', [
      ['status', 'text'], ['completed_at', 'timestamp with time zone'], ['respondent', 'text'], ['response_basis', 'text'],
      ['related_document_id', 'bigint'], ['supersedes_payload_id', 'bigint'], ['is_current', 'boolean'],
    ]],
  ])('%s gets its new optional columns', async (table, cols) => {
    expect(await columnsOf(table, cols.map(c => c[0]))).toEqual(byName(cols));
  });

  test('payload evidence and history references point at document and payload', async () => {
    const { rows } = await db.query(`
      SELECT conname, confrelid::regclass::text AS target, confdeltype
      FROM pg_constraint
      WHERE conrelid = 'public.process_decision_payload'::regclass
        AND conname IN ('process_decision_payload_related_document_id_fkey', 'process_decision_payload_supersedes_payload_id_fkey')
      ORDER BY conname`);
    expect(rows).toEqual([
      { conname: 'process_decision_payload_related_document_id_fkey', target: 'document', confdeltype: 'n' },
      { conname: 'process_decision_payload_supersedes_payload_id_fkey', target: 'process_decision_payload', confdeltype: 'n' },
    ]);
  });

  test('existing payloads are current, and a revision supersedes the earlier answer', async () => {
    const { rows: before } = await db.query('SELECT DISTINCT is_current FROM public.process_decision_payload');
    expect(before).toEqual([{ is_current: true }]);
    const { rows: [first] } = await db.query(
      `INSERT INTO public.process_decision_payload (status, respondent, response_basis, evaluation_data)
       VALUES ('submitted', 'applicant-1', 'attestation', '{"acres": 10}') RETURNING id`);
    await db.query('BEGIN');
    await db.query('UPDATE public.process_decision_payload SET is_current = false WHERE id = $1', [first.id]);
    await db.query(
      `INSERT INTO public.process_decision_payload (status, respondent, response_basis, evaluation_data, supersedes_payload_id)
       VALUES ('submitted', 'applicant-1', 'attestation', '{"acres": 12}', $1)`, [first.id]);
    await db.query('COMMIT');
    const { rows } = await db.query(
      `SELECT evaluation_data->>'acres' AS acres, is_current FROM public.process_decision_payload
       WHERE id = $1 OR supersedes_payload_id = $1 ORDER BY id`, [first.id]);
    expect(rows).toEqual([{ acres: '10', is_current: false }, { acres: '12', is_current: true }]);
  });

  test('unclear model, element and payload descriptions are rewritten', async () => {
    const comment = async (table, column) => (await db.query(`
      SELECT col_description(('public.' || $1)::regclass, ordinal_position) AS c
      FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`, [table, column])).rows[0].c;
    expect(await comment('decision_element', 'form_data')).toMatch(/JSON Schema/);
    expect(await comment('decision_element', 'expected_evaluation_data')).toMatch(/evaluation_data/);
    expect(await comment('decision_element', 'category')).toMatch(/element_type/);
    expect(await comment('decision_element', 'process_model_internal_reference_id')).toMatch(/Stable code/);
    expect(await comment('process_decision_payload', 'result_bool')).toMatch(/meets the element's criteria/);
    expect(await comment('process_decision_payload', 'result')).toMatch(/case_event/);
    const evaluation = await comment('process_decision_payload', 'evaluation_data');
    expect(evaluation).not.toEqual(await comment('process_decision_payload', 'data_description'));
    expect(await comment('process_decision_payload', 'response')).not.toEqual(await comment('process_decision_payload', 'result'));
  });

  test('existing rows get an empty list', async () => {
    const { rows } = await db.query("SELECT DISTINCT identifiers FROM public.project");
    expect(rows).toEqual([{ identifiers: [] }]);
  });

  test.each(Object.entries(valid))('the database accepts %s, as the schema does', async (_label, value) => {
    await db.query('UPDATE public.project SET identifiers = $1::jsonb WHERE id = 1', [JSON.stringify(value)]);
  });

  test.each(Object.entries(invalid))('the database rejects %s, as the schema does', async (_label, value) => {
    await expect(
      db.query('UPDATE public.project SET identifiers = $1::jsonb WHERE id = 1', [JSON.stringify(value)])
    ).rejects.toThrow('project_identifiers_valid');
  });

  test('the same system and value cannot appear twice in one record', async () => {
    await expect(
      db.query('UPDATE public.project SET identifiers = $1::jsonb WHERE id = 1', [JSON.stringify([caseNumber, { ...caseNumber, label: 'again' }])])
    ).rejects.toThrow('project_identifiers_valid');
  });

  test('a record can be found by any of its identifiers', async () => {
    await db.query('UPDATE public.process_instance SET identifiers = $1::jsonb WHERE id = 1', [JSON.stringify(valid['several identifiers with every field'])]);
    const find = async (system, value) =>
      (await db.query('SELECT id FROM public.process_instance WHERE identifiers @> $1::jsonb', [JSON.stringify([{ system, value }])])).rows.map(r => Number(r.id));
    expect(await find('https://permits.example.gov/cases', 'ROW-2026-0117')).toEqual([1]);
    expect(await find('https://portal.example', '2001')).toEqual([1]);
    expect(await find('https://permits.example.gov/cases', 'ROW-1999-0001')).toEqual([]);
  });
});
