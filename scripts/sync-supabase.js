/**
 * Snapshot the Supabase REST API (PostgREST) that defines the NEPA data standard,
 * and derive the OpenAPI 3.1 files from it.
 *
 * The standard is designed in the supa-a Supabase project on cloud.gov. PostgREST
 * publishes its API description as Swagger 2.0, which is kept as
 * src/openapi/swagger.json. openapi.json and openapi.yaml are converted from it, and
 * src/jsonschema/nepa.schema.json is generated from its table definitions plus the
 * hand-written src/jsonschema/refinements.json. src/crosswalk/database_crosswalk.csv
 * lists every column with its database type and comment.
 *
 *   node scripts/sync-supabase.js               fetch supa-a and rewrite the generated files
 *   node scripts/sync-supabase.js --check       fail if the generated files are not a fresh
 *                                               build of the committed swagger.json
 *   node scripts/sync-supabase.js --check-live  fail if supa-a no longer matches swagger.json
 *
 * Set SUPABASE_REST_URL to read another PostgREST endpoint.
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { isDeepStrictEqual } = require('util');
const converter = require('swagger2openapi');

const DEFAULT_URL = 'https://supa-a-rest.app.cloud.gov/';
const STANDARD_VERSION = '1.3.0';
const srcDir = path.join(__dirname, '..', 'src');
const refinementsPath = path.join(srcDir, 'jsonschema', 'refinements.json');
const identifiersSchemaPath = path.join(srcDir, 'jsonschema', 'identifiers.schema.json');
const files = {
  swagger: path.join(srcDir, 'openapi', 'swagger.json'),
  openapiJson: path.join(srcDir, 'openapi', 'openapi.json'),
  openapiYaml: path.join(srcDir, 'openapi', 'openapi.yaml'),
  jsonSchema: path.join(srcDir, 'jsonschema', 'nepa.schema.json'),
  crosswalk: path.join(srcDir, 'crosswalk', 'database_crosswalk.csv')
};

const byName = map =>
  Object.fromEntries(Object.keys(map || {}).sort().map(name => [name, map[name]]));

function collectRefs(value, refs = new Set()) {
  if (Array.isArray(value)) value.forEach(item => collectRefs(item, refs));
  else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (key === '$ref' && typeof child === 'string') refs.add(child);
      else collectRefs(child, refs);
    }
  }
  return refs;
}

/**
 * Keep the tables, which are the standard, and drop /rpc/ functions: those come
 * from database extensions installed in the public schema, not from the standard.
 * Replace server-specific details with the standard's own title and version.
 */
function normalizeSwagger(live) {
  const swagger = JSON.parse(JSON.stringify(live));
  for (const route of Object.keys(swagger.paths)) {
    if (route.startsWith('/rpc/')) delete swagger.paths[route];
  }
  const refs = collectRefs(swagger.paths);
  for (const name of Object.keys(swagger.parameters || {})) {
    if (!refs.has(`#/parameters/${name}`)) delete swagger.parameters[name];
  }
  swagger.info = {
    title: `Environmental Review and Authorization Data Standards v${STANDARD_VERSION}`,
    description:
      'Supabase REST API (PostgREST) for the Environmental Review and Authorization Data Standards. ' +
      'Generated from the reference Supabase project; see pic-standards/scripts/sync-supabase.js.',
    version: STANDARD_VERSION,
    'x-postgrest-version': live.info.version
  };
  delete swagger.host;
  swagger.schemes = ['https'];
  // Name order for tables, routes and parameters keeps diffs small; columns stay in
  // database order.
  for (const key of ['paths', 'definitions', 'parameters']) swagger[key] = byName(swagger[key]);
  return swagger;
}

// OpenAPI 3.1 replaces `nullable: true` with a "null" member of `type`.
function upgradeTo31(node) {
  if (Array.isArray(node)) return node.forEach(upgradeTo31);
  if (!node || typeof node !== 'object') return;
  if (node.nullable === true && typeof node.type === 'string') node.type = [node.type, 'null'];
  delete node.nullable;
  Object.values(node).forEach(upgradeTo31);
}

async function toOpenApi(swagger) {
  const { openapi } = await converter.convertObj(JSON.parse(JSON.stringify(swagger)), {
    patch: true,
    warnOnly: false
  });
  openapi.openapi = '3.1.0';
  upgradeTo31(openapi);
  markNullableColumns(openapi);
  return openapi;
}

// PostgREST lists NOT NULL columns in `required` but never marks the others as
// nullable. Every column that is not required can hold null, as in toJsonSchema.
function markNullableColumns(openapi) {
  for (const table of Object.values(openapi.components?.schemas || {})) {
    const required = table.required || [];
    for (const [column, property] of Object.entries(table.properties || {})) {
      if (!required.includes(column) && typeof property.type === 'string') property.type = [property.type, 'null'];
    }
  }
}

// PostgreSQL types as PostgREST reports them, mapped to JSON Schema. json and jsonb
// columns accept any JSON value.
const COLUMN_TYPES = {
  bigint: { type: 'integer' },
  integer: { type: 'integer' },
  smallint: { type: 'integer' },
  'double precision': { type: 'number' },
  numeric: { type: 'number' },
  boolean: { type: 'boolean' },
  text: { type: 'string' },
  date: { type: 'string', format: 'date' },
  'timestamp with time zone': { type: 'string', format: 'date-time' },
  json: {},
  jsonb: {}
};

