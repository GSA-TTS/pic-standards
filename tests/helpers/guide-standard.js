/**
 * The version of the standard the implementation guide is written against:
 * version 1.3, as the generated JSON Schema and schema-v1.3.0.sql define it.
 */
const fs = require('fs');
const path = require('path');
const { files } = require('../../scripts/sync-supabase');

const databaseDir = path.join(__dirname, '..', '..', 'src', 'database');

// The standard's JSON Schema, including the identifier definition.
const standardSchema = () => JSON.parse(fs.readFileSync(files.jsonSchema, 'utf8'));

// Loads the 1.3 schema into an empty database.
async function loadStandard(db) {
  await db.query(fs.readFileSync(path.join(databaseDir, 'schema-v1.3.0.sql'), 'utf8'));
}

module.exports = { standardSchema, loadStandard };
