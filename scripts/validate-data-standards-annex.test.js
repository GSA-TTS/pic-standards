const fs = require('fs');
const path = require('path');
const { annotationErrors, ceCatalogRuleErrors, qualifierErrors, tagErrors } = require('./validate-data-standards-annex');

const example = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, '..', 'src', 'data-standards-annex', 'ce-schema', 'example-data', 'categorical-exclusions.json'),
    'utf8'
  )
);
const copy = () => JSON.parse(JSON.stringify(example));

describe('CE catalog cross-record rules', () => {
  test('accept the example catalog', () => {
    expect(ceCatalogRuleErrors(example)).toEqual([]);
  });

  test('reject duplicate core identifiers', () => {
    const catalog = copy();
    catalog.categorical_exclusions.core_exclusions.push({ ...catalog.categorical_exclusions.core_exclusions[0] });
    expect(ceCatalogRuleErrors(catalog).join()).toMatch('duplicate source_exclusion_id');
  });

  test('reject child rows for a missing exclusion and a second detail', () => {
    const catalog = copy();
    catalog.categorical_exclusions.exclusion_conditions[0].source_exclusion_id = 'missing';
    catalog.categorical_exclusions.exclusion_details.push({ source_exclusion_id: 'EDNR-0001' });
    const errors = ceCatalogRuleErrors(catalog).join();
    expect(errors).toMatch('no core exclusion "missing"');
    expect(errors).toMatch('more than one detail');
  });

  test('require adoption records and adopted core rows to match', () => {
    const missingLineage = copy();
    missingLineage.adopted_categorical_exclusions = [];
    expect(ceCatalogRuleErrors(missingLineage).join()).toMatch('has no adoption record');

    const notAdopted = copy();
    notAdopted.categorical_exclusions.core_exclusions[3].adopted = false;
    expect(ceCatalogRuleErrors(notAdopted).join()).toMatch('is not marked adopted');
  });

  test('reject effective dates in the wrong order', () => {
    const catalog = copy();
    catalog.adopted_categorical_exclusions[0].effective_to = '2025-01-01';
    expect(ceCatalogRuleErrors(catalog).join()).toMatch('effective_from is after effective_to');
  });
});

describe('Shared qualifier definitions', () => {
  const row = { source_exclusion_id: 'ce-1', condition_id: 'c-1', condition_text: 'Text.' };

  test('accept the same definition on several exclusions', () => {
    expect(qualifierErrors([row, { ...row, source_exclusion_id: 'ce-2' }], 'condition_id', 't')).toEqual([]);
  });

  test('reject a shared ID with different text, and a repeated pair', () => {
    expect(
      qualifierErrors([row, { ...row, source_exclusion_id: 'ce-2', condition_text: 'Other.' }], 'condition_id', 't')
    ).toHaveLength(1);
    expect(qualifierErrors([row, row], 'condition_id', 't').join()).toMatch('twice');
  });
});

describe('Deletion marks', () => {
  const mark = (start, end, text) => ({ type: 'deletion', start, end, text });

  test('count Unicode code points, not UTF-16 units', () => {
    expect(annotationErrors('😀 Coast Guard', [mark(2, 13, 'Coast Guard')], 'row')).toEqual([]);
  });

  test('reject marks that do not match, overlap, or run past the text', () => {
    expect(annotationErrors('Coast Guard', [mark(0, 5, 'Guard')], 'row')).toHaveLength(1);
    expect(annotationErrors('Coast Guard', [mark(0, 5, 'Coast'), mark(3, 5, 'st')], 'row')).toHaveLength(1);
    expect(annotationErrors('Coast', [mark(0, 9, 'Coast')], 'row')).toHaveLength(1);
  });
});

describe('Agency tags', () => {
  const catalog = (definitions, coreTags) => ({
    tags: definitions.map(id => ({ tag_id: id, name: id })),
    categorical_exclusions: { core_exclusions: [{ source_exclusion_id: 'ce-1', tags: coreTags }] }
  });

  test('accept defined and free-text tags, and files without tags', () => {
    expect(tagErrors(catalog(['a'], [{ tag_id: 'a' }, { name: 'a' }]))).toEqual([]);
    expect(tagErrors({ categorical_exclusions: { core_exclusions: [{ source_exclusion_id: 'ce-1' }] } })).toEqual([]);
  });

  test('reject undefined and duplicate tag IDs, and a tag listed twice', () => {
    expect(tagErrors(catalog([], [{ tag_id: 'a' }])).join()).toMatch('is not defined in tags');
    expect(tagErrors(catalog(['a', 'a'], [])).join()).toMatch('duplicate tag_id "a"');
    expect(tagErrors(catalog(['a'], [{ tag_id: 'a' }, { tag_id: 'a' }])).join()).toMatch('twice');
    expect(tagErrors(catalog([], [{ name: 'x' }, { name: 'x' }])).join()).toMatch('lists tag "x" twice');
  });
});
