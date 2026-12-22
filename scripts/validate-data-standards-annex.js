/**
 * Compile the supporting data standards' schemas and validate their example records.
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
    'vertical-extent.schema.json',
    'data-layer.schema.json',
    'screening-service.schema.json',
    'inventory-request.schema.json',
    'inventory-response.schema.json',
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
    'catalogue_registry.json': 'catalogue-registry.schema.json',
    'screening_services.json': 'screening-service.schema.json'
  };

  for (const [exampleName, schemaName] of Object.entries(examples)) {
    const validator = ajv.getSchema(schemas.get(schemaName).$id);
    const filePath = path.join(geoDir, 'example-data', exampleName);
    // The example catalogue has no shared screening services.
    if (exampleName === 'screening_services.json' && !fs.existsSync(filePath)) continue;
    validateRecords(validator, filePath);
  }
  validateDocumentText(path.join(geoDir, 'example-data'));
  validateRegistryOrder(path.join(geoDir, 'example-data'));
  validateScreeningModes(path.join(geoDir, 'example-data'));
  validateScreeningServices(path.join(geoDir, 'example-data'));
  validateVerticalOverlap(path.join(geoDir, 'example-data'));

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
    validateScreeningModes(exampleDir);
    validateScreeningServices(exampleDir);
    validateInventoryExamples(ajv, schemas, exampleDir);
    validateVerticalOverlap(exampleDir);
  }
  validateServiceSchemaRules(ajv, schemas);
}

/**
 * Whether two vertical extents overlap (section 3.1.3 of the standard).
 * Null when either is missing, or when both give a range but in a different
 * datum, units or direction: this reference does not convert between them.
 */
function verticalOverlap(project, layer) {
  if (!project || !layer) return null;
  if (!project.zones.some(zone => layer.zones.includes(zone))) return false;
  const ranged = extent => extent.min !== undefined && extent.max !== undefined;
  if (!ranged(project) || !ranged(layer)) return true;
  const comparable = ['vertical_datum', 'units', 'positive'].every(key => project[key] === layer[key]);
  if (!comparable) return null;
  return project.min <= layer.max && layer.min <= project.max;
}

/**
 * A result's vertical_overlap must be what the footprint's and the layer's
 * vertical extents give, and a policy that reads a null vertical_overlap
 * must be indeterminate.
 */
function verticalOverlapErrors({ policies, layers, result }) {
  const errors = [];
  const layerById = new Map(layers.map(layer => [layer.data_layer_id, layer]));
  const overlaps = new Map();
  for (const layerResult of result.layers || []) {
    const metrics = layerResult.metrics;
    if (!metrics || metrics.vertical_overlap === undefined) continue;
    const layer = layerById.get(layerResult.data_layer_id) || {};
    const expected = verticalOverlap(result.footprint.vertical_extent, layer.vertical_extent);
    overlaps.set(layerResult.data_layer_id, metrics.vertical_overlap);
    if (metrics.vertical_overlap !== expected) {
      errors.push(`${layerResult.data_layer_id}: vertical_overlap should be ${expected}`);
    }
  }
  const policyById = new Map(policies.map(policy => [policy.policy_id, policy]));
  for (const evaluation of result.policy_evaluations || []) {
    const policy = policyById.get(evaluation.policy_id);
    const reads = policy && JSON.stringify(policy.condition.predicate || null).includes('"metrics.vertical_overlap"');
    const overlap = overlaps.get(evaluation.data_layer_id);
    if (reads && (overlap === null || overlap === undefined) && evaluation.evaluation_state === 'completed') {
      errors.push(`${evaluation.policy_id}: reads a vertical_overlap that is not known, so it must be indeterminate`);
    }
  }
  return errors;
}

function validateVerticalOverlap(exampleDir) {
  const resultPath = path.join(exampleDir, 'screening_result.json');
  const layersPath = path.join(exampleDir, 'data_layers.json');
  if (!fs.existsSync(resultPath) || !fs.existsSync(layersPath)) return;
  const errors = verticalOverlapErrors({
    policies: readJson(path.join(exampleDir, 'policy_statements.json')),
    layers: readJson(layersPath),
    result: readJson(resultPath)
  });
  if (errors.length) throw new Error(`${path.relative(annexDir, resultPath)}: ${errors.join('; ')}`);
}

/**
 * What an item missing from an inventory's findings means for the given
 * resource types: 'no' only when the completeness says so for every one of
 * them. An entry in by_resource_type governs for its type; any other type
 * takes the whole response's value. With no types given, the whole response
 * and every listed type must say no. Missing completeness is unknown.
 */
function absenceMeans(completeness, resourceTypes) {
  if (!completeness) return 'unknown';
  const byType = new Map((completeness.by_resource_type || []).map(entry => [entry.resource_type, entry.absence_means]));
  const values =
    resourceTypes && resourceTypes.length
      ? resourceTypes.map(type => byType.get(type) || completeness.absence_means)
      : [completeness.absence_means, ...byType.values()];
  return values.every(value => value === 'no') ? 'no' : 'unknown';
}

