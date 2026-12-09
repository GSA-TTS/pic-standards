/**
 * Validate JSON or YAML data files against the NEPA data standard
 * (src/jsonschema/nepa.schema.json), and check that each milestone (a case
 * event with tier 1) uses a type from the milestone taxonomy
 * (src/milestone-taxonomy/milestone-types.json) and a milestone status.
 *
 *   node scripts/validate-data.js FILE...
 *
 * With no files, validates the samples in src/json and src/yaml. Exits non-zero
 * if any file is invalid.
 */
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const root = path.join(__dirname, '..');
const defaultFiles = ['src/json/all_entities.json', 'src/yaml/all_entities.yaml'].map(file => path.join(root, file));

function loadSchemaValidator() {
  const ajv = new Ajv({ strict: true, allErrors: true });
  addFormats(ajv);
  return ajv.compile(JSON.parse(fs.readFileSync(path.join(root, 'src', 'jsonschema', 'nepa.schema.json'), 'utf8')));
}

const MILESTONE_STATUSES = ['planned', 'in progress', 'paused', 'completed', 'cancelled', 'not applicable'];

function loadMilestoneTaxonomy() {
  return JSON.parse(fs.readFileSync(path.join(root, 'src', 'milestone-taxonomy', 'milestone-types.json'), 'utf8'));
}

/** Return error messages for the milestones (tier 1 case events) in a data document. */
function checkMilestones(data, taxonomy = loadMilestoneTaxonomy()) {
  const types = new Map(taxonomy.milestone_types.map(type => [type.id, type]));
  const extension = new RegExp(taxonomy.extension_pattern);
  const errors = [];
  const events = Array.isArray(data?.case_event) ? data.case_event : [];
  events.forEach((event, index) => {
    if (!event || Number(event.tier) !== 1) return;
    const at = `/case_event/${index}`;
    const type = types.get(event.type);
    if (!type && !extension.test(event.type ?? '')) {
      errors.push(`${at}/type "${event.type}" is not a milestone type or an agency type (x-<agency>:<code>)`);
    }
    if (!MILESTONE_STATUSES.includes(event.status)) {
      errors.push(`${at}/status "${event.status}" is not a milestone status (${MILESTONE_STATUSES.join(', ')})`);
    }
    if (type?.outcome_values && event.status === 'completed' && event.outcome != null && !type.outcome_values.includes(event.outcome)) {
      errors.push(`${at}/outcome "${event.outcome}" is not one of ${type.outcome_values.join(', ')} for ${type.id}`);
    }
  });
  return errors;
}

function readData(file) {
  const text = fs.readFileSync(file, 'utf8');
  return /\.ya?ml$/i.test(file) ? yaml.load(text) : JSON.parse(text);
}

/** Return the error messages for one file; an empty list means it is valid. */
function validateFile(validate, file) {
  let data;
  try {
    data = readData(file);
  } catch (error) {
    return [`cannot read: ${error.message}`];
  }
  const errors = validate(data) ? [] : validate.errors.map(error => `${error.instancePath || '/'} ${error.message}`);
  return errors.concat(checkMilestones(data));
}

function main(argv = process.argv.slice(2)) {
  const validate = loadSchemaValidator();
  const targets = argv.length ? argv.map(file => path.resolve(file)) : defaultFiles;
  let invalid = 0;
  for (const file of targets) {
    const errors = validateFile(validate, file);
    const label = path.relative(process.cwd(), file);
    if (errors.length) {
      invalid++;
      console.log(`✗ ${label}`);
      errors.forEach(error => console.log(`    ${error}`));
    } else {
      console.log(`✓ ${label}`);
    }
  }
  if (invalid) process.exitCode = 1;
}

if (require.main === module) main();

module.exports = { loadSchemaValidator, validateFile, checkMilestones, loadMilestoneTaxonomy, MILESTONE_STATUSES };
