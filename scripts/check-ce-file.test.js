/**
 * Tests the CE file check (npm run check:ce) and keeps the guide to updating CE
 * data files honest: the files the standard ships pass, and broken files give
 * the messages the guide's "Common errors" table tells people to look for.
 */
const fs = require('fs');
const path = require('path');
const { checkCeText, main } = require('./check-ce-file');

const ceDir = path.join(__dirname, '..', 'src', 'data-standards-annex', 'ce-schema');
const guide = fs.readFileSync(path.join(ceDir, 'guides', 'ce-data-file-update-guide.md'), 'utf8');
const example = JSON.parse(fs.readFileSync(path.join(ceDir, 'example-data', 'categorical-exclusions.json'), 'utf8'));
const tagged = JSON.parse(
  fs.readFileSync(path.join(ceDir, 'example-data', 'categorical-exclusions-tagged.json'), 'utf8')
);
const copy = () => JSON.parse(JSON.stringify(example));
const copyTagged = () => JSON.parse(JSON.stringify(tagged));
const check = doc => checkCeText(JSON.stringify(doc));

// The message fragments the guide's Common errors table lists: every
// backticked text in the first column.
const commonErrors = guide
  .slice(guide.indexOf('## Common errors'))
  .split('\n')
  .filter(line => line.startsWith('| `'))
  .flatMap(line => [...line.split('|')[1].matchAll(/`([^`]+)`/g)].map(match => match[1].replace(/…/g, '')));

const expectGuideExplains = errors => {
  expect(errors.length).toBeGreaterThan(0);
  for (const error of errors) {
    const explained = commonErrors.some(fragment =>
      fragment.split('"').filter(Boolean).every(part => error.includes(part.trim()))
    );
    expect({ error, explained }).toEqual({ error, explained: true });
  }
};

describe('check-ce-file', () => {
  test.each([
    'example-data/categorical-exclusions.json',
    'example-data/categorical-exclusions-tagged.json',
    'worked-implementations/doe/source.json',
    'worked-implementations/epa/source.json'
  ])('%s passes', file => {
    expect(checkCeText(fs.readFileSync(path.join(ceDir, file), 'utf8'))).toEqual([]);
  });

  test('a file that is not JSON gets the guide\'s message', () => {
    expectGuideExplains(checkCeText('{"schema_version": "1.2",}'));
  });

  test('field errors come first, with the guide\'s messages', () => {
    const doc = copy();
    doc.published.last_updated = '11/01/2026';
    delete doc.agency.name;
    doc.agency.legal_reference.url = 'http://www.example.gov';
    expectGuideExplains(check(doc));
  });

  test('cross-record errors use the guide\'s messages', () => {
    const doc = copy();
    const tables = doc.categorical_exclusions;
    tables.exclusion_details.push({ ...tables.exclusion_details[0] });
    tables.exclusion_conditions.push({ ...tables.exclusion_conditions[0], source_exclusion_id: 'no-such-ce' });
    tables.exclusion_conditions.push({ ...tables.exclusion_conditions[0], condition_text: 'Different wording.' });
    tables.core_exclusions.push({ ...tables.core_exclusions[0] });
    expectGuideExplains(check(doc));
  });

  test('adoption errors use the guide\'s messages', () => {
    const doc = copy();
    doc.adopted_categorical_exclusions.push({ ...doc.adopted_categorical_exclusions[0] });
    const adopted = doc.categorical_exclusions.core_exclusions.find(core => core.adopted);
    adopted.adopted = false;
    expectGuideExplains(check(doc));
  });

  test('tag errors use the guide\'s messages', () => {
    const doc = copyTagged();
    const [first, second] = doc.categorical_exclusions.core_exclusions;
    doc.tags.push({ tag_id: 'facilities', name: 'Buildings' });
    first.tags.push({ tag_id: 'wetlands' });
    second.tags.push({ name: 'Trail work' }, { tag_id: 'recreation' });
    const errors = check(doc);
    expect(errors).toEqual([
      'tags[2]: duplicate tag_id "facilities"',
      'core_exclusions[0]: tag_id "wetlands" is not defined in tags',
      'core_exclusions[1]: lists tag "Trail work" twice',
      'core_exclusions[1]: lists tag_id "recreation" twice'
    ]);
    expectGuideExplains(errors);
  });

  test('a tag with both tag_id and name, or a bare string, gets the guide\'s message', () => {
    const doc = copyTagged();
    doc.categorical_exclusions.core_exclusions[0].tags = [{ tag_id: 'facilities', name: 'Facilities' }, 'recreation'];
    const errors = check(doc);
    expect(errors.join()).toMatch('/tags/0 must NOT have more than 1 properties');
    expectGuideExplains(errors);
  });

  test('tags in a file below 1.3 say which version they need', () => {
    const doc = copyTagged();
    doc.schema_version = '1.2';
    const errors = check(doc);
    expect(errors).toEqual([
      'tags need schema_version "1.3"; this file declares "1.2"',
      'core_exclusions[0]: tags need schema_version "1.3"; this file declares "1.2"',
      'core_exclusions[1]: tags need schema_version "1.3"; this file declares "1.2"'
    ]);
    expectGuideExplains(errors);
  });

  test('a 1.3 file needs no tags, and the 1.2 example passes as 1.3', () => {
    const doc = copyTagged();
    delete doc.tags;
    doc.categorical_exclusions.core_exclusions.forEach(core => delete core.tags);
    expect(check(doc)).toEqual([]);
    expect(check({ ...copy(), schema_version: '1.3' })).toEqual([]);
  });

  test('lists of the wrong type give errors, not a crash', () => {
    const doc = copyTagged();
    doc.schema_version = '1.2';
    doc.categorical_exclusions.core_exclusions = { tags: [] };
    doc.tags = 'facilities';
    const errors = check(doc);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join()).toMatch('tags need schema_version "1.3"');
  });

  test('the command prints OK or FAILED and sets the exit code', () => {
    const lines = [];
    const log = (...args) => lines.push(args.join(' '));
    expect(main([path.join(ceDir, 'example-data', 'categorical-exclusions.json')], log)).toBe(0);
    expect(lines).toEqual(['OK']);
    expect(main([], log)).toBe(2);
  });

  test('the guide uses the npm script that runs this check', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    expect(pkg.scripts['check:ce']).toBe('node scripts/check-ce-file.js');
    expect(guide).toContain('npm run check:ce -- path/to/source.json');
  });
});
