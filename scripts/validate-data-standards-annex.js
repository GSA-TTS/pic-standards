/**
 * Compile the Data Standards Annex schemas and validate their example records.
 */
const fs = require('fs');
const path = require('path');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const { isDeepStrictEqual } = require('util');
const { catalogTextErrors, documentFields } = require('./gis-document-text');

const annexDir = path.join(__dirname, '..', 'src', 'data-standards-annex');
const ceDir = path.join(annexDir, 'ce-schema');
const geoDir = path.join(annexDir, 'geospatial-schema');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function formatErrors(errors) {
  return (errors || [])
    .map(error => `${error.instancePath || '/'} ${error.message}`)
    .join('; ');
}

function validateRecords(validator, filePath) {
  const records = readJson(filePath);
  const values = Array.isArray(records) ? records : [records];

  values.forEach((record, index) => {
    if (!validator(record)) {
      const location = Array.isArray(records) ? `[${index}]` : '';
      throw new Error(`${path.relative(annexDir, filePath)}${location}: ${formatErrors(validator.errors)}`);
    }
  });
}

function expectValid(validator, value, label) {
  if (!validator(value)) {
    throw new Error(`${label} should be valid: ${formatErrors(validator.errors)}`);
  }
}

function expectInvalid(validator, value, label) {
  if (validator(value)) {
    throw new Error(`${label} should be invalid.`);
  }
}

/**
 * Return the cross-record errors in one CE catalog: the rules JSON Schema cannot
 * express. They match the CE Explorer harvester's referential checks.
 */
function ceCatalogRuleErrors(catalog) {
  const errors = [];
  const tables = catalog.categorical_exclusions || {};
  const coreIds = new Set();
  const adoptedIds = new Set();

  (tables.core_exclusions || []).forEach((core, index) => {
    const id = core.source_exclusion_id;
    if (coreIds.has(id)) errors.push(`core_exclusions[${index}]: duplicate source_exclusion_id "${id}"`);
    coreIds.add(id);
    if (core.adopted === true) adoptedIds.add(id);
    errors.push(...effectiveDateErrors(core, `core_exclusions[${index}]`));
  });

  for (const table of ['exclusion_details', 'exclusion_conditions', 'exclusion_extraordinary_circumstances']) {
    const detailIds = new Set();
    (tables[table] || []).forEach((row, index) => {
      const id = row.source_exclusion_id;
      if (!coreIds.has(id)) errors.push(`${table}[${index}]: no core exclusion "${id}"`);
      if (table === 'exclusion_details') {
        if (detailIds.has(id)) errors.push(`${table}[${index}]: more than one detail for "${id}"`);
        detailIds.add(id);
      }
    });
  }
  errors.push(...qualifierErrors(tables.exclusion_conditions || [], 'condition_id', 'exclusion_conditions'));
  errors.push(
    ...qualifierErrors(
      tables.exclusion_extraordinary_circumstances || [],
      'extraordinary_circumstance_id',
      'exclusion_extraordinary_circumstances'
    )
  );

  const lineageIds = new Set();
  (catalog.adopted_categorical_exclusions || []).forEach((row, index) => {
    const id = row.source_exclusion_id;
    const label = `adopted_categorical_exclusions[${index}]`;
    if (lineageIds.has(id)) errors.push(`${label}: more than one adoption record for "${id}"`);
    lineageIds.add(id);
    if (!coreIds.has(id)) errors.push(`${label}: no core exclusion "${id}"`);
    else if (!adoptedIds.has(id)) errors.push(`${label}: core exclusion "${id}" is not marked adopted`);
    errors.push(...effectiveDateErrors(row, label));
  });
  for (const id of adoptedIds) {
    if (!lineageIds.has(id)) errors.push(`core exclusion "${id}" is adopted but has no adoption record`);
  }

  (tables.core_exclusions || []).forEach((core, index) => {
    errors.push(...annotationErrors(core.ce_core, core.ce_core_annotations, `core_exclusions[${index}]`));
  });
  (catalog.adopted_categorical_exclusions || []).forEach((row, index) => {
    errors.push(
      ...annotationErrors(row.adopted_text, row.adopted_text_annotations, `adopted_categorical_exclusions[${index}]`)
    );
  });
  errors.push(...tagErrors(catalog));
  return errors;
}

