/**
 * Checks CE data files against the CE data standard: the JSON Schema in
 * src/data-standards-annex/ce-schema/ and the cross-record rules in section 5
 * of nepa_ce_catalog_standard.md.
 *
 *   npm run check:ce -- path/to/source.json [more files...]
 *
 * Prints OK, or one ERROR line per problem followed by FAILED, for each file.
 * Exits 1 if any file fails. Field errors are reported first; the rules about
 * how entries fit together run only once the fields are valid.
 */
const fs = require('fs');
const path = require('path');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const { ceCatalogRuleErrors, tagVersionErrors } = require('./validate-data-standards-annex');

const schemaPath = path.join(
  __dirname,
  '..',
  'src',
  'data-standards-annex',
  'ce-schema',
  'categorical-exclusions.schema.json'
);

function compileSchema() {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  return ajv.compile(JSON.parse(fs.readFileSync(schemaPath, 'utf8')));
}

// The schema's allOf entry that allows tags only in version 1.3.
const tagGatePath = (() => {
  const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
  const index = schema.allOf.findIndex(rule => rule.then && rule.then.properties && rule.then.properties.tags === false);
  if (index < 0) throw new Error(`${schemaPath} has no rule limiting tags to schema_version 1.3`);
  return `#/allOf/${index}/`;
})();

// Returns the problems with one file's text, as messages. An empty list means
// the file passes.
function checkCeText(text, validate = compileSchema()) {
  let file;
  try {
    file = JSON.parse(text);
  } catch (error) {
    return [`the file is not valid JSON: ${error.message}`];
  }
  if (validate(file)) return ceCatalogRuleErrors(file);
  // The schema reports tags in a file below 1.3 as "boolean schema is false";
  // say what is wrong instead.
  const versionErrors = file && typeof file === 'object' ? tagVersionErrors(file) : [];
  const fieldErrors = validate.errors
    .filter(error => !(versionErrors.length && error.schemaPath.startsWith(tagGatePath)))
    .map(error => `${error.instancePath || '/'} ${error.message}`);
  return [...versionErrors, ...fieldErrors];
}

function main(files, log = console.log) {
  if (!files.length) {
    log('Usage: npm run check:ce -- path/to/source.json [more files...]');
    return 2;
  }
  const validate = compileSchema();
  let failed = 0;
  for (const file of files) {
    if (files.length > 1) log(`== ${file}`);
    let errors;
    try {
      errors = checkCeText(fs.readFileSync(file, 'utf8'), validate);
    } catch (error) {
      errors = [`cannot read the file: ${error.message}`];
    }
    errors.forEach(error => log('ERROR', error));
    log(errors.length ? 'FAILED' : 'OK');
    if (errors.length) failed += 1;
  }
  return failed ? 1 : 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = { checkCeText, main };
