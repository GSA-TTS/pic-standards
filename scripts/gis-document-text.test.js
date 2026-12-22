const fs = require('fs');
const path = require('path');
const Ajv2020 = require('ajv/dist/2020');
const addFormats = require('ajv-formats');
const { catalogTextErrors, documentFields, placeholders, renderText } = require('./gis-document-text');

const geoDir = path.join(__dirname, '..', 'src', 'data-standards-annex', 'geospatial-schema');

const evaluation = (policyId, layerId, outcomes) => ({ policy_id: policyId, data_layer_id: layerId, outcomes });
const entry = (field, text, extra = {}) => ({ document: 'doc', field, text, ...extra });

describe('renderText', () => {
  test('replaces placeholders with values from the evaluation', () => {
    const context = { layer: { data_name: 'Wetlands' }, metrics: { feature_count: 2, proximity: [{ distance_m: 500 }] } };
    expect(renderText('{{layer.data_name}}: {{metrics.feature_count}} within {{ metrics.proximity.0.distance_m }} m', context)).toBe(
      'Wetlands: 2 within 500 m'
    );
  });

  test('renders a missing or null value as an empty string', () => {
    expect(renderText('[{{metrics.min_distance_m}}][{{policy.nothing.here}}]', { metrics: { min_distance_m: null } })).toBe('[][]');
  });

  test('lists the placeholders in a template', () => {
    expect(placeholders('{{a.b}} and {{ c }}')).toEqual(['a.b', 'c']);
  });
});

describe('documentFields', () => {
  const result = (...evaluations) => ({ layers: [], policy_evaluations: evaluations });
  const outcome = (code, ...documentText) => ({ outcome_code: code, document_text: documentText });

  test('append joins every text in policy evaluation order', () => {
    const fields = documentFields(
      result(evaluation('p1', 'l1', [outcome('a', entry('notes', 'first'))]), evaluation('p2', 'l2', [outcome('b', entry('notes', 'second'))])),
      {}
    );
    expect(fields).toEqual([
      { document: 'doc', field: 'notes', value: 'first\nsecond', sources: [{ policy_id: 'p1', outcome_code: 'a' }, { policy_id: 'p2', outcome_code: 'b' }] }
    ]);
  });

  test('set takes the highest priority, so one matched layer makes the field Yes', () => {
    const yesNo = (code, value, priority) => outcome(code, entry('present', value, { combine: 'set', priority }));
    const fields = documentFields(
      result(evaluation('p1', 'l1', [yesNo('no', 'No', 0)]), evaluation('p2', 'l2', [yesNo('yes', 'Yes', 2)]), evaluation('p3', 'l3', [yesNo('no', 'No', 0)])),
      {}
    );
    expect(fields).toEqual([{ document: 'doc', field: 'present', value: 'Yes', sources: [{ policy_id: 'p2', outcome_code: 'yes' }] }]);
  });

  test('set breaks a tie in favor of the first evaluation', () => {
    const fields = documentFields(
      result(
        evaluation('p1', 'l1', [outcome('a', entry('f', 'first', { combine: 'set' }))]),
        evaluation('p2', 'l2', [outcome('b', entry('f', 'second', { combine: 'set' }))])
      ),
      {}
    );
    expect(fields[0].value).toBe('first');
  });

  test('an evaluation with no emitted outcome contributes nothing', () => {
    expect(documentFields(result(evaluation('p1', 'l1', [])), {})).toEqual([]);
  });

  test('mixing combine modes for one field is an error', () => {
    expect(() =>
      documentFields(
        result(
          evaluation('p1', 'l1', [outcome('a', entry('f', 'x', { combine: 'set' }))]),
          evaluation('p2', 'l2', [outcome('b', entry('f', 'y'))])
        ),
        {}
      )
    ).toThrow('mixes combine modes');
  });

  test('an unknown combine mode is an error', () => {
    expect(() => documentFields(result(evaluation('p1', 'l1', [outcome('a', entry('f', 'x', { combine: 'apend' }))])), {})).toThrow(
      'Unsupported combine mode: apend'
    );
  });

  test('a document and field that share a dotted name with another pair stay separate', () => {
    const fields = documentFields(
      result(
        evaluation('p1', 'l1', [
          outcome('a', { document: 'a.b', field: 'c', text: 'one', combine: 'set' }, { document: 'a', field: 'b.c', text: 'two' })
        ])
      ),
      {}
    );
    expect(fields.map(({ document, field, value }) => [document, field, value])).toEqual([['a.b', 'c', 'one'], ['a', 'b.c', 'two']]);
  });

  test('uses the layer result and catalogue records for placeholders', () => {
    const fields = documentFields(
      {
        layers: [{ data_layer_id: 'l1', status: 'error', message: 'Service timed out', metrics: null }],
        policy_evaluations: [evaluation('p1', 'l1', [outcome('x', entry('f', '{{layer.data_name}} ({{policy.reference}}): {{result.message}}'))])]
      },
      { policies: [{ policy_id: 'p1', reference: 'EO 11990' }], layers: [{ data_layer_id: 'l1', data_name: 'Wetlands' }] }
    );
    expect(fields[0].value).toBe('Wetlands (EO 11990): Service timed out');
  });
});