// Tags (version 1.3): defined tag IDs are unique, every tag ID used on a CE is
// defined in the same file, and a CE lists each tag once.
function tagErrors(catalog) {
  const errors = [];
  const defined = new Set();
  list(catalog.tags).forEach((tag, index) => {
    if (defined.has(tag.tag_id)) errors.push(`tags[${index}]: duplicate tag_id "${tag.tag_id}"`);
    defined.add(tag.tag_id);
  });
  coreRows(catalog).forEach((core, index) => {
    const seen = new Set();
    for (const tag of list(core && core.tags)) {
      const key = tag.tag_id !== undefined ? `tag_id "${tag.tag_id}"` : `tag "${tag.name}"`;
      if (tag.tag_id !== undefined && !defined.has(tag.tag_id)) {
        errors.push(`core_exclusions[${index}]: tag_id "${tag.tag_id}" is not defined in tags`);
      }
      if (seen.has(key)) errors.push(`core_exclusions[${index}]: lists ${key} twice`);
      seen.add(key);
    }
  });
  return errors;
}

// The check script calls these on files that failed the schema, so a list may
// be missing or not a list at all.
const list = value => (Array.isArray(value) ? value : []);
const coreRows = catalog =>
  list(catalog && catalog.categorical_exclusions && catalog.categorical_exclusions.core_exclusions);

// Tags need schema_version 1.3. The schema enforces this; these messages say so
// plainly, for the check script to show in place of the schema's.
function tagVersionErrors(catalog) {
  if (catalog.schema_version === '1.3') return [];
  const version = JSON.stringify(catalog.schema_version);
  const errors = [];
  if (catalog.tags !== undefined) errors.push(`tags need schema_version "1.3"; this file declares ${version}`);
  coreRows(catalog).forEach((core, index) => {
    if (core && core.tags !== undefined) {
      errors.push(`core_exclusions[${index}]: tags need schema_version "1.3"; this file declares ${version}`);
    }
  });
  return errors;
}

function effectiveDateErrors(row, label) {
  if (row.effective_from && row.effective_to && row.effective_from > row.effective_to) {
    return [`${label}: effective_from is after effective_to`];
  }
  return [];
}

// A shared qualifier ID must carry the same definition on every row, and an
// exclusion may list each qualifier once.
function qualifierErrors(rows, idField, table) {
  const errors = [];
  const definitions = new Map();
  const pairs = new Set();
  rows.forEach((row, index) => {
    const id = row[idField];
    if (id === undefined) return;
    const { source_exclusion_id: sourceId, ...definition } = row;
    if (definitions.has(id) && !isDeepStrictEqual(definitions.get(id), definition)) {
      errors.push(`${table}[${index}]: ${idField} "${id}" has a different definition elsewhere`);
    }
    if (!definitions.has(id)) definitions.set(id, definition);
    const pair = `${sourceId}\u0000${id}`;
    if (pairs.has(pair)) errors.push(`${table}[${index}]: "${sourceId}" lists ${idField} "${id}" twice`);
    pairs.add(pair);
  });
  return errors;
}

// Offsets count Unicode code points with an exclusive end (ADR-0020), so index
// an array of code points rather than the UTF-16 string.
function annotationErrors(text, spans, label) {
  if (spans === undefined) return [];
  const codePoints = Array.from(text || '');
  let previousEnd = 0;
  for (const span of spans) {
    const { start, end } = span;
    if (
      !(previousEnd <= start && start < end && end <= codePoints.length) ||
      codePoints.slice(start, end).join('') !== span.text
    ) {
      return [`${label}: deletion marks must be ordered, nonoverlapping, in bounds and match the text`];
    }
    previousEnd = end;
  }
  return [];
}

