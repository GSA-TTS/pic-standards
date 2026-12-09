/**
 * Checks the implementation guide's Example 3 (the standard as a case
 * management engine). Without a database it validates model.json and the case
 * documents against the standard plus the example's extension columns. With
 * PostgreSQL it runs walkthrough.sql, compares the result with the committed
 * case documents, and checks the engine's guards.
 *
 * Set UPDATE_GUIDE_EXAMPLES=1 to rewrite the case documents from a fresh run.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { standardSchema, loadStandard } = require('./helpers/guide-standard');

const dir = path.join(__dirname, '..', 'implementation-guide', '03-case-management-engine');
const readJson = file => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
const model = readJson('model.json');
const caseFiles = { 'case-excluded.json': 3101, 'case-rejected.json': 3102 };

// The standard's JSON Schema with this example's extension columns added.
function extendedSchema() {
  const schema = standardSchema();
  for (const [table, columns] of Object.entries(readJson('schemas/extension-columns.json'))) {
    if (table.startsWith('$')) continue;
    Object.assign(schema.definitions[table].properties, columns);
  }
  return schema;
}

function compile(schema) {
  const ajv = new Ajv({ strict: true, allErrors: true });
  addFormats(ajv);
  return ajv.compile(schema);
}

describe('Example 3: documents', () => {
  const validate = compile(extendedSchema());
  const forms = Object.fromEntries(
    model.decision_element.filter(step => step.form_data).map(step => [step.id, compile(step.form_data)])
  );

  test.each(['model.json', ...Object.keys(caseFiles)])('%s validates against the standard plus the extension columns', file => {
    validate(readJson(file));
    expect((validate.errors || []).map(e => `${e.instancePath} ${e.message}`)).toEqual([]);
  });

  test('model.sql embeds the current model.json', () => {
    const match = fs.readFileSync(path.join(dir, 'model.sql'), 'utf8').match(/VALUES \(\$model\$\n([\s\S]*?)\$model\$\);/);
    expect(JSON.parse(match[1])).toEqual(model);
  });

  test('every gate is linked to a parent step and has a condition; every task step has a role', () => {
    for (const step of model.decision_element) {
      const gate = step.end_gate || step.route_model;
      if (gate) {
        expect(step.parent_step_ids.length).toBeGreaterThan(0);
        expect(step.branch_condition).toBeTruthy();
      } else {
        expect(step.user_role).toBeTruthy();
        expect(step.process_model_internal_reference_id).toMatch(/^\d+(\.\d+)*$/);
      }
      // Gates are typed as gates; steps people do are forms or reviews, with an order.
      expect(step.element_type).toBe(gate ? 'gate' : step.element_type === 'review' ? 'review' : 'form');
      if (!gate) expect(Number.isInteger(step.sort_order)).toBe(true);
    }
  });

  test('steps within a model have distinct sort orders', () => {
    for (const { id } of model.process_model) {
      const orders = model.decision_element.filter(s => s.process_model === id && s.sort_order != null).map(s => s.sort_order);
      expect(new Set(orders).size).toBe(orders.length);
    }
  });

  test('every review that can reject has a rejection end gate', () => {
    for (const review of model.decision_element.filter(step => step.element_type === 'review')) {
      if (!review.form_data.properties.decision.enum.includes('rejected')) continue;
      const gates = model.decision_element.filter(step => step.end_gate && (step.parent_step_ids || []).includes(review.id));
      expect(gates.map(gate => gate.branch_condition.equals).sort()).toEqual(['approved', 'rejected']);
    }
  });

  test.each(Object.keys(caseFiles))('%s: every submitted answer validates against its step form', file => {
    for (const payload of readJson(file).process_decision_payload) {
      const step = model.decision_element.find(s => s.id === payload.process_decision_element);
      if (step.multiple_assignments && !payload.other?.item) continue; // the engine's roll-up of the items
      const validateForm = forms[payload.process_decision_element];
      expect({ payload: payload.id, valid: validateForm(payload.evaluation_data), errors: validateForm.errors }).toEqual({
        payload: payload.id,
        valid: true,
        errors: null
      });
    }
  });

  test.each(Object.keys(caseFiles))('%s: the case ended with no open tasks and its log in time order', file => {
    const doc = readJson(file);
    for (const instance of doc.process_instance) expect(instance.status).toBe('completed');
    expect(doc.case_event.filter(event => event.type === 'task' && event.status === 'pending')).toEqual([]);
    const log = doc.case_event.filter(event => event.type === 'transition').map(event => Date.parse(event.datetime));
    expect(log).toEqual([...log].sort((a, b) => a - b));
  });
});

const adminUrl = process.env.PIC_TEST_DATABASE_URL;
const describeWithDatabase = adminUrl ? describe : describe.skip;

describeWithDatabase('Example 3 in PostgreSQL', () => {
  const sql = file => fs.readFileSync(file, 'utf8');
  const clients = [];

  async function freshDatabase(name) {
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    const url = new URL(adminUrl);
    url.pathname = `/${name}`;
    const db = new Client({ connectionString: url.toString() });
    await db.connect();
    clients.push(db);
    await db.query("SET TIME ZONE 'UTC'");
    await loadStandard(db);
    for (let run = 0; run < 2; run++) {
      // Both files must be safe to run more than once.
      await db.query(sql(path.join(dir, 'extension.sql')));
      await db.query(sql(path.join(dir, 'model.sql')));
    }
    return db;
  }

  async function exportCase(db, projectId) {
    const rows = async (query, params) =>
      (await db.query(`SELECT coalesce(json_agg(json_strip_nulls(row_to_json(t)) ORDER BY t.id), '[]') AS r FROM (${query}) t`, params))
        .rows[0].r;
    const processes = 'SELECT id FROM public.process_instance WHERE parent_project_id = $1';
    return {
      project: await rows('SELECT * FROM public.project WHERE id = $1', [projectId]),
      process_instance: await rows('SELECT * FROM public.process_instance WHERE parent_project_id = $1', [projectId]),
      process_decision_payload: await rows(`SELECT * FROM public.process_decision_payload WHERE process IN (${processes})`, [projectId]),
      case_event: await rows(`SELECT * FROM public.case_event WHERE parent_process_id IN (${processes})`, [projectId])
    };
  }

  afterAll(() => Promise.all(clients.map(client => client.end())));

  test('walkthrough.sql produces the committed case documents', async () => {
    const db = await freshDatabase('pic_guide_engine_walkthrough');
    await db.query(sql(path.join(dir, 'walkthrough.sql')));
    for (const [file, projectId] of Object.entries(caseFiles)) {
      const exported = await exportCase(db, projectId);
      if (process.env.UPDATE_GUIDE_EXAMPLES) {
        fs.writeFileSync(path.join(dir, file), `${JSON.stringify(exported, null, 2)}\n`);
      }
      expect(exported).toEqual(readJson(file));
    }
    // Every payload version, including the engine's fan-out roll-ups, is in history.
    const { rows } = await db.query(`
      SELECT p.id, p.version, count(h.id)::int AS history
      FROM public.process_decision_payload p
      LEFT JOIN engine.payload_history h ON h.payload_id = p.id
      WHERE p.version > 0
      GROUP BY p.id, p.version
      HAVING count(h.id) <> p.version`);
    expect(rows).toEqual([]);
  });

  describe('guards', () => {
    let db;
    const task = (process, step, item) =>
      db.query('SELECT engine.pending_task($1, $2, $3) AS id', [process, step, item || null]).then(r => r.rows[0].id);
    const submit = async (taskId, person, data) =>
      (await db.query('SELECT engine.submit($1, $2, $3::jsonb) AS r', [taskId, person, JSON.stringify(data)])).rows[0].r;
    const state = async process =>
      (await db.query(
        `SELECT p.stage,
                (SELECT count(*)::int FROM public.case_event WHERE parent_process_id = p.id AND type = 'task' AND status = 'pending') AS pending,
                (SELECT count(*)::int FROM public.case_event WHERE parent_process_id = p.id) AS events
         FROM public.process_instance p WHERE p.id = $1`,
        [process]
      )).rows[0];

    beforeAll(async () => {
      db = await freshDatabase('pic_guide_engine_guards');
      await db.query(`
        INSERT INTO engine.person_role VALUES ('ana', 'analyst'), ('kim', 'coordinator'), ('sam', 'specialist'), ('root', 'administrator');
        INSERT INTO public.project (id, title) VALUES (1, 'Guard test');
      `);
      const started = await db.query("SELECT engine.start_case(301, 1, 'ana') AS id");
      const initiation = started.rows[0].id;
      await submit(await task(initiation, 3011), 'ana', { summary: 's', location_text: 'l', purpose: 'p' });
      await submit(await task(initiation, 3012), 'ana', { nepa_review_level: 'categorical_exclusion', rationale: 'r' });
    });

    const child = () => db.query('SELECT max(id) AS id FROM public.process_instance').then(r => r.rows[0].id);

    test('only a start model can start a case', async () => {
      await expect(db.query("SELECT engine.start_case(302, 1, 'ana')")).rejects.toThrow('not a start model');
    });

    test('a person without the task role cannot act; an administrator can', async () => {
      const t = await task(await child(), 3021);
      await expect(submit(t, 'kim', { exclusion: 'x', fit: 'y' })).rejects.toThrow('needs role analyst');
      expect(await submit(t, 'root', { exclusion: 'ELA-CE-1 Maintenance of existing roads and structures', fit: 'y' })).toMatchObject({
        result: 'submitted'
      });
    });

    test('a task that is no longer pending cannot be submitted again', async () => {
      const done = await db.query("SELECT id FROM public.case_event WHERE type = 'task' AND status = 'completed' ORDER BY id LIMIT 1");
      await expect(submit(done.rows[0].id, 'ana', {})).rejects.toThrow('is not pending');
    });

    test('a review needs a known decision, and revision_needed needs steps to return to', async () => {
      const process = await child();
      for (const step of [3022, 3023, 3024]) await submit(await task(process, step), 'ana', {});
      for (const item of ['wildlife', 'cultural', 'hydrology']) await submit(await task(process, 3025, item), 'sam', { concurs: true });
      const review = await task(process, 3026);
      await expect(submit(review, 'kim', { decision: 'maybe' })).rejects.toThrow('needs decision');
      await expect(submit(review, 'kim', { decision: 'revision_needed' })).rejects.toThrow('must list return_to');
    });

    // A new case of its own, driven up to the interdisciplinary team step.
    async function caseAtFanOut(projectId) {
      await db.query('INSERT INTO public.project (id, title) VALUES ($1, $2)', [projectId, `Case ${projectId}`]);
      const initiation = (await db.query("SELECT engine.start_case(301, $1, 'ana') AS id", [projectId])).rows[0].id;
      await submit(await task(initiation, 3011), 'ana', { summary: 's', location_text: 'l', purpose: 'p' });
      await submit(await task(initiation, 3012), 'ana', { nepa_review_level: 'categorical_exclusion', rationale: 'r' });
      const process = await child();
      for (const step of [3021, 3022, 3023, 3024]) await submit(await task(process, step), 'ana', {});
      return process;
    }

    // Submit two tasks from two connections in overlapping transactions.
    async function submitTogether(first, second) {
      const url = new URL(adminUrl);
      url.pathname = '/pic_guide_engine_guards';
      const other = new Client({ connectionString: url.toString() });
      await other.connect();
      try {
        await db.query('BEGIN');
        await other.query('BEGIN');
        await db.query('SELECT engine.submit($1, $2, $3::jsonb)', first);
        const secondDone = other.query('SELECT engine.submit($1, $2, $3::jsonb)', second);
        await new Promise(resolve => setTimeout(resolve, 200));
        await db.query('COMMIT');
        await secondDone;
        await other.query('COMMIT');
      } finally {
        await other.end();
      }
    }

    test('the main task of a fan-out step cannot be submitted directly', async () => {
      const process = await caseAtFanOut(2);
      const before = await state(process);
      await expect(submit(await task(process, 3025), 'ana', { concurs: true })).rejects.toThrow('submit the item tasks instead');
      expect(await state(process)).toEqual(before);
      expect(await task(process, 3026)).toBeNull();
    });

    test('when the last two specialists finish at the same time, the case still moves on', async () => {
      const process = await caseAtFanOut(3);
      await submit(await task(process, 3025, 'wildlife'), 'sam', { concurs: true });
      await submitTogether(
        [await task(process, 3025, 'cultural'), 'sam', JSON.stringify({ concurs: true })],
        [await task(process, 3025, 'hydrology'), 'sam', JSON.stringify({ concurs: true })]
      );
      expect(await task(process, 3025)).toBeNull();
      expect(await task(process, 3026)).not.toBeNull();
    });

    test('when two sent-back steps finish at the same time, the review comes back once', async () => {
      const process = await caseAtFanOut(4);
      for (const item of ['wildlife', 'cultural', 'hydrology']) await submit(await task(process, 3025, item), 'sam', { concurs: true });
      await submit(await task(process, 3026), 'kim', { decision: 'revision_needed', return_to: ['2', '3'] });
      await submitTogether(
        [await task(process, 3022), 'ana', JSON.stringify({ conforms: true, plan: 'p' })],
        [await task(process, 3023), 'ana', JSON.stringify({})]
      );
      const { rows } = await db.query(
        "SELECT count(*)::int AS n FROM public.case_event WHERE parent_process_id = $1 AND type = 'task' AND status = 'pending' AND related_decision_element_id = 3026",
        [process]
      );
      expect(rows[0].n).toBe(1);
    });

    test('a failed transition changes nothing', async () => {
      const process = await child();
      const before = await state(process);
      await expect(submit(await task(process, 3026), 'kim', { decision: 'revision_needed', return_to: ['6'] })).rejects.toThrow(
        'not a step this review can send back'
      );
      expect(await state(process)).toEqual(before);
    });
  });
});
