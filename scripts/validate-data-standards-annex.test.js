const fs = require('fs');
const path = require('path');
const {
  absenceMeans,
  annotationErrors,
  ceCatalogRuleErrors,
  findingsEvaluationErrors,
  inventoryResponseErrors,
  qualifierErrors,
  screeningModeErrors,
  screeningServiceErrors,
  tagErrors,
  verticalOverlap,
  verticalOverlapErrors
} = require('./validate-data-standards-annex');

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

describe('Geospatial screening modes', () => {
  const layers = [
    { data_layer_id: 'wetlands', screening_mode: 'features' },
    { data_layer_id: 'nrhp', screening_mode: 'answers' },
    { data_layer_id: 'legacy' }
  ];
  const result = metrics => ({ layers: [{ data_layer_id: metrics.id, metrics: metrics.metrics }] });

  test('accept metrics that match the layer mode, and layers without a mode', () => {
    expect(screeningModeErrors(layers, result({ id: 'wetlands', metrics: { intersects: false, feature_count: 0 } }))).toEqual([]);
    expect(screeningModeErrors(layers, result({ id: 'nrhp', metrics: { answer: { value: 'no' } } }))).toEqual([]);
    expect(screeningModeErrors(layers, result({ id: 'legacy', metrics: { answer: { value: 'no' } } }))).toEqual([]);
    expect(screeningModeErrors(layers, result({ id: 'nrhp', metrics: null }))).toEqual([]);
  });

  test('reject metrics of another mode', () => {
    expect(screeningModeErrors(layers, result({ id: 'nrhp', metrics: { intersects: true, feature_count: 1 } })).join()).toMatch(
      'screening_mode answers needs metrics.answer'
    );
    expect(screeningModeErrors(layers, result({ id: 'wetlands', metrics: { answer: { value: 'yes' } } })).join()).toMatch(
      'screening_mode features needs metrics.intersects'
    );
  });
});

describe('Shared screening services', () => {
  const guideDir = path.join(__dirname, '..', 'src', 'data-standards-annex', 'geospatial-schema', 'guides', 'ce-document-text');
  const read = name => JSON.parse(fs.readFileSync(path.join(guideDir, name), 'utf8'));
  const guide = () => ({
    services: read('screening_services.json'),
    layers: read('data_layers.json'),
    result: read('screening_result.json')
  });

  test('accept the NEPAssist guide', () => {
    expect(screeningServiceErrors(guide())).toEqual([]);
  });

  test('reject a service that is not defined, and a repeated response key', () => {
    const missing = guide();
    missing.layers[0].screening_endpoints[0].service_id = 'missing';
    expect(screeningServiceErrors(missing).join()).toMatch('no screening service "missing"');

    const repeated = guide();
    repeated.layers[1].screening_endpoints[0].response_key = repeated.layers[0].screening_endpoints[0].response_key;
    expect(screeningServiceErrors(repeated).join()).toMatch('is used twice on nepassist');
  });

  test('reject a result that disagrees with its service calls', () => {
    const unknownCall = guide();
    unknownCall.result.layers[0].service_call_id = 'missing';
    expect(screeningServiceErrors(unknownCall).join()).toMatch('no service call "missing"');

    const failed = guide();
    failed.result.service_calls[0].status = 'error';
    expect(screeningServiceErrors(failed).join()).toMatch('failed, so the layer status must be error');
  });
});

describe('Inventory screening', () => {
  const guideDir = path.join(__dirname, '..', 'src', 'data-standards-annex', 'geospatial-schema', 'guides', 'inventory-screening');
  const read = name => JSON.parse(fs.readFileSync(path.join(guideDir, name), 'utf8'));
  const guide = () => ({
    policies: read('policy_statements.json'),
    layers: read('data_layers.json'),
    result: read('screening_result.json')
  });
  const completeness = {
    absence_means: 'unknown',
    by_resource_type: [{ resource_type: 'listed_species', absence_means: 'no' }]
  };

  test('absence means no only when every tested resource type says so', () => {
    expect(absenceMeans(completeness, ['listed_species'])).toBe('no');
    expect(absenceMeans(completeness, ['listed_species', 'migratory_bird'])).toBe('unknown');
    expect(absenceMeans(completeness, [])).toBe('unknown');
    expect(absenceMeans({ absence_means: 'no' }, undefined)).toBe('no');
    expect(absenceMeans({ absence_means: 'no', by_resource_type: [{ resource_type: 'x', absence_means: 'unknown' }] })).toBe(
      'unknown'
    );
    expect(absenceMeans(undefined, ['listed_species'])).toBe('unknown');
  });

  test('accept the guide, and reject a non-match where absence is unknown', () => {
    expect(findingsEvaluationErrors(guide())).toEqual([]);

    const inferred = guide();
    const birds = inferred.result.policy_evaluations.find(item => item.policy_id === 'migratory-birds-present');
    birds.evaluation_state = 'completed';
    birds.condition_matched = false;
    expect(findingsEvaluationErrors(inferred).join()).toMatch('a non-match must be indeterminate');
  });

  test('reject a response that says no for a resource type an error affects', () => {
    const response = read('inventory-response-heritage.json');
    expect(inventoryResponseErrors(response)).toEqual([]);
    response.completeness.by_resource_type[0].absence_means = 'no';
    expect(inventoryResponseErrors(response).join()).toMatch('absence_means must be unknown');
  });
});