function validateCeCatalog(validator, filePath) {
  const label = path.relative(annexDir, filePath);
  const catalog = readJson(filePath);
  if (!validator(catalog)) throw new Error(`${label}: ${formatErrors(validator.errors)}`);
  const errors = ceCatalogRuleErrors(catalog);
  if (errors.length) throw new Error(`${label}: ${errors.join('; ')}`);
}

function validateCeSchemaRules(validator) {
  const catalog = readJson(path.join(ceDir, 'example-data', 'categorical-exclusions.json'));
  const adoption = catalog.adopted_categorical_exclusions[0];
  const withAdoption = changes => ({ ...catalog, adopted_categorical_exclusions: [{ ...adoption, ...changes }] });

  expectInvalid(validator, { ...catalog, schema_version: '1.1' }, 'Deletion marks before schema version 1.2');
  expectInvalid(validator, withAdoption({ adopted_from_locator: undefined }), 'Partial adoption without a locator');
  expectInvalid(validator, withAdoption({ adopted_text: undefined }), 'Adoption without adopted text');
  expectInvalid(
    validator,
    { ...catalog, schema_version: '1.2', catalog: undefined },
    'Version 1.2 file without catalog coverage'
  );
  expectValid(
    validator,
    { ...catalog, schema_version: '1.0', catalog: undefined, ...stripAnnotations(catalog) },
    'Version 1.0 file without catalog coverage or deletion marks'
  );
  expectValid(validator, { ...catalog, schema_version: '1.3' }, 'Version 1.3 file with deletion marks and no tags');

  const tagged = readJson(path.join(ceDir, 'example-data', 'categorical-exclusions-tagged.json'));
  expectInvalid(validator, { ...tagged, schema_version: '1.2' }, 'Tags before schema version 1.3');
  expectInvalid(
    validator,
    { ...tagged, tags: undefined, schema_version: '1.2' },
    'Tags on a CE before schema version 1.3'
  );
}

function stripAnnotations(catalog) {
  const omit = (row, key) => Object.fromEntries(Object.entries(row).filter(([name]) => name !== key));
  const tables = catalog.categorical_exclusions;
  return {
    categorical_exclusions: {
      ...tables,
      core_exclusions: tables.core_exclusions.map(core => omit(core, 'ce_core_annotations'))
    },
    adopted_categorical_exclusions: catalog.adopted_categorical_exclusions.map(row =>
      omit(row, 'adopted_text_annotations')
    )
  };
}

function validateCeExamples(ajv) {
  const schema = readJson(path.join(ceDir, 'categorical-exclusions.schema.json'));
  const validator = ajv.compile(schema);
  const workedDir = path.join(ceDir, 'worked-implementations');
  const catalogs = [
    path.join(ceDir, 'example-data', 'categorical-exclusions.json'),
    path.join(ceDir, 'example-data', 'categorical-exclusions-tagged.json')
  ];

  for (const entry of fs.readdirSync(workedDir, { withFileTypes: true })) {
    const sourcePath = path.join(workedDir, entry.name, 'source.json');
    if (entry.isDirectory() && fs.existsSync(sourcePath)) catalogs.push(sourcePath);
  }
  catalogs.forEach(catalogPath => validateCeCatalog(validator, catalogPath));
  validateCeSchemaRules(validator);
  validateCeSeedMatchesExample();
}

// The seed migration embeds the example catalog; keep the two identical.
function validateCeSeedMatchesExample() {
  const seed = fs.readFileSync(path.join(ceDir, 'example-data', 'seed_migration.sql'), 'utf8');
  const match = seed.match(/\$catalog\$\n([\s\S]*?)\$catalog\$/);
  const example = readJson(path.join(ceDir, 'example-data', 'categorical-exclusions.json'));
  if (!match || !isDeepStrictEqual(JSON.parse(match[1]), example)) {
    throw new Error(
      'ce-schema/example-data/seed_migration.sql does not embed the current categorical-exclusions.json.'
    );
  }
}

