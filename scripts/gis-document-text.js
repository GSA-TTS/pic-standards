/**
 * Reference implementation of document text for the geospatial screening
 * catalogue (supporting data standards). A policy outcome may carry document_text
 * entries; when the outcome is emitted in a screening result, each entry's text
 * is rendered and combined into one value per document field.
 */

const PLACEHOLDER = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*)\s*\}\}/g;
const ROOTS = ['policy', 'layer', 'metrics', 'result'];
const ITEM_ROOT = 'item';

/** The placeholder paths used in a template, such as metrics.feature_count. */
function placeholders(text) {
  return [...text.matchAll(PLACEHOLDER)].map(match => match[1]);
}

function lookup(context, dottedPath) {
  return dottedPath.split('.').reduce((value, key) => (value == null ? undefined : value[key]), context);
}

function format(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(format).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** Replace every {{path}} with its value from the context; a missing value renders as ''. */
function renderText(text, context) {
  return text.replace(PLACEHOLDER, (_match, dottedPath) => format(lookup(context, dottedPath)));
}

/** Whether a list item has every value an entry's where asks for. */
function matchesWhere(item, where) {
  return Object.entries(where || {}).every(([key, allowed]) =>
    (Array.isArray(allowed) ? allowed : [allowed]).includes(item == null ? undefined : item[key])
  );
}

/**
 * The text of one document_text entry. With for_each, the text is rendered
 * once for each matching item of the list, one per line, and is null when
 * there is none, so the entry contributes nothing.
 */
function entryText(entry, context) {
  if (entry.for_each === undefined) return renderText(entry.text, context);
  const list = lookup(context, entry.for_each);
  const items = (Array.isArray(list) ? list : []).filter(item => matchesWhere(item, entry.where));
  if (!items.length) return null;
  return items.map(item => renderText(entry.text, { ...context, [ITEM_ROOT]: item })).join('\n');
}

/** One map key per document and field. A plain separator could make two pairs share a key. */
function fieldKey({ document, field }) {
  return JSON.stringify([document, field]);
}

/**
 * Fill document fields from a screening result.
 *
 * result:  a screening result (layers and policy_evaluations).
 * catalog: { policies: [policy statements], layers: [data layers] }, used to
 *          resolve policy.* and layer.* placeholders.
 *
 * append fields join every rendered text with a newline, in policy evaluation
 * order. An entry with for_each renders its text once for each matching item
 * of a list in the metrics, and nothing when there is none. set fields take the text with the highest priority (the first one on a
 * tie). Any other mode is an error. Returns one entry per document and field, in order of first use.
 */
function documentFields(result, catalog) {
  const policies = new Map((catalog.policies || []).map(policy => [policy.policy_id, policy]));
  const layers = new Map((catalog.layers || []).map(layer => [layer.data_layer_id, layer]));
  const layerResults = new Map((result.layers || []).filter(layer => layer.data_layer_id).map(layer => [layer.data_layer_id, layer]));
  const fields = new Map();

  for (const evaluation of result.policy_evaluations || []) {
    const layerResult = layerResults.get(evaluation.data_layer_id) || {};
    const context = {
      policy: policies.get(evaluation.policy_id) || {},
      layer: layers.get(evaluation.data_layer_id) || {},
      metrics: layerResult.metrics || {},
      result: { status: layerResult.status, message: layerResult.message }
    };
    for (const outcome of evaluation.outcomes || []) {
      for (const entry of outcome.document_text || []) {
        const key = fieldKey(entry);
        const combine = entry.combine || 'append';
        if (!fields.has(key)) fields.set(key, { document: entry.document, field: entry.field, combine, items: [] });
        const target = fields.get(key);
        if (target.combine !== combine) {
          throw new Error(`Field ${entry.document}.${entry.field} mixes combine modes ${target.combine} and ${combine}.`);
        }
        if (entry.for_each !== undefined && combine !== 'append') {
          throw new Error(`Field ${entry.document}.${entry.field} uses for_each, which needs combine append.`);
        }
        const value = entryText(entry, context);
        if (value === null) continue;
        target.items.push({
          value,
          priority: entry.priority || 0,
          source: { policy_id: evaluation.policy_id, outcome_code: outcome.outcome_code }
        });
      }
    }
  }

  // A field whose only entries were for_each over nothing receives no text.
  const filled = [...fields.values()].filter(({ items }) => items.length);
  return filled.map(({ document, field, combine, items }) => {
    switch (combine) {
      case 'append':
        return { document, field, value: items.map(item => item.value).join('\n'), sources: items.map(item => item.source) };
      case 'set': {
        const best = items.reduce((winner, item) => (item.priority > winner.priority ? item : winner));
        return { document, field, value: best.value, sources: [best.source] };
      }
      default:
        throw new Error(`Unsupported combine mode: ${combine}`);
    }
  });
}

/**
 * Problems in a catalogue's document text: placeholders outside the allowed
 * roots (item.* is allowed only with for_each), for_each used with set, and
 * fields whose entries use different combine modes.
 */
function catalogTextErrors(policies) {
  const errors = [];
  const modes = new Map();
  for (const policy of policies) {
    for (const outcome of policy.outcomes || []) {
      for (const entry of outcome.document_text || []) {
        const where = `${policy.policy_id}/${outcome.outcome_code} -> ${entry.document}.${entry.field}`;
        const roots = entry.for_each === undefined ? ROOTS : [...ROOTS, ITEM_ROOT];
        for (const dottedPath of placeholders(entry.text)) {
          if (!roots.includes(dottedPath.split('.')[0])) {
            errors.push(`${where}: placeholder {{${dottedPath}}} must start with ${roots.join(', ')}`);
          }
        }
        if (entry.for_each !== undefined && (entry.combine || 'append') !== 'append') {
          errors.push(`${where}: for_each needs combine append`);
        }
        const key = fieldKey(entry);
        const combine = entry.combine || 'append';
        if (modes.has(key) && modes.get(key) !== combine) {
          errors.push(`${where}: combine ${combine} conflicts with ${modes.get(key)} used elsewhere for this field`);
        }
        modes.set(key, combine);
      }
    }
  }
  return errors;
}

module.exports = { catalogTextErrors, documentFields, placeholders, renderText };