/** An inventory response must say unknown for each resource type one of its errors affects. */
function inventoryResponseErrors(response) {
  const errors = [];
  for (const error of response.errors || []) {
    const types = error.resource_types && error.resource_types.length ? error.resource_types : [undefined];
    for (const type of types) {
      if (absenceMeans(response.completeness, type ? [type] : []) === 'no') {
        errors.push(`an error affects ${type || 'the response'}, so its absence_means must be unknown`);
      }
    }
  }
  return errors;
}

/**
 * For layers in findings mode: a policy evaluation may be a completed
 * non-match only when the result says an absent item means no for the
 * resource types the policy tests.
 */
function findingsEvaluationErrors({ policies, layers, result }) {
  const findingsLayers = new Set(
    layers.filter(layer => layer.screening_mode === 'findings').map(layer => layer.data_layer_id)
  );
  const policyById = new Map(policies.map(policy => [policy.policy_id, policy]));
  const metrics = new Map((result.layers || []).map(layer => [layer.data_layer_id, layer.metrics]));
  const errors = [];
  for (const evaluation of result.policy_evaluations || []) {
    if (!findingsLayers.has(evaluation.data_layer_id)) continue;
    if (evaluation.evaluation_state !== 'completed' || evaluation.condition_matched !== false) continue;
    const policy = policyById.get(evaluation.policy_id);
    const types = policy && policy.condition.finding_resource_types;
    const layerMetrics = metrics.get(evaluation.data_layer_id);
    if (absenceMeans(layerMetrics && layerMetrics.completeness, types) !== 'no') {
      errors.push(
        `${evaluation.policy_id}: a non-match must be indeterminate, because the findings do not say an absent item means no`
      );
    }
  }
  return errors;
}

function validateInventoryExamples(ajv, schemas, exampleDir) {
  const label = path.relative(annexDir, exampleDir);
  const requestValidator = ajv.getSchema(schemas.get('inventory-request.schema.json').$id);
  const responseValidator = ajv.getSchema(schemas.get('inventory-response.schema.json').$id);
  for (const name of fs.readdirSync(exampleDir)) {
    const filePath = path.join(exampleDir, name);
    if (/^inventory-request.*\.json$/.test(name)) validateRecords(requestValidator, filePath);
    if (/^inventory-response.*\.json$/.test(name)) {
      validateRecords(responseValidator, filePath);
      const errors = inventoryResponseErrors(readJson(filePath));
      if (errors.length) throw new Error(`${label}/${name}: ${errors.join('; ')}`);
    }
  }

  const resultPath = path.join(exampleDir, 'screening_result.json');
  const layersPath = path.join(exampleDir, 'data_layers.json');
  if (!fs.existsSync(resultPath) || !fs.existsSync(layersPath)) return;
  const errors = findingsEvaluationErrors({
    policies: readJson(path.join(exampleDir, 'policy_statements.json')),
    layers: readJson(layersPath),
    result: readJson(resultPath)
  });
  if (errors.length) throw new Error(`${label}/screening_result.json: ${errors.join('; ')}`);
}

// Schema rules the examples do not exercise on their own.
function validateServiceSchemaRules(ajv, schemas) {
  const registryValidator = ajv.getSchema(schemas.get('catalogue-registry.schema.json').$id);
  const serviceValidator = ajv.getSchema(schemas.get('screening-service.schema.json').$id);
  const layerValidator = ajv.getSchema(schemas.get('data-layer.schema.json').$id);
  const registry = readJson(path.join(geoDir, 'example-data', 'catalogue_registry.json'));
  const services = readJson(path.join(geoDir, 'guides', 'ce-document-text', 'screening_services.json'));
  const layer = readJson(path.join(geoDir, 'guides', 'ce-document-text', 'data_layers.json'))[0];
  const withEndpoint = endpoint => ({ ...layer, screening_endpoints: [endpoint] });
  const keyed = { scheme: 'api_key', location: 'header', name: 'X-API-Key', credential_ref: 'example' };

  expectValid(registryValidator, { ...registry, screening_services: services }, 'Registry with screening services');
  expectValid(
    serviceValidator,
    { ...services[0], auth: 'api_key', auth_details: keyed },
    'Service with API key details'
  );
  expectInvalid(
    serviceValidator,
    { ...services[0], auth: 'api_key', auth_details: { scheme: 'api_key' } },
    'API key details without a location and name'
  );
  expectInvalid(
    serviceValidator,
    { ...services[0], auth: 'oauth2', auth_details: { scheme: 'oauth2_client_credentials' } },
    'OAuth details without a token URL'
  );
  expectInvalid(
    serviceValidator,
    { ...services[0], auth_details: { ...keyed, api_key: 'not-allowed' } },
    'Authentication details holding a key'
  );
  expectValid(
    layerValidator,
    withEndpoint({ type: 'custom', url: 'https://example.gov/screen', auth: 'api_key', auth_details: keyed }),
    'Screening endpoint with its own URL and authentication'
  );
  expectInvalid(layerValidator, withEndpoint({ type: 'custom' }), 'Screening endpoint with no URL or service');
}

