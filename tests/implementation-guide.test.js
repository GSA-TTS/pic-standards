/**
 * Checks the implementation guide's worked examples: data documents validate
 * against the standard, answers validate against their section forms, references
 * resolve, embedded copies match their source files, and (with PostgreSQL) the
 * SQL and data load into a database with the 1.3 schema applied. Milestones (tier 1
 * case events) in every data document and exchange message use the milestone
 * taxonomy.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { XMLValidator } = require('fast-xml-parser');
const { standardSchema, loadStandard } = require('./helpers/guide-standard');
const { checkMilestones, loadMilestoneTaxonomy } = require('../scripts/validate-data');

const guideDir = path.join(__dirname, '..', 'implementation-guide');
const basicDir = path.join(guideDir, '01-basic-exchange');
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const read = file => fs.readFileSync(path.join(basicDir, file), 'utf8');

const model = readJson(path.join(basicDir, 'model.json'));
const cases = {
  'case-submitted.json': readJson(path.join(basicDir, 'case-submitted.json')),
  'case-approved.json': readJson(path.join(basicDir, 'case-approved.json'))
};

// Data documents are the JSON files directly inside an example folder. Example 2's
// schemas/ and examples/ hold envelopes, which are checked in their own tests.
function dataDocuments(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && /^\d\d-/.test(entry.name))
    .flatMap(entry =>
      fs.readdirSync(path.join(dir, entry.name))
        .filter(name => name.endsWith('.json'))
        .map(name => path.join(dir, entry.name, name))
    );
}

function newAjv() {
  const ajv = new Ajv({ strict: true, allErrors: true });
  addFormats(ajv);
  ajv.addKeyword('x-pic-reference');
  return ajv;
}

// The DMN decision application_outcome in outcome.dmn, applied to a case's payloads.
function applicationOutcome(payloads) {
  const rejected = payloads.filter(p => p.result_bool === false).length;
  const unreviewed = payloads.filter(p => p.result_bool === null || p.result_bool === undefined).length;
  if (rejected > 0) return 'returned';
  if (unreviewed > 0) return 'in_review';
  return 'approved';
}

describe('implementation guide data documents', () => {
  const validate = newAjv().compile(standardSchema());
  // Example 3 extends the standard's tables; its own tests validate its documents.
  const plainDocuments = dataDocuments(guideDir).filter(
    file => !fs.existsSync(path.join(path.dirname(file), 'schemas', 'extension-columns.json'))
  );

  test.each(plainDocuments.map(file => [path.relative(guideDir, file), file]))(
    '%s validates against the standard',
    (_label, file) => {
      validate(readJson(file));
      expect((validate.errors || []).map(e => `${e.instancePath} ${e.message}`)).toEqual([]);
    }
  );
});

// Every case_event row in a document, however deeply an envelope nests it.
function caseEvents(value) {
  if (Array.isArray(value)) return value.flatMap(caseEvents);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) =>
    key === 'case_event' ? [child].flat().filter(row => row && typeof row === 'object') : caseEvents(child)
  );
}

function allJson(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return allJson(full);
    return entry.name.endsWith('.json') ? [full] : [];
  });
}

describe('implementation guide milestones', () => {
  const taxonomy = loadMilestoneTaxonomy();
  const documents = allJson(guideDir).filter(file => caseEvents(readJson(file)).length > 0);

  test.each(documents.map(file => [path.relative(guideDir, file), file]))(
    '%s uses milestone types for its tier 1 events',
    (_label, file) => {
      expect(checkMilestones({ case_event: caseEvents(readJson(file)) }, taxonomy)).toEqual([]);
    }
  );

  test('the exchange reports the agency milestones', () => {
    const tierOne = cases['case-approved.json'].case_event.filter(event => event.tier === 1).map(event => event.type);
    expect(tierOne).toEqual(['application_received', 'information_requested', 'information_received', 'authorization_decision']);
  });

  test('requests.http records the same milestones as case-approved.json', () => {
    const posted = [...read('requests.http').matchAll(/"type": "([a-z_]+)"[^\n]*?"tier": 1\b/g)].map(match => match[1]);
    expect(posted).toEqual(['application_received', 'information_requested', 'information_received', 'authorization_decision']);
  });
});

describe('Example 1: basic exchange', () => {
  const ajv = newAjv();
  const forms = Object.fromEntries(model.decision_element.map(de => [de.id, ajv.compile(de.form_data)]));
  const reviews = Object.fromEntries(model.decision_element.map(de => [de.id, ajv.compile(de.response_data)]));
  const processModel = model.process_model[0];

  test('process.bpmn and outcome.dmn are well-formed and match the copies in model.json', () => {
    expect(XMLValidator.validate(read('process.bpmn'))).toBe(true);
    expect(XMLValidator.validate(read('outcome.dmn'))).toBe(true);
    expect(processModel.bpmn_model.xml).toBe(read('process.bpmn'));
    expect(processModel.DMN_model.xml).toBe(read('outcome.dmn'));
  });

  test('model.sql embeds the current model.json', () => {
    const match = read('model.sql').match(/VALUES \(\$model\$\n([\s\S]*?)\$model\$\);/);
    expect(match).not.toBeNull();
    expect(JSON.parse(match[1])).toEqual(model);
  });

  test('section keys are unique and sections are ordered 1 to n', () => {
    const keys = model.decision_element.map(de => de.process_model_internal_reference_id);
    expect(new Set(keys).size).toBe(keys.length);
    expect(model.decision_element.map(de => de.sort_order)).toEqual(keys.map((_k, i) => i + 1));
    expect(model.decision_element.every(de => de.required === true && de.element_type === 'form')).toBe(true);
  });

  test('the model is found by its code, not its database id', () => {
    expect(model.process_model[0]).toMatchObject({ model_code: 'sf299-row', model_version: '1.0.0' });
  });

  describe.each(Object.entries(cases))('%s', (_name, doc) => {
    const ids = table => new Set((doc[table] || []).map(row => row.id));

    test('every answer validates against its section form', () => {
      for (const payload of doc.process_decision_payload) {
        const validateForm = forms[payload.process_decision_element];
        expect({ payload: payload.id, valid: validateForm(payload.evaluation_data), errors: validateForm.errors }).toEqual(
          { payload: payload.id, valid: true, errors: null }
        );
      }
    });

    test('every review matches the section response_data', () => {
      for (const payload of doc.process_decision_payload.filter(p => p.result_bool !== null)) {
        const review = { result: payload.result, result_bool: payload.result_bool };
        if (payload.result_notes) review.result_notes = payload.result_notes;
        expect({ payload: payload.id, valid: reviews[payload.process_decision_element](review) }).toEqual({
          payload: payload.id,
          valid: true
        });
      }
    });

    test('there is one payload per section', () => {
      expect(doc.process_decision_payload.map(p => p.process_decision_element).sort()).toEqual(
        model.decision_element.map(de => de.id).sort()
      );
    });

    test('references inside answers and events resolve', () => {
      for (const payload of doc.process_decision_payload) {
        const answers = payload.evaluation_data;
        if (answers.location_gis_data_id) expect(ids('gis_data').has(answers.location_gis_data_id)).toBe(true);
        for (const documentId of answers.attachment_document_ids || []) expect(ids('document').has(documentId)).toBe(true);
      }
      for (const event of doc.case_event) {
        if (event.parent_event_id) expect(ids('case_event').has(event.parent_event_id)).toBe(true);
        if (event.related_document_id) expect(ids('document').has(event.related_document_id)).toBe(true);
        if (event.related_decision_element_id) {
          expect(model.decision_element.map(de => de.id)).toContain(event.related_decision_element_id);
        }
      }
    });

    test('every section review is an event that names its section', () => {
      for (const event of doc.case_event.filter(e => e.type === 'section_reviewed')) {
        expect(event.related_decision_element_id).toBeTruthy();
      }
    });

    test('messages say who they are from and to, and replies point at the message', () => {
      for (const event of doc.case_event.filter(e => e.type === 'message')) {
        expect(event.from_party).toBeTruthy();
        expect(event.to_party).toBeTruthy();
        expect(typeof event.response_required).toBe('boolean');
        if (event.parent_event_id) {
          const asked = doc.case_event.find(e => e.id === event.parent_event_id);
          expect([asked.from_party, asked.to_party]).toEqual([event.to_party, event.from_party]);
        }
      }
    });

    test('every answer records its status, respondent and basis', () => {
      for (const payload of doc.process_decision_payload) {
        expect(payload).toMatchObject({ respondent: expect.any(String), response_basis: 'attestation', status: expect.any(String) });
        expect(payload.completed_at).toBeTruthy();
      }
    });

    test('every event has a time, an actor and a source system, in time order', () => {
      const times = doc.case_event.map(event => {
        expect(event.datetime).toBeTruthy();
        expect(event.actor).toBeTruthy();
        expect(event.data_source_system).toBeTruthy();
        return Date.parse(event.datetime);
      });
      expect(times).toEqual([...times].sort((a, b) => a - b));
    });
  });

  test('the outcome decision matches each case stage', () => {
    expect(applicationOutcome(cases['case-submitted.json'].process_decision_payload)).toBe('in_review');
    expect(applicationOutcome(cases['case-approved.json'].process_decision_payload)).toBe('approved');
    expect(cases['case-approved.json'].process_instance[0].stage).toBe('approved');
  });
});

const adminUrl = process.env.PIC_TEST_DATABASE_URL;
const describeWithDatabase = adminUrl ? describe : describe.skip;
const loadOrder = [
  'legal_structure',
  'process_model',
  'decision_element',
  'project',
  'process_instance',
  'gis_data',
  'document',
  'process_decision_payload',
  'case_event'
];

describeWithDatabase('Example 1 in PostgreSQL', () => {
  async function freshDatabase(name) {
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    const url = new URL(adminUrl);
    url.pathname = `/${name}`;
    const client = new Client({ connectionString: url.toString() });
    await client.connect();
    await loadStandard(client);
    await client.query(read('model.sql'));
    return client;
  }

  test.each(Object.keys(cases))('model.sql and %s load with every foreign key satisfied', async name => {
    const db = await freshDatabase(`pic_guide_${name.replace(/\W/g, '_')}`);
    try {
      await db.query(read('model.sql')); // a second run must be harmless
      for (const table of loadOrder) {
        const rows = cases[name][table];
        if (!rows) continue;
        await db.query(
          `INSERT INTO public.${table} SELECT * FROM jsonb_populate_recordset(NULL::public.${table}, $1::jsonb)`,
          [JSON.stringify(rows)]
        );
      }
      const { rows } = await db.query('SELECT count(*)::int AS n FROM public.case_event');
      expect(rows[0].n).toBe(cases[name].case_event.length);
    } finally {
      await db.end();
    }
  });

  // Replays requests.http with the REST API's create and update semantics: a POST
  // inserts the columns in its body (others take their defaults), a PATCH updates
  // the rows its filter selects. GET requests change nothing and are skipped.
  async function replay(db, prefixes) {
    const text = read('requests.http');
    for (const block of text.split(/^### /m).slice(1)) {
      const label = block.split('\n', 1)[0];
      if (!prefixes.some(prefix => label.startsWith(prefix))) continue;
      const request = block.match(/^(POST|PATCH|GET) \{\{api\}\}\/(\w+)(?:\?(\S*))?$/m);
      if (!request || request[1] === 'GET') continue;
      const [, method, table, query] = request;
      const body = block.slice(block.indexOf('\n\n') + 2).split(/\n#/)[0].trim();
      const data = JSON.parse(body);
      for (const row of Array.isArray(data) ? data : [data]) {
        const columns = Object.keys(row).map(column => `"${column}"`).join(', ');
        const values = `SELECT ${columns} FROM jsonb_populate_record(NULL::public.${table}, $1::jsonb)`;
        if (method === 'POST') {
          await db.query(`INSERT INTO public.${table} (${columns}) ${values}`, [JSON.stringify(row)]);
        } else {
          // A filter on one column: id=eq.N, id=in.(N,M) or another_column=eq.N.
          const [, column, operator, operand] = query.match(/^(\w+)=(eq|in)\.(.+)$/);
          const keys = operator === 'eq' ? [operand] : operand.replace(/[()]/g, '').split(',');
          const { rowCount } = await db.query(
            `UPDATE public.${table} SET (${columns}) = (${values}) WHERE "${column}" = ANY ($2::bigint[])`,
            [JSON.stringify(row), keys]
          );
          // An id filter must update every id it names; other filters, at least one row.
          if (column === 'id') expect({ label, updated: rowCount }).toEqual({ label, updated: keys.length });
          else expect({ label, updated: rowCount > 0 }).toEqual({ label, updated: true });
        }
      }
    }
  }

  test('requests.http trip 1 runs against an empty database', async () => {
    const db = await freshDatabase('pic_guide_requests_trip1');
    try {
      await db.query('TRUNCATE public.decision_element, public.process_model, public.legal_structure CASCADE');
      await replay(db, ['1.']);
      const { rows } = await db.query('SELECT count(*)::int AS n FROM public.decision_element WHERE process_model = 101');
      expect(rows[0].n).toBe(1);
    } finally {
      await db.end();
    }
  });

  test('requests.http trips 2 and 3 create the case in case-approved.json', async () => {
    const db = await freshDatabase('pic_guide_requests_trips23');
    const approved = cases['case-approved.json'];
    try {
      await replay(db, ['2.', '3.']);
      const ids = async table => (await db.query(`SELECT id FROM public.${table} ORDER BY id`)).rows.map(r => Number(r.id));
      for (const table of ['project', 'process_instance', 'gis_data', 'document', 'process_decision_payload', 'case_event']) {
        expect({ table, ids: await ids(table) }).toEqual({ table, ids: approved[table].map(row => row.id) });
      }
      const { rows: [instance] } = await db.query('SELECT stage, status, outcome FROM public.process_instance WHERE id = 3001');
      expect(instance).toEqual({ stage: 'approved', status: 'completed', outcome: 'Approved' });
      const events = (await db.query('SELECT id, type, status, outcome, parent_event_id FROM public.case_event ORDER BY id')).rows;
      expect(events.map(e => ({ ...e, id: Number(e.id), parent_event_id: e.parent_event_id && Number(e.parent_event_id) }))).toEqual(
        approved.case_event.map(e => ({
          id: e.id,
          type: e.type,
          status: e.status,
          outcome: e.outcome || null,
          parent_event_id: e.parent_event_id || null
        }))
      );
      const reviews = (await db.query('SELECT id, result, result_bool FROM public.process_decision_payload ORDER BY id')).rows;
      expect(reviews.map(r => ({ ...r, id: Number(r.id) }))).toEqual(
        approved.process_decision_payload.map(p => ({ id: p.id, result: p.result, result_bool: p.result_bool }))
      );
      // The columns added in 1.3 end up as in case-approved.json too.
      const columns = {
        project: ['identifiers'],
        process_instance: ['title', 'identifiers'],
        process_decision_payload: ['status', 'completed_at', 'respondent', 'response_basis'],
        case_event: [
          'parent_project_id', 'actor', 'actor_type', 'related_decision_element_id',
          'from_party', 'to_party', 'response_required', 'data_source_system'
        ]
      };
      for (const [table, names] of Object.entries(columns)) {
        const rows = (await db.query(`SELECT to_jsonb(t) AS r FROM public.${table} t ORDER BY id`)).rows.map(({ r }) =>
          Object.fromEntries(names.map(name => [name, r[name] ?? null]))
        );
        const expected = approved[table].map(row => Object.fromEntries(names.map(name => [name, row[name] ?? null])));
        // Timestamps come back in the server's time zone; compare them as instants.
        const normalize = list => JSON.parse(JSON.stringify(list).replace(
          /"(\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:\d\d))"/g,
          (_, stamp) => JSON.stringify(new Date(stamp).toISOString().replace('.000Z', 'Z'))
        ));
        expect({ table, rows: normalize(rows) }).toEqual({ table, rows: normalize(expected) });
      }
    } finally {
      await db.end();
    }
  });
});
