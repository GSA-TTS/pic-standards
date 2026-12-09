/**
 * The milestone taxonomy (src/milestone-taxonomy): its file is well formed,
 * its crosswalk to the Permitting Dashboard points at real types, and the
 * data validator holds milestones (tier 1 case events) to it.
 */
const fs = require('fs');
const path = require('path');
const Ajv = require('ajv');
const addFormats = require('ajv-formats');
const { checkMilestones, loadMilestoneTaxonomy, MILESTONE_STATUSES } = require('../scripts/validate-data');

const dir = path.join(__dirname, '..', 'src', 'milestone-taxonomy');
const taxonomy = loadMilestoneTaxonomy();
const ids = taxonomy.milestone_types.map(type => type.id);

function readCsv(file) {
  const rows = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const cells = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted && c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = !quoted;
      else if (c === ',' && !quoted) { cells.push(cell); cell = ''; }
      else cell += c;
    }
    cells.push(cell);
    rows.push(cells);
  }
  const [header, ...body] = rows;
  return body.map(cells => Object.fromEntries(header.map((name, i) => [name, cells[i]])));
}

function milestone(overrides) {
  return { case_event: [{ id: 1, tier: 1, type: 'application_complete', status: 'completed', ...overrides }] };
}

describe('milestone taxonomy file', () => {
  test('matches its JSON Schema', () => {
    const ajv = new Ajv({ strict: true, allErrors: true });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(fs.readFileSync(path.join(dir, 'milestone-types.schema.json'), 'utf8')));
    expect(validate(taxonomy) ? [] : validate.errors).toEqual([]);
  });

  test('type and category IDs are unique, and every type is in a category', () => {
    const categories = taxonomy.categories.map(category => category.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(categories).size).toBe(categories.length);
    for (const type of taxonomy.milestone_types) expect(categories).toContain(type.category);
    for (const category of categories) expect(taxonomy.milestone_types.some(type => type.category === category)).toBe(true);
  });

  test('a deprecated type names its version and any replacement exists', () => {
    for (const type of taxonomy.milestone_types.filter(t => t.status === 'deprecated')) {
      expect(type.deprecated_in).toBeDefined();
      if (type.replaced_by) expect(ids).toContain(type.replaced_by);
    }
  });

  test('covers the kinds of milestone the BAAJA brief lists', () => {
    for (const id of [
      'pre_application_meeting', 'application_complete', 'information_requested', 'review_level_determined',
      'ce_determination', 'comment_period_opened', 'deadline_extended', 'authorization_decision',
      'application_withdrawn', 'process_terminated', 'notice_to_proceed_issued'
    ]) expect(ids).toContain(id);
    expect(taxonomy.milestone_types.find(t => t.id === 'authorization_decision').outcome_values).toContain('denied');
  });
});

describe('Permitting Dashboard crosswalk', () => {
  const rows = readCsv(path.join(dir, 'permitting-dashboard-crosswalk.csv'));

  test('lists each Dashboard type once and maps it to a taxonomy type', () => {
    const codes = rows.map(row => row.dashboard_milestone_type);
    expect(new Set(codes).size).toBe(codes.length);
    for (const row of rows) {
      if (row.dashboard_milestone_type === 'optional_milestone') expect(row.milestone_type).toBe('');
      else expect(ids).toContain(row.milestone_type);
    }
  });

  test('maps the initial application milestone of every authorization to one type', () => {
    const initial = ['milestone_std_initial_app', 'milestone_bridge_app_rec', 'milestone_402_initial_app', 'usace_pcn_recieved', 'milestone_rec_easm'];
    expect(new Set(rows.filter(row => initial.includes(row.dashboard_milestone_type)).map(row => row.milestone_type))).toEqual(new Set(['application_received']));
  });
});

describe('milestone check in validate:data', () => {
  test('accepts taxonomy types, agency types and lower-tier events with their own codes', () => {
    expect(checkMilestones(milestone({}), taxonomy)).toEqual([]);
    expect(checkMilestones(milestone({ type: 'x-usace:pcn_verification', status: 'planned' }), taxonomy)).toEqual([]);
    expect(checkMilestones(milestone({ tier: 2, type: 'scoping_complete', status: 'pending' }), taxonomy)).toEqual([]);
  });

  test('rejects an unknown type, a non-milestone status and an outcome outside the list', () => {
    expect(checkMilestones(milestone({ type: 'NOI' }), taxonomy)).toEqual([expect.stringMatching(/type "NOI"/)]);
    expect(checkMilestones(milestone({ type: 'x-USACE:Thing' }), taxonomy)).toHaveLength(1);
    expect(checkMilestones(milestone({ status: 'Complete' }), taxonomy)).toEqual([expect.stringMatching(/status "Complete"/)]);
    expect(checkMilestones(milestone({ type: 'authorization_decision', outcome: 'maybe' }), taxonomy)).toEqual([expect.stringMatching(/outcome "maybe"/)]);
  });

  test('the sample data has planned, revised and completed milestones with baseline and target dates', () => {
    const sample = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'json', 'all_entities.json'), 'utf8'));
    expect(checkMilestones(sample, taxonomy)).toEqual([]);
    const milestones = sample.case_event.filter(event => event.tier === 1);
    expect(milestones.every(event => MILESTONE_STATUSES.includes(event.status))).toBe(true);
    expect(milestones.some(event => event.status === 'planned')).toBe(true);
    expect(milestones.some(event => event.status === 'completed' && event.baseline_date !== event.target_date)).toBe(true);
  });
});