/**
 * Return the cross-record errors for shared screening services: the service a
 * layer names must exist, two layers on one service need different response
 * keys, and a result's service calls must agree with its layer results.
 * services is null when the example has no list to check against.
 */
function screeningServiceErrors({ services, layers, result }) {
  const errors = [];
  const serviceIds = new Set();
  for (const service of services || []) {
    if (serviceIds.has(service.service_id)) errors.push(`duplicate service_id "${service.service_id}"`);
    serviceIds.add(service.service_id);
  }

  const keys = new Set();
  const layerServices = new Map();
  for (const layer of layers) {
    const named = new Set();
    for (const endpoint of layer.screening_endpoints || []) {
      if (endpoint.service_id === undefined) continue;
      named.add(endpoint.service_id);
      if (services && !serviceIds.has(endpoint.service_id)) {
        errors.push(`${layer.data_layer_id}: no screening service "${endpoint.service_id}"`);
      }
      if (endpoint.response_key === undefined) continue;
      const key = JSON.stringify([endpoint.service_id, endpoint.response_key]);
      if (keys.has(key)) {
        errors.push(`${layer.data_layer_id}: response_key "${endpoint.response_key}" is used twice on ${endpoint.service_id}`);
      }
      keys.add(key);
    }
    layerServices.set(layer.data_layer_id, named);
  }

  const calls = new Map();
  for (const call of (result && result.service_calls) || []) {
    if (calls.has(call.call_id)) errors.push(`duplicate call_id "${call.call_id}"`);
    calls.set(call.call_id, call);
    if (services && !serviceIds.has(call.service_id)) {
      errors.push(`service call ${call.call_id}: no screening service "${call.service_id}"`);
    }
  }
  for (const layerResult of (result && result.layers) || []) {
    const callId = layerResult.service_call_id;
    if (callId === undefined || callId === null) continue;
    const call = calls.get(callId);
    const id = layerResult.data_layer_id || layerResult.catalogue_entry_id;
    if (!call) {
      errors.push(`${id}: no service call "${callId}"`);
      continue;
    }
    const named = layerServices.get(layerResult.data_layer_id);
    if (named && !named.has(call.service_id)) {
      errors.push(`${id}: service call ${callId} is for ${call.service_id}, which the layer does not name`);
    }
    if (call.status === 'error' && layerResult.status !== 'error') {
      errors.push(`${id}: service call ${callId} failed, so the layer status must be error`);
    }
  }
  return errors;
}

function validateScreeningServices(exampleDir) {
  const layersPath = path.join(exampleDir, 'data_layers.json');
  if (!fs.existsSync(layersPath)) return;
  const optional = name => {
    const filePath = path.join(exampleDir, name);
    return fs.existsSync(filePath) ? readJson(filePath) : null;
  };
  const registry = optional('catalogue_registry.json');
  const services = optional('screening_services.json') || (registry && registry.screening_services) || null;
  const errors = screeningServiceErrors({
    services,
    layers: readJson(layersPath),
    result: optional('screening_result.json')
  });
  if (errors.length) throw new Error(`${path.relative(annexDir, exampleDir)}: ${errors.join('; ')}`);
}

// The evidence each screening mode records in a layer's metrics (section 2.1
// of the standard).
const MODE_EVIDENCE = { features: 'intersects', answers: 'answer', findings: 'findings' };

/**
 * Return where a screening result's metrics do not match the screening mode
 * of the layer they are for. A layer without a mode may record either the
 * features or the answers shape, as before the field existed.
 */
function screeningModeErrors(layers, result) {
  const modes = new Map(layers.map(layer => [layer.data_layer_id, layer.screening_mode]));
  const errors = [];
  for (const layerResult of result.layers || []) {
    const mode = modes.get(layerResult.data_layer_id);
    const evidence = MODE_EVIDENCE[mode];
    if (!layerResult.metrics || !evidence) continue;
    if (layerResult.metrics[evidence] === undefined) {
      errors.push(`${layerResult.data_layer_id}: screening_mode ${mode} needs metrics.${evidence}`);
    }
  }
  return errors;
}

function validateScreeningModes(exampleDir) {
  const layersPath = path.join(exampleDir, 'data_layers.json');
  const resultPath = path.join(exampleDir, 'screening_result.json');
  if (!fs.existsSync(layersPath) || !fs.existsSync(resultPath)) return;
  const errors = screeningModeErrors(readJson(layersPath), readJson(resultPath));
  if (errors.length) throw new Error(`${path.relative(annexDir, resultPath)}: ${errors.join('; ')}`);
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
  console.log('Supporting data standard schemas and examples are valid.');
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  absenceMeans,
  annotationErrors,
  ceCatalogRuleErrors,
  findingsEvaluationErrors,
  inventoryResponseErrors,
  qualifierErrors,
  screeningModeErrors,
  screeningServiceErrors,
  tagErrors,
  tagVersionErrors,
  verticalOverlap,
  verticalOverlapErrors
};
