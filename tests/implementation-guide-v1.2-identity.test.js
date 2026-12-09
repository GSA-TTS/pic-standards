/**
 * ARCHIVED GUIDE FOR VERSION 1.2: tests implementation-guide-v1.2/ against the
 * 1.2 standard only. The current guide's tests are the files without -v1.2.
 *
 * Checks the implementation guide's Example 2 (identity, consent and live
 * collaboration): the descriptor and every message validate against their
 * schemas, bundles use the standard's tables and columns, the examples tell one
 * consistent story, and (with PostgreSQL) extension.sql and policies.sql behave
 * as the walkthrough says.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Client } = require('pg');
const Ajv2020 = require('ajv/dist/2020');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { files } = require('../scripts/sync-supabase');

const guideDir = path.join(__dirname, '..', 'implementation-guide-v1.2');
const dir = path.join(guideDir, '02-identity-and-collaboration');
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const example = name => readJson(path.join(dir, 'examples', name));
const exampleNames = fs.readdirSync(path.join(dir, 'examples')).filter(name => name.endsWith('.json'));
const messageNames = exampleNames.filter(name => /^\d\d-/.test(name));
const model = readJson(path.join(guideDir, '01-basic-exchange', 'model.json'));

function compileGuideSchema(name) {
  const ajv = new Ajv2020({ strict: true, allErrors: true });
  addFormats(ajv);
  return ajv.compile(readJson(path.join(dir, 'schemas', name)));
}

// Bundle rows use the standard's columns and types, but new rows have no id or
// created_at yet, so required columns are relaxed.
function compileBundleRows() {
  const schema = readJson(files.jsonSchema);
  for (const definition of Object.values(schema.definitions)) delete definition.required;
  const ajv = new Ajv({ strict: true, allErrors: true });
  addFormats(ajv);
  return ajv.compile(schema);
}

const errors = validator => (validator.errors || []).map(e => `${e.instancePath} ${e.message}`);

describe('Example 2: schemas and examples', () => {
  const validateEnvelope = compileGuideSchema('exchange-envelope.schema.json');
  const validateDescriptor = compileGuideSchema('exchange-descriptor.schema.json');
  const validateBundle = compileBundleRows();

  test('the descriptor validates and offers the Example 1 model', () => {
    const descriptor = example('descriptor.json');
    validateDescriptor(descriptor);
    expect(errors(validateDescriptor)).toEqual([]);
    expect(descriptor.process_models).toContainEqual({
      model_key: model.process_model[0].other.model_key,
      model_version: model.process_model[0].other.model_version
    });
  });

  test.each(messageNames)('%s validates, and its bundle uses the standard tables', name => {
    const message = example(name);
    validateEnvelope(message);
    expect(errors(validateEnvelope)).toEqual([]);
    const bundle = message.payload?.bundle || message.bundle;
    if (bundle) {
      validateBundle(bundle);
      expect(errors(validateBundle)).toEqual([]);
    }
  });

  test('the linking proof key is the SHA-256 of the verifier', () => {
    const authorize = example('link-authorize-request.json').query;
    const token = example('link-token-request.json');
    expect(crypto.createHash('sha256').update(token.code_verifier).digest('base64url')).toBe(authorize.code_challenge);
    expect(authorize.code_challenge_method).toBe('S256');
    expect(token.redirect_uri).toBe(authorize.redirect_uri);
  });

  test('every message uses the granted link, has a unique ID, and every reply answers a message', () => {
    const grant = example('link-token-response.json').grant_id;
    const envelopes = messageNames.map(example).filter(m => m.message_id);
    const sent = new Set(envelopes.map(m => m.message_id));
    expect(sent.size).toBe(envelopes.length);
    for (const message of envelopes) expect(message.grant_id).toBe(grant);
    for (const reply of messageNames.map(example).filter(m => m.in_reply_to)) expect(sent.has(reply.in_reply_to)).toBe(true);
  });

  test('a patch carries exactly the one field it names', () => {
    for (const name of ['06-patch.json', '07-patch-retry.json']) {
      const [row] = example(name).payload.bundle.process_decision_payload;
      expect(Object.keys(row.evaluation_data)).toEqual([row.other.patch.field]);
    }
  });

  test('the conflict reply reports the version the agency notified', () => {
    const notified = example('05-notify-field.json').payload.bundle.process_decision_payload[0].other.fields.width_feet;
    const conflict = example('06-patch-conflict-reply.json').conflict;
    expect(conflict.current_version).toBe(notified.version);
    expect(example('06-patch.json').payload.bundle.process_decision_payload[0].other.patch.expected_version).toBeLessThan(
      conflict.current_version
    );
    expect(example('07-patch-retry.json').payload.bundle.process_decision_payload[0].other.patch.expected_version).toBe(
      conflict.current_version
    );
  });

  test('the status map covers every stage Example 1 uses', () => {
    const map = example('descriptor.json').status_map;
    for (const stage of ['draft', 'submitted', 'in_review', 'returned', 'approved']) expect(map[stage]).toBeDefined();
  });

  test('no account identifier crosses between the systems', () => {
    for (const name of messageNames) {
      const text = JSON.stringify(example(name));
      expect(text).not.toMatch(/person_id|user_id|"subject"|agency-person/);
    }
  });
});

const adminUrl = process.env.PIC_TEST_DATABASE_URL;
const describeWithDatabase = adminUrl ? describe : describe.skip;

describeWithDatabase('Example 2 in PostgreSQL', () => {
  const GRANT = '5b0f6f0a-2d7c-4c8e-9a51-0e7e3c1d9b42';
  const PORTAL = 'applicant-portal.example';
  const AGENCY = 'agency-permitting-system.example';
  let db;

  const sql = file => fs.readFileSync(file, 'utf8');
  const asPerson = async (person, query, params) => {
    await db.query('BEGIN');
    try {
      await db.query('SET LOCAL ROLE nepa_api');
      await db.query("SELECT set_config('app.person_id', $1, true)", [person]);
      const result = await db.query(query, params);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }
  };
  const saveField = (person, field, value, expected, via) =>
    asPerson(person, 'SELECT exchange.save_field(9103, $1, $2::jsonb, $3, $4, $5) AS r', [
      field,
      JSON.stringify(value),
      expected,
      person,
      via
    ]).then(result => result.rows[0].r);

  beforeAll(async () => {
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query('DROP DATABASE IF EXISTS pic_guide12_identity');
    await admin.query('CREATE DATABASE pic_guide12_identity');
    await admin.end();
    const url = new URL(adminUrl);
    url.pathname = '/pic_guide12_identity';
    db = new Client({ connectionString: url.toString() });
    await db.connect();
    await db.query(sql(path.join(__dirname, '..', 'src', 'database', 'schema-v1.2.0.sql')));
    await db.query(sql(path.join(guideDir, '01-basic-exchange', 'model.sql')));
    for (let run = 0; run < 2; run++) {
      // Both files must be safe to run more than once.
      await db.query(sql(path.join(dir, 'extension.sql')));
      await db.query(sql(path.join(dir, 'policies.sql')));
    }
    await db.query(`
      INSERT INTO public.project (id, title) VALUES (8001, 'Mesa Valley water pipeline'), (8002, 'Another application');
      INSERT INTO public.process_instance (id, parent_project_id, process_model, stage)
        VALUES (9001, 8001, 101, 'returned'), (9002, 8002, 101, 'submitted');
      INSERT INTO public.document (id, parent_process_id, title, public_access)
        VALUES (8501, 9001, 'Biological survey', false), (8601, 9002, 'Private survey of another application', false);
      INSERT INTO public.gis_data (id, parent_project_id, description) VALUES (8401, 8001, 'Route'), (8402, 8002, 'Another route');
      INSERT INTO public.process_decision_payload (id, process_decision_element, process, project, evaluation_data, result, result_bool)
        VALUES (9103, 1013, 9001, 8001, '{}', 'Rejected', false), (9203, 1013, 9002, 8002, '{}', NULL, NULL);
      INSERT INTO exchange.member (person_id, role) VALUES ('agency-person-17', 'applicant'), ('agency-reviewer-3', 'reviewer');
      INSERT INTO exchange.grant (id, peer_system, scope, person_id) VALUES ('${GRANT}', '${PORTAL}', 'delegated', 'agency-person-17');
      INSERT INTO exchange.project_link (grant_id, source_project_id, target_project_id, target_process_id, collaboration)
        VALUES ('${GRANT}', 2001, 8001, 9001, true);
    `);
  });

  afterAll(() => db && db.end());

  test('an applicant sees only applications linked to their grant; a reviewer sees all', async () => {
    const mine = await asPerson('agency-person-17', 'SELECT id FROM public.process_decision_payload ORDER BY id');
    const all = await asPerson('agency-reviewer-3', 'SELECT id FROM public.process_decision_payload ORDER BY id');
    expect(mine.rows.map(r => Number(r.id))).toEqual([9103]);
    expect(all.rows.map(r => Number(r.id))).toEqual([9103, 9203]);
  });

  test('the field versions follow the walkthrough, including the conflict', async () => {
    expect(await saveField('agency-person-17', 'width_feet', 50, 0, PORTAL)).toMatchObject({ status: 'accepted', version: 1 });
    expect(await saveField('agency-person-17', 'width_feet', 35, 1, AGENCY)).toMatchObject({ status: 'accepted', version: 2 });
    const conflict = await saveField('agency-person-17', 'width_feet', 30, 1, PORTAL);
    expect(conflict).toMatchObject({
      status: 'conflict',
      conflict: { field: 'width_feet', current_value: 35, current_version: 2, via: AGENCY }
    });
    expect(await saveField('agency-person-17', 'width_feet', 30, 2, PORTAL)).toMatchObject({ status: 'accepted', version: 3 });

    const { rows } = await db.query('SELECT evaluation_data, result, result_bool FROM public.process_decision_payload WHERE id = 9103');
    expect(rows[0]).toEqual({ evaluation_data: { width_feet: 30 }, result: null, result_bool: null });
    const history = await db.query('SELECT version, via FROM exchange.field_history ORDER BY id');
    expect(history.rows).toEqual([
      { version: 1, via: PORTAL },
      { version: 2, via: AGENCY },
      { version: 3, via: PORTAL }
    ]);
  });

  test('each accepted change queued one notify with only the changed field', async () => {
    const { rows } = await db.query("SELECT peer_system, envelope FROM exchange.outbox ORDER BY id LIMIT 3");
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.peer_system).toBe(PORTAL);
      const [payload] = row.envelope.bundle.process_decision_payload;
      expect(Object.keys(payload.evaluation_data)).toEqual(['width_feet']);
      expect(payload.other.fields.width_feet.version).toBeGreaterThan(0);
    }
  });

  test('clearing a field notifies the other system with an explicit null', async () => {
    expect(await saveField('agency-person-17', 'width_feet', null, 3, AGENCY)).toMatchObject({ status: 'accepted', version: 4 });
    const { rows } = await db.query('SELECT envelope FROM exchange.outbox ORDER BY id DESC LIMIT 1');
    const [payload] = rows[0].envelope.bundle.process_decision_payload;
    expect(payload.evaluation_data).toEqual({ width_feet: null });
    expect(payload.other.fields.width_feet.version).toBe(4);
  });

  test('a conflict on a cleared field still reports current_value, as the envelope schema requires', async () => {
    const result = await saveField('agency-person-17', 'width_feet', 30, 3, PORTAL);
    expect(result.status).toBe('conflict');
    expect(result.conflict).toMatchObject({ current_value: null, current_version: 4 });
    const validateEnvelope = compileGuideSchema('exchange-envelope.schema.json');
    validateEnvelope({ in_reply_to: '0d6c1b7e-4f3a-4c2b-8e9d-000000000099', ...result });
    expect(errors(validateEnvelope)).toEqual([]);
  });

  test('an applicant cannot see or change another application\'s project, documents or locations', async () => {
    const person = 'agency-person-17';
    const ids = async query => (await asPerson(person, query)).rows.map(r => Number(r.id));
    expect(await ids('SELECT id FROM public.project ORDER BY id')).toEqual([8001]);
    expect(await ids('SELECT id FROM public.document ORDER BY id')).toEqual([8501]);
    expect(await ids('SELECT id FROM public.gis_data ORDER BY id')).toEqual([8401]);
    for (const [table, id, column] of [['project', 8002, 'description'], ['document', 8601, 'notes'], ['gis_data', 8402, 'notes']]) {
      const updated = await asPerson(person, `UPDATE public.${table} SET ${column} = 'changed' WHERE id = ${id}`);
      expect({ table, updated: updated.rowCount }).toEqual({ table, updated: 0 });
    }
    await expect(
      asPerson(person, "INSERT INTO public.document (parent_process_id, title) VALUES (9002, 'Planted file')")
    ).rejects.toThrow('row-level security');
  });

  test('an applicant cannot insert a section that is already reviewed', async () => {
    await expect(
      asPerson(
        'agency-person-17',
        "INSERT INTO public.process_decision_payload (process, project, process_decision_element, result, result_bool) VALUES (9001, 8001, 1013, 'Approved', true)"
      )
    ).rejects.toThrow('Only a reviewer');
    const plain = await asPerson(
      'agency-person-17',
      "INSERT INTO public.process_decision_payload (process, project, process_decision_element, evaluation_data) VALUES (9001, 8001, 1014, '{}')"
    );
    expect(plain.rowCount).toBe(1);
  });

  test('an applicant can submit but cannot approve or close their own case', async () => {
    const person = 'agency-person-17';
    await expect(
      asPerson(person, "UPDATE public.process_instance SET stage = 'approved', status = 'completed', outcome = 'Approved' WHERE id = 9001")
    ).rejects.toThrow('can only submit');
    await expect(
      asPerson(person, "UPDATE public.process_instance SET stage = 'submitted', status = 'underway', outcome = 'Approved' WHERE id = 9001")
    ).rejects.toThrow('can only submit');
    await expect(
      asPerson(person, "INSERT INTO public.case_event (parent_process_id, type, name) VALUES (9001, 'application_approved', 'Approved')")
    ).rejects.toThrow('Only the agency');
    await expect(
      asPerson(person, "INSERT INTO public.process_instance (parent_project_id, process_model, stage) VALUES (8001, 101, 'approved')")
    ).rejects.toThrow('Only the agency');
    const submitted = await asPerson(person, "UPDATE public.process_instance SET stage = 'submitted', status = 'underway' WHERE id = 9001");
    expect(submitted.rowCount).toBe(1);
    const message = await asPerson(
      person,
      "INSERT INTO public.case_event (parent_process_id, type, name, status) VALUES (9001, 'message', 'Question', 'completed')"
    );
    expect(message.rowCount).toBe(1);
  });

  test('a deactivated member loses access even with a live grant', async () => {
    const visible = () => asPerson('agency-person-17', 'SELECT id FROM public.process_decision_payload').then(r => r.rows.length);
    expect(await visible()).toBeGreaterThan(0);
    await db.query("UPDATE exchange.member SET active = false WHERE person_id = 'agency-person-17'");
    expect(await visible()).toBe(0);
    await db.query("UPDATE exchange.member SET active = true WHERE person_id = 'agency-person-17'");
  });

  test('only a reviewer can record a review', async () => {
    await expect(
      asPerson('agency-person-17', "UPDATE public.process_decision_payload SET result = 'Approved', result_bool = true WHERE id = 9103")
    ).rejects.toThrow('Only a reviewer');
    await asPerson('agency-reviewer-3', "UPDATE public.process_decision_payload SET result = 'Approved', result_bool = true WHERE id = 9103");
    const { rows } = await db.query('SELECT result FROM public.process_decision_payload WHERE id = 9103');
    expect(rows[0].result).toBe('Approved');
  });

  test('a repeated message gets the stored reply and changes nothing', async () => {
    const id = '0d6c1b7e-4f3a-4c2b-8e9d-000000000002';
    const first = await db.query('SELECT exchange.receive($1, $2, $3) AS r', [id, GRANT, 'write']);
    expect(first.rows[0].r).toBeNull();
    await db.query(`UPDATE exchange.inbox SET response = '{"in_reply_to": "${id}", "status": "accepted"}' WHERE message_id = $1`, [id]);
    const again = await db.query('SELECT exchange.receive($1, $2, $3) AS r', [id, GRANT, 'write']);
    expect(again.rows[0].r).toEqual({ in_reply_to: id, status: 'duplicate' });
  });

  test('a revoked grant no longer allows anything', async () => {
    const allowed = () => db.query("SELECT exchange.grant_allows($1, 'delegated', 9001) AS ok", [GRANT]).then(r => r.rows[0].ok);
    expect(await allowed()).toBe(true);
    await db.query('UPDATE exchange.grant SET revoked_at = now() WHERE id = $1', [GRANT]);
    expect(await allowed()).toBe(false);
    const mine = await asPerson('agency-person-17', 'SELECT id FROM public.process_decision_payload');
    expect(mine.rows).toEqual([]);
  });

  test('failed deliveries back off and are set aside after 30 attempts', async () => {
    const [claimed] = (await db.query('SELECT * FROM exchange.claim_outbox(1)')).rows;
    await db.query('SELECT exchange.record_delivery($1, false)', [claimed.id]);
    const waiting = await db.query('SELECT attempts, next_attempt_at > now() AS later, dead_at FROM exchange.outbox WHERE id = $1', [claimed.id]);
    expect(waiting.rows[0]).toEqual({ attempts: 1, later: true, dead_at: null });
    await db.query('UPDATE exchange.outbox SET attempts = 30 WHERE id = $1', [claimed.id]);
    await db.query('SELECT exchange.record_delivery($1, false)', [claimed.id]);
    const dead = await db.query('SELECT dead_at IS NOT NULL AS dead FROM exchange.outbox WHERE id = $1', [claimed.id]);
    expect(dead.rows[0].dead).toBe(true);
  });
});