describe('for_each', () => {
  const findings = [
    { name: 'Springsnail', resource_type: 'listed_species', status: 'endangered' },
    { name: 'Warbler', resource_type: 'migratory_bird', status: null },
    { name: 'Milkvetch', resource_type: 'listed_species', status: 'candidate' }
  ];
  const result = (metrics, ...entries) => ({
    layers: [{ data_layer_id: 'inventory', status: 'warning', metrics }],
    policy_evaluations: [evaluation('p1', 'inventory', [{ outcome_code: 'found', document_text: entries }])]
  });
  const each = (text, extra = {}) => entry('species', text, { for_each: 'metrics.findings', ...extra });

  test('renders the text once for each item, on its own line, from one source', () => {
    const fields = documentFields(result({ findings }, each('{{item.name}} ({{layer.data_name}})')), {
      layers: [{ data_layer_id: 'inventory', data_name: 'Inventory' }]
    });
    expect(fields).toEqual([
      {
        document: 'doc',
        field: 'species',
        value: 'Springsnail (Inventory)\nWarbler (Inventory)\nMilkvetch (Inventory)',
        sources: [{ policy_id: 'p1', outcome_code: 'found' }]
      }
    ]);
  });

  test('where keeps the items that match every key, by value or list of values', () => {
    const where = { resource_type: 'listed_species', status: ['endangered', 'threatened'] };
    const fields = documentFields(result({ findings }, each('{{item.name}}: {{item.status}}', { where })), {});
    expect(fields[0].value).toBe('Springsnail: endangered');
  });

  test('no matching item, an empty list or a missing list contributes nothing', () => {
    const none = each('{{item.name}}', { where: { resource_type: 'critical_habitat' } });
    expect(documentFields(result({ findings }, none), {})).toEqual([]);
    expect(documentFields(result({ findings: [] }, each('{{item.name}}')), {})).toEqual([]);
    expect(documentFields(result(null, each('{{item.name}}')), {})).toEqual([]);
    expect(documentFields(result({ findings }, none, entry('species', 'Other text')), {})[0].value).toBe('Other text');
  });

  test('for_each with set is an error', () => {
    expect(() => documentFields(result({ findings }, each('{{item.name}}', { combine: 'set' })), {})).toThrow('needs combine append');
    const policies = [{ policy_id: 'p1', outcomes: [{ outcome_code: 'found', document_text: [each('{{item.name}}', { combine: 'set' })] }] }];
    expect(catalogTextErrors(policies).join()).toMatch('for_each needs combine append');
  });

  test('item placeholders are allowed only with for_each', () => {
    const policies = text => [{ policy_id: 'p1', outcomes: [{ outcome_code: 'found', document_text: [text] }] }];
    expect(catalogTextErrors(policies(each('{{item.name}}')))).toEqual([]);
    expect(catalogTextErrors(policies(entry('species', '{{item.name}}'))).join()).toMatch('placeholder {{item.name}} must start with');
  });
});

describe('catalogTextErrors', () => {
  test('rejects placeholders outside policy, layer, metrics and result', () => {
    const policies = [{ policy_id: 'p', outcomes: [{ outcome_code: 'o', document_text: [entry('f', '{{project.title}}')] }] }];
    expect(catalogTextErrors(policies).join()).toMatch('must start with');
  });

  test('rejects a field that uses two combine modes across the catalogue', () => {
    const policies = [
      { policy_id: 'p1', outcomes: [{ outcome_code: 'o', document_text: [entry('f', 'Yes', { combine: 'set' })] }] },
      { policy_id: 'p2', outcomes: [{ outcome_code: 'o', document_text: [entry('f', 'text')] }] }
    ];
    expect(catalogTextErrors(policies).join()).toMatch('conflicts with set');
  });

  test('does not confuse pairs that share a dotted name', () => {
    const documentText = [{ document: 'a.b', field: 'c', text: 'Yes', combine: 'set' }, { document: 'a', field: 'b.c', text: 'text' }];
    expect(catalogTextErrors([{ policy_id: 'p', outcomes: [{ outcome_code: 'o', document_text: documentText }] }])).toEqual([]);
  });
});

describe('screening result schema', () => {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  for (const name of ['common-jsonlogic', 'policy-outcome', 'inventory-response', 'vertical-extent', 'screening-result']) {
    ajv.addSchema(JSON.parse(fs.readFileSync(path.join(geoDir, `${name}.schema.json`), 'utf8')));
  }
  const validate = ajv.getSchema('https://example.org/schemas/screening-result.schema.json');
  const withMetrics = metrics => ({
    project_id: 'p',
    catalogue_versions: { c: 'v1' },
    footprint: { type: 'Feature', crs: 'EPSG:4326', geometry: {} },
    layers: [{ catalogue_entry_id: 'l', data_layer_id: 'l', catalogue_ids: ['c'], screening_readiness: 'ready', status: 'ok', metrics }]
  });

  test('accepts feature metrics, or an answer from a question-style service', () => {
    expect(validate(withMetrics({ intersects: false, feature_count: 0 }))).toBe(true);
    expect(validate(withMetrics({ answer: { value: 'no', question: 'Within 0.1 miles of a wetland?', distance_m: 160.9, source: 'nepassist:NWIWetlands' } }))).toBe(true);
  });

  test('rejects metrics with neither, and an answer that is not yes or no', () => {
    expect(validate(withMetrics({ intersect_area_m2: 10 }))).toBe(false);
    expect(validate(withMetrics({ answer: { value: 'ondemand' } }))).toBe(false);
  });
});
