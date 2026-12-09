/**
 * Load the SQL files into PostgreSQL and check them against the API snapshot.
 *
 * Needs PIC_TEST_DATABASE_URL: a connection string for a role that can create
 * databases, such as postgres://postgres:postgres@localhost:5432/postgres. CI
 * provides one; without it these tests are skipped with a message.
 */
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { files } = require('../scripts/sync-supabase');

const adminUrl = process.env.PIC_TEST_DATABASE_URL;
const sqlDir = path.join(__dirname, '..', 'src', 'database');
const swagger = JSON.parse(fs.readFileSync(files.swagger, 'utf8'));
const columnComment = description => (description || '').split('\n\nNote:\n')[0];
const describeWithDatabase = adminUrl ? describe : describe.skip;

if (!adminUrl) {
  console.warn('PIC_TEST_DATABASE_URL is not set; skipping the PostgreSQL tests.');
}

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
  return client;
}

const runFile = (client, file) => client.query(fs.readFileSync(path.join(sqlDir, file), 'utf8'));

// Columns as the API reports them: type, NOT NULL and comment.
async function columns(client) {
  const { rows } = await client.query(`
    SELECT c.table_name, c.column_name, c.data_type, c.is_nullable = 'NO' AS not_null,
           coalesce(col_description(format('public.%I', c.table_name)::regclass, c.ordinal_position), '') AS comment
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'`);
  return rows.map(row => [row.table_name, row.column_name, row.data_type, row.not_null, row.comment]).sort(byColumn);
}

const byColumn = (a, b) => (a[0] + '.' + a[1] < b[0] + '.' + b[1] ? -1 : 1);

function apiColumns() {
  return Object.entries(swagger.definitions)
    .flatMap(([table, definition]) =>
      Object.entries(definition.properties).map(([column, apiColumn]) => [
        table,
        column,
        apiColumn.format,
        (definition.required || []).includes(column),
        columnComment(apiColumn.description)
      ])
    )
    .sort(byColumn);
}

describeWithDatabase('SQL files', () => {
  const clients = [];
  const open = async name => {
    const client = await freshDatabase(name);
    clients.push(client);
    return client;
  };
  afterAll(() => Promise.all(clients.map(client => client.end())));

  test('schema-v1.3.0.sql matches the API: columns, types, NOT NULL and comments', async () => {
    const db = await open('pic_test_v13');
    await runFile(db, 'schema-v1.3.0.sql');
    expect(await columns(db)).toEqual(apiColumns());
  });

  test('seed-v1.3.0.sql loads and its rows conform to the JSON Schema', async () => {
    const db = await open('pic_test_v13_seed');
    await runFile(db, 'schema-v1.3.0.sql');
    await runFile(db, 'seed-v1.3.0.sql');

    const document = {};
    for (const table of Object.keys(swagger.definitions)) {
      const { rows } = await db.query(
        `SELECT coalesce(json_agg(t ORDER BY t.id), '[]'::json) AS rows FROM public.${table} t`
      );
      document[table] = rows[0].rows;
    }
    const ajv = new Ajv({ strict: true, allErrors: true });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(fs.readFileSync(files.jsonSchema, 'utf8')));
    validate(document);
    expect((validate.errors || []).map(e => `${e.instancePath} ${e.message}`)).toEqual([]);
  });

  test('v1.2 plus the 1.2 to 1.3 migration gives the same columns as v1.3', async () => {
    const db = await open('pic_test_v12');
    await runFile(db, 'schema-v1.2.0.sql');
    await runFile(db, 'seed-v1.2.0.sql');
    await runFile(db, 'schema-v1.2.0-to-1.3.0.sql');
    expect(await columns(db)).toEqual(apiColumns());
  });

  test('v1.0 plus the 1.0 to 1.2 and 1.2 to 1.3 migrations gives the same columns as v1.3', async () => {
    const db = await open('pic_test_v10');
    await runFile(db, 'schema-v1.0.0.sql');
    await runFile(db, 'seed-v1.0.0.sql');
    await runFile(db, 'schema-v1.0.0-to-1.2.0.sql');
    await runFile(db, 'schema-v1.2.0-to-1.3.0.sql');
    expect(await columns(db)).toEqual(apiColumns());
  });

  test.each([
    ['1.0', 'schema-v1.0.0.sql', 'seed-v1.0.0.sql'],
    ['1.2', 'schema-v1.2.0.sql', 'seed-v1.2.0.sql'],
    ['1.3', 'schema-v1.3.0.sql', 'seed-v1.3.0.sql']
  ])('after the %s seed, every table accepts a new row with a generated ID', async (version, schema, seed) => {
    const db = await open(`pic_test_ids_${version.replace('.', '')}`);
    await runFile(db, schema);
    await runFile(db, seed);
    for (const table of Object.keys(swagger.definitions)) {
      const { rows } = await db.query(`SELECT coalesce(max(id), 0) AS max FROM public.${table}`);
      const { rows: inserted } = await db.query(`INSERT INTO public.${table} DEFAULT VALUES RETURNING id`);
      expect({ table, newIdAfterSamples: Number(inserted[0].id) > Number(rows[0].max) }).toEqual({
        table,
        newIdAfterSamples: true
      });
    }
  });

  test('the public_access patch renames the old column and is safe to rerun', async () => {
    const db = await open('pic_test_patch');
    await runFile(db, 'schema-v1.0.0.sql');
    await runFile(db, 'seed-v1.0.0.sql');
    await runFile(db, 'patch-v1.2.0-comment-public-access.sql');
    await runFile(db, 'patch-v1.2.0-comment-public-access.sql');
    const { rows } = await db.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_name = 'comment' AND column_name LIKE 'public_ac%'`
    );
    expect(rows.map(row => row.column_name)).toEqual(['public_access']);
    const { rows: counts } = await db.query('SELECT count(public_access) AS n FROM public.comment');
    expect(Number(counts[0].n)).toBeGreaterThan(0);
  });
});