describe('Inventory screening OpenAPI description', () => {
  test('is a valid OpenAPI document that uses the request and response schemas', async () => {
    const SwaggerParser = require('@apidevtools/swagger-parser');
    const api = await SwaggerParser.validate(
      path.join(__dirname, '..', 'src', 'data-standards-annex', 'geospatial-schema', 'inventory-screening.openapi.yaml')
    );
    const screen = api.paths['/screen'].post;
    expect(screen.requestBody.content['application/json'].schema.title).toBe('InventoryScreeningRequest');
    expect(screen.responses['200'].content['application/json'].schema.required).toContain('completeness');
  });
});

describe('Vertical extent', () => {
  const guideDir = path.join(__dirname, '..', 'src', 'data-standards-annex', 'geospatial-schema', 'guides', 'marine-screening');
  const read = name => JSON.parse(fs.readFileSync(path.join(guideDir, name), 'utf8'));
  const guide = () => ({
    policies: read('policy_statements.json'),
    layers: read('data_layers.json'),
    result: read('screening_result.json')
  });
  const range = (min, max, extra = {}) => ({ min, max, vertical_datum: 'MLLW', units: 'm', positive: 'down', ...extra });

  test('compare zones, then ranges', () => {
    expect(verticalOverlap({ zones: ['seafloor'] }, { zones: ['seafloor', 'subseafloor'] })).toBe(true);
    expect(verticalOverlap({ zones: ['seafloor'] }, { zones: ['surface', 'water_column'] })).toBe(false);
    expect(verticalOverlap({ zones: ['seafloor'], ...range(18, 42) }, { zones: ['seafloor'], ...range(40, 90) })).toBe(true);
    expect(verticalOverlap({ zones: ['seafloor'], ...range(18, 42) }, { zones: ['seafloor'], ...range(60, 90) })).toBe(false);
    expect(verticalOverlap({ zones: ['seafloor'], ...range(18, 42) }, { zones: ['seafloor'] })).toBe(true);
  });

  test('missing or incomparable vertical extent is unknown, not no overlap', () => {
    expect(verticalOverlap(undefined, { zones: ['seafloor'] })).toBeNull();
    expect(verticalOverlap({ zones: ['seafloor'] }, null)).toBeNull();
    expect(
      verticalOverlap({ zones: ['seafloor'], ...range(18, 42) }, { zones: ['seafloor'], ...range(60, 300, { units: 'ft' }) })
    ).toBeNull();
    expect(
      verticalOverlap({ zones: ['seafloor'], ...range(18, 42) }, { zones: ['seafloor'], ...range(18, 42, { vertical_datum: 'MSL' }) })
    ).toBeNull();
  });

  test('accept the marine guide, and reject a wrong or inferred overlap', () => {
    expect(verticalOverlapErrors(guide())).toEqual([]);

    const wrong = guide();
    wrong.result.layers.find(layer => layer.data_layer_id === 'pelagic-species-area').metrics.vertical_overlap = true;
    expect(verticalOverlapErrors(wrong).join()).toMatch('pelagic-species-area: vertical_overlap should be false');

    const inferred = guide();
    const coral = inferred.result.policy_evaluations.find(item => item.data_layer_id === 'deep-coral-area');
    coral.evaluation_state = 'completed';
    coral.condition_matched = false;
    expect(verticalOverlapErrors(inferred).join()).toMatch('must be indeterminate');
  });
});
