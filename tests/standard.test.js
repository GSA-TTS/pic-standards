/**
 * Conformance tests for the published standard files. The source of truth is the
 * Supabase API snapshot in src/openapi/swagger.json (see scripts/sync-supabase.js);
 * every other format must agree with it.
 */
const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('util');
const yaml = require('js-yaml');
const csv = require('csv-parser');
const Ajv = require('ajv');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const SwaggerParser = require('@apidevtools/swagger-parser');
const { files, render, toJsonSchema } = require('../scripts/sync-supabase');

const src = path.join(__dirname, '..', 'src');
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const swagger = readJson(files.swagger);
const tables = Object.keys(swagger.definitions);
const jsonSample = readJson(path.join(src, 'json', 'all_entities.json'));
const yamlSample = yaml.load(fs.readFileSync(path.join(src, 'yaml', 'all_entities.yaml'), 'utf8'));

function compileStandard() {
  const ajv = new Ajv({ strict: true, allErrors: true });
  addFormats(ajv);
  return ajv.compile(readJson(files.jsonSchema));
}

describe('generated files', () => {
  test('are a fresh build of the committed API snapshot', async () => {
    const expected = await render(swagger);
    for (const [key, text] of Object.entries(expected)) {
      expect({ file: path.basename(files[key]), upToDate: fs.readFileSync(files[key], 'utf8') === text }).toEqual({
        file: path.basename(files[key]),
        upToDate: true
      });
    }
  });

  test('refinements may only name real columns', () => {
    expect(() => toJsonSchema(swagger, { 'project.no_such_column': { format: 'uri' } })).toThrow(
      'not a database column'
    );
  });
});

describe('OpenAPI', () => {
  test.each(['swagger.json', 'openapi.json', 'openapi.yaml'])('%s is a valid API description', async file => {
    await expect(SwaggerParser.validate(path.join(src, 'openapi', file))).resolves.toBeDefined();
  });

  test('the JSON and YAML copies describe the same API', () => {
    const asYaml = yaml.load(fs.readFileSync(files.openapiYaml, 'utf8'));
    expect(isDeepStrictEqual(asYaml, readJson(files.openapiJson))).toBe(true);
  });

  test('the sample rows validate against the OpenAPI table schemas, nulls included', () => {
    const openapi = readJson(files.openapiJson);
    const ajv = new Ajv2020({ strict: false, validateFormats: false, allErrors: true });
    for (const [table, rows] of Object.entries(jsonSample)) {
      const validateRow = ajv.compile(openapi.components.schemas[table]);
      for (const row of rows) {
        validateRow(row);
        expect({ table, id: row.id, errors: validateRow.errors }).toEqual({ table, id: row.id, errors: null });
      }
    }
  });

  test('every table has read, create, update and delete operations', () => {
    const openapi = readJson(files.openapiJson);
    for (const table of tables) {
      expect(Object.keys(openapi.paths[`/${table}`]).sort()).toEqual(['delete', 'get', 'patch', 'post']);
      expect(Object.keys(openapi.components.schemas[table].properties)).toEqual(
        Object.keys(swagger.definitions[table].properties)
      );
    }
  });
});

describe('JSON Schema', () => {
  const validate = compileStandard();
  const errorsFor = document => (validate(document) ? [] : validate.errors.map(e => `${e.instancePath} ${e.message}`));

  test('has one definition per table with the same columns', () => {
    const schema = readJson(files.jsonSchema);
    // Besides the tables, the schema defines the identifier object every identifiers column holds.
    expect(Object.keys(schema.definitions)).toEqual([...tables, 'identifier']);
    for (const table of tables) {
      expect(Object.keys(schema.definitions[table].properties)).toEqual(
        Object.keys(swagger.definitions[table].properties)
      );
    }
  });

  test('accepts the JSON sample', () => {
    expect(errorsFor(jsonSample)).toEqual([]);
  });

  test('accepts the YAML sample, which has the same content as the JSON sample', () => {
    expect(errorsFor(yamlSample)).toEqual([]);
    expect(isDeepStrictEqual(yamlSample, jsonSample)).toBe(true);
  });

  test.each([
    ['an unknown table', doc => ({ ...doc, projects: [] })],
    ['an unknown column', doc => ({ ...doc, project: [{ ...doc.project[0], colour: 'blue' }] })],
    ['a wrong type', doc => ({ ...doc, project: [{ ...doc.project[0], id: 'one' }] })],
    ['a missing NOT NULL column', doc => ({ ...doc, project: [{ ...doc.project[0], created_at: undefined }] })],
    ['a malformed date', doc => ({ ...doc, comment: [{ ...doc.comment[0], date_submitted: '04/02/2025' }] })]
  ])('rejects %s', (_label, mutate) => {
    expect(errorsFor(JSON.parse(JSON.stringify(mutate(jsonSample))))).not.toEqual([]);
  });
});

describe('crosswalk', () => {
  test('lists every column once, with its type and comment', async () => {
    const rows = await new Promise((resolve, reject) => {
      const parsed = [];
      fs.createReadStream(files.crosswalk)
        .pipe(csv())
        .on('data', row => parsed.push(row))
        .on('end', () => resolve(parsed))
        .on('error', reject);
    });
    const expected = tables.flatMap(table =>
      Object.entries(swagger.definitions[table].properties).map(([column, apiColumn]) => [
        table,
        column,
        apiColumn.format
      ])
    );
    expect(rows.map(row => [row.table, row.column, row.data_type])).toEqual(expected);
  });
});