// PostgREST appends key notes ("Note:\nThis is a Primary Key.<pk/>") to column comments.
const columnComment = description => (description || '').split('\n\nNote:\n')[0];

/**
 * One definition per table: every column, typed from the database. Columns that are
 * not NOT NULL also accept null, and columns the table does not have are rejected.
 * Refinements are merged over the generated column. Every table's identifiers column
 * holds a list of identifier objects, defined once in identifiers.schema.json and
 * copied into the generated schema's definitions.
 */
function toJsonSchema(swagger, refinements, identifiersSchema) {
  const definitions = {};
  for (const [table, definition] of Object.entries(swagger.definitions)) {
    const required = definition.required || [];
    const properties = {};
    for (const [column, apiColumn] of Object.entries(definition.properties)) {
      const mapped = COLUMN_TYPES[apiColumn.format];
      if (!mapped) throw new Error(`No JSON Schema type for ${table}.${column} (${apiColumn.format}).`);
      const property = { description: columnComment(apiColumn.description), ...mapped };
      if (property.type && !required.includes(column)) property.type = [property.type, 'null'];
      if (column === 'identifiers') Object.assign(property, { type: ['array', 'null'], items: { $ref: '#/definitions/identifier' } });
      properties[column] = { ...property, ...refinements[`${table}.${column}`] };
    }
    definitions[table] = {
      type: 'object',
      description: definition.description,
      properties,
      required,
      additionalProperties: false
    };
  }
  for (const key of Object.keys(refinements)) {
    const [table, column] = key.split('.');
    if (!key.startsWith('$') && !definitions[table]?.properties[column]) {
      throw new Error(`refinements.json refers to ${key}, which is not a database column.`);
    }
  }

  const tables = Object.keys(definitions);
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    $id: `https://permitting.innovation.gov/schemas/v${STANDARD_VERSION}/nepa.schema.json`,
    title: 'Environmental Review and Authorization Data Standards',
    description:
      'Data standards for the environmental review process conducted under the National Environmental ' +
      'Policy Act (NEPA). A document holds rows keyed by table name, the shape exported by the reference ' +
      'Supabase database. Generated from that database; see pic-standards/scripts/sync-supabase.js.',
    type: 'object',
    properties: Object.fromEntries(
      tables.map(table => [table, { type: 'array', items: { $ref: `#/definitions/${table}` } }])
    ),
    additionalProperties: false,
    definitions: { ...definitions, identifier: identifiersSchema.definitions.identifier }
  };
}

function csvField(value) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

// One row per column, in table and column order, for readers working in a spreadsheet.
function toCrosswalk(swagger) {
  const rows = [['table', 'column', 'data_type', 'description']];
  for (const [table, definition] of Object.entries(swagger.definitions)) {
    for (const [column, apiColumn] of Object.entries(definition.properties)) {
      rows.push([table, column, apiColumn.format, columnComment(apiColumn.description)]);
    }
  }
  return `${rows.map(row => row.map(csvField).join(',')).join('\n')}\n`;
}

const asJson = value => `${JSON.stringify(value, null, 2)}\n`;
const asYaml = value => yaml.dump(value, { lineWidth: -1, noRefs: true });

async function render(swagger) {
  const openapi = await toOpenApi(swagger);
  const refinements = JSON.parse(fs.readFileSync(refinementsPath, 'utf8'));
  const identifiersSchema = JSON.parse(fs.readFileSync(identifiersSchemaPath, 'utf8'));
  return {
    swagger: asJson(swagger),
    openapiJson: asJson(openapi),
    openapiYaml: asYaml(openapi),
    jsonSchema: asJson(toJsonSchema(swagger, refinements, identifiersSchema)),
    crosswalk: toCrosswalk(swagger)
  };
}

async function fetchLive(url) {
  const response = await fetch(url, { headers: { Accept: 'application/openapi+json' } });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return normalizeSwagger(await response.json());
}

function changedFiles(expected) {
  return Object.keys(expected).filter(key => fs.readFileSync(files[key], 'utf8') !== expected[key]);
}

async function main(argv = process.argv.slice(2)) {
  const url = process.env.SUPABASE_REST_URL || DEFAULT_URL;

  if (argv.includes('--check')) {
    const committed = JSON.parse(fs.readFileSync(files.swagger, 'utf8'));
    const stale = changedFiles(await render(committed));
    if (stale.length) {
      throw new Error(
        `${stale.map(key => path.basename(files[key])).join(', ')} not generated from swagger.json. ` +
          'Run npm run sync:supabase.'
      );
    }
    console.log('Generated files match swagger.json.');
    return;
  }

  const live = await fetchLive(url);
  if (argv.includes('--check-live')) {
    if (!isDeepStrictEqual(live, JSON.parse(fs.readFileSync(files.swagger, 'utf8')))) {
      throw new Error(`${url} no longer matches src/openapi/swagger.json. Run npm run sync:supabase.`);
    }
    console.log(`swagger.json matches ${url}.`);
    return;
  }

  const output = await render(live);
  for (const [key, text] of Object.entries(output)) fs.writeFileSync(files[key], text);
  console.log(`Wrote ${Object.values(files).map(file => path.relative(process.cwd(), file)).join(', ')} from ${url}.`);
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { files, normalizeSwagger, render, toCrosswalk, toJsonSchema, toOpenApi, upgradeTo31 };