function validateGeospatialExamples(ajv) {
  const schemaNames = [
    'common-jsonlogic.schema.json',
    'resource-area.schema.json',
    'data-layer.schema.json',
    'policy-outcome.schema.json',
    'policy-statement.schema.json',
    'screening-result.schema.json',
    'catalogue-registry.schema.json'
  ];
  const schemas = new Map(
    schemaNames.map(schemaName => [schemaName, readJson(path.join(geoDir, schemaName))])
  );

  for (const schema of schemas.values()) {
    ajv.addSchema(schema);
  }

  const examples = {
    'resource_areas.json': 'resource-area.schema.json',
    'data_layers.json': 'data-layer.schema.json',
    'policy_statements.json': 'policy-statement.schema.json',
    'screening_result.json': 'screening-result.schema.json',
    'catalogue_registry.json': 'catalogue-registry.schema.json'
  };

  for (const [exampleName, schemaName] of Object.entries(examples)) {
    const validator = ajv.getSchema(schemas.get(schemaName).$id);
    validateRecords(validator, path.join(geoDir, 'example-data', exampleName));
  }
  validateDocumentText(path.join(geoDir, 'example-data'));
  validateRegistryOrder(path.join(geoDir, 'example-data'));

  // Each guide has its own catalogue excerpt and screening result.
  const guidesDir = path.join(geoDir, 'guides');
  for (const entry of fs.existsSync(guidesDir) ? fs.readdirSync(guidesDir, { withFileTypes: true }) : []) {
    if (!entry.isDirectory()) continue;
    const exampleDir = path.join(guidesDir, entry.name);
    for (const [exampleName, schemaName] of Object.entries(examples)) {
      const filePath = path.join(exampleDir, exampleName);
      if (fs.existsSync(filePath)) validateRecords(ajv.getSchema(schemas.get(schemaName).$id), filePath);
    }
    validateDocumentText(exampleDir);
    validateRegistryOrder(exampleDir);
  }
}

// A catalogue profile's entry_order may only name entries of that profile.
function validateRegistryOrder(exampleDir) {
  const registryPath = path.join(exampleDir, 'catalogue_registry.json');
  if (!fs.existsSync(registryPath)) return;
  const label = path.relative(annexDir, registryPath);
  const registry = readJson(registryPath);
  for (const catalogue of registry.catalogues) {
    const members = new Set(
      registry.entries.filter(entry => entry.catalog_ids.includes(catalogue.catalog_id)).map(entry => entry.entry_id)
    );
    const strays = (catalogue.entry_order || []).filter(entryId => !members.has(entryId));
    if (strays.length) {
      throw new Error(`${label}: entry_order of ${catalogue.catalog_id} names entries not in that profile: ${strays.join(', ')}`);
    }
  }
}

// Policy document text must use known placeholders and one combine mode per
// field, and a screening result's document_fields must be exactly what its
// emitted outcomes produce.
function validateDocumentText(exampleDir) {
  const label = path.relative(annexDir, exampleDir);
  const policies = readJson(path.join(exampleDir, 'policy_statements.json'));
  const textErrors = catalogTextErrors(policies);
  if (textErrors.length) throw new Error(`${label}: ${textErrors.join('; ')}`);

  const resultPath = path.join(exampleDir, 'screening_result.json');
  if (!fs.existsSync(resultPath)) return;
  const result = readJson(resultPath);
  const expected = documentFields(result, { policies, layers: readJson(path.join(exampleDir, 'data_layers.json')) });
  if (JSON.stringify(expected) !== JSON.stringify(result.document_fields || [])) {
    throw new Error(
      `${label}/screening_result.json: document_fields do not match the emitted outcomes. Expected ${JSON.stringify(expected)}`
    );
  }
}

function main() {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);

  validateCeExamples(ajv);
  validateGeospatialExamples(ajv);
  console.log('Data Standards Annex schemas and examples are valid.');
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { annotationErrors, ceCatalogRuleErrors, qualifierErrors, tagErrors, tagVersionErrors };
