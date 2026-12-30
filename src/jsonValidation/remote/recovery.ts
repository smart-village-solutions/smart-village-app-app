import { isServiceTileColumnCount } from '../../helpers/serviceTileLayout';

import type { ConfigurationIssue } from './diagnostics';
import {
  bool,
  color,
  endpoint,
  finite,
  id,
  JsonObject,
  name,
  object,
  positive,
  ratio,
  Rule,
  text,
  visibility
} from './rules';

const labels = new Map<Rule, string>([
  [object, 'object'],
  [bool, 'boolean'],
  [text, 'string'],
  [name, 'non-empty string'],
  [id, 'ID'],
  [finite, 'number'],
  [positive, 'positive number'],
  [isServiceTileColumnCount, 'number ≥ 1'],
  [color, 'color'],
  [endpoint, 'HTTP(S) URL'],
  [ratio, 'aspect ratio'],
  [visibility, 'visibility rule']
]);

const expected = (rule: Rule): string => {
  if (rule.expected) return rule.expected;
  if (rule.alternatives) return rule.alternatives.map(expected).join(' | ');
  if (rule.item) return 'array';
  if (rule.fields || rule.entry) return 'object';
  return labels.get(rule) ?? 'valid configuration';
};

const own = (value: JsonObject, key: string) =>
  Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined;

// A move, deletion or insertion must never assign a different item's old settings.
const identity = (value: unknown) => {
  if (!object(value)) return;
  for (const key of [
    'id',
    'widgetName',
    'categoryId',
    'genericType',
    'rs',
    'screen',
    'routeName',
    'type',
    'query'
  ]) {
    if (value[key] === undefined) continue;
    if (!id(value[key])) return;
    return JSON.stringify([key, value[key], value.publicJsonFile]);
  }
  if (object(value.stackConfig) && name(value.stackConfig.initialRouteName))
    return JSON.stringify(['stack', value.stackConfig.initialRouteName]);
};

const uniqueItems = (values: unknown[]) => {
  const items = new Map<string, unknown>();
  for (const value of values) {
    const key = identity(value);
    if (key) items.set(key, items.has(key) ? undefined : value);
  }
  return items;
};

const structure = (rule: Rule, value: unknown): Rule | undefined => {
  if (Array.isArray(value) && rule.item) return rule;
  if (object(value) && (rule.fields || rule.entry)) return rule;
  return rule.alternatives?.find((option) =>
    Array.isArray(value)
      ? option.item
      : object(value) &&
        (option.entry || (option.fields && option.required?.every((key) => key in value)))
  );
};

const receivedType = (value: unknown) => {
  if (value === null) return 'null';
  return Array.isArray(value) ? 'array' : typeof value;
};

type Context = { path: string; issues?: ConfigurationIssue[] };
const report = ({ path, issues }: Context, rule: Rule, input: unknown, prior: unknown) => {
  if (!__DEV__ || !issues) return;
  if (rule.unit?.fields && object(input)) {
    const broken = Object.entries(rule.unit.fields).filter(
      ([key, check]) => input[key] !== undefined && !check(input[key])
    );
    for (const [key, check] of broken)
      report({ path: path + '.' + key, issues }, check, input[key], prior);
    if (broken.length) return;
  }
  issues.push({
    path,
    expected: expected(rule),
    received: receivedType(input),
    fallback: prior === undefined ? 'default' : 'previous'
  });
};

const repairList = (
  schema: Rule,
  value: unknown[],
  previous: unknown,
  { path, issues }: Context
) => {
  if (!schema.item) return;
  const before = uniqueItems(Array.isArray(previous) ? previous : []);
  const incoming = uniqueItems(value);
  const result: unknown[] = [];
  for (const [index, entry] of value.entries()) {
    const key = identity(entry);
    const match = key && incoming.get(key) !== undefined ? before.get(key) : undefined;
    const item = recover(schema.item, entry, match, `${path}[${index}]`, issues);
    if (item !== undefined) result.push(item);
  }
  // Dropping a tab would silently change the destination of targetTabIndex.
  if (schema.preserveIndices && result.length !== value.length) return;
  if (result.length) return result;
};

const restoreGroup = (
  schema: Rule,
  result: JsonObject,
  before: JsonObject,
  { path, issues }: Context
) => {
  const group = schema.group ?? [];
  const fields = schema.fields ?? {};
  const invalid = group.filter((key) => result[key] !== undefined && !fields[key](result[key]));
  if (!invalid.length) return;
  const valid = group.every((key) => before[key] === undefined || fields[key](before[key]));
  for (const key of invalid) {
    report(
      { path: path + '.' + key, issues },
      fields[key],
      result[key],
      valid ? before[key] : undefined
    );
  }
  for (const key of group) {
    if (valid && before[key] !== undefined) result[key] = before[key];
    else delete result[key];
  }
};

const repairField = (
  schema: Rule,
  key: string,
  result: JsonObject,
  before: JsonObject,
  original: unknown,
  context: Context
) => {
  const fields = schema.fields ?? {};
  const known = Object.prototype.hasOwnProperty.call(fields, key);
  const check = known ? fields[key] : schema.entry?.(key);
  if (!check) return true;
  const path = context.path + (known ? '.' + key : '[*]');
  const child = own(result, key);
  const prior = own(before, key);
  const repaired = recover(check, child, prior, path, context.issues);
  if (repaired === undefined) delete result[key];
  else if (repaired !== child) result[key] = repaired;
  return repaired !== undefined && (repaired !== prior || check(original));
};

const repairObject = (schema: Rule, value: JsonObject, previous: unknown, context: Context) => {
  const before = object(previous) ? previous : {};
  const result = { ...value };
  let supplied = false;
  restoreGroup(schema, result, before, context);
  const keys = new Set([...Object.keys(result), ...(schema.required ?? [])]);
  for (const key of keys) {
    if (repairField(schema, key, result, before, value[key], context)) supplied = true;
  }
  // An entirely invalid patch cannot remove omitted siblings of the last valid object.
  if (!supplied && schema(previous)) return previous;
  if (Object.keys(result).length) return result;
};

// Only walk supplied fields. An omitted override keeps its normal merge/reset semantics.
// Recheck every rebuilt container, including required keys and cross-field constraints.
export const recover = (
  rule: Rule,
  value: unknown,
  previous: unknown,
  path: string,
  issues?: ConfigurationIssue[]
): unknown => {
  if (rule(value)) return value;
  const schema = structure(rule, value);
  const issueCount = issues?.length;
  const context = { path, issues };
  const repaired = schema && repairContainer(schema, value, previous, context);
  if (repaired !== undefined && rule(repaired)) return repaired;

  const old = previous !== undefined && rule(previous) ? previous : undefined;
  // A failed child already explains an empty container. Avoid a warning for every ancestor.
  if (issues?.length === issueCount || old !== undefined) report(context, rule, value, old);
  return old;
};

const repairContainer = (schema: Rule, value: unknown, previous: unknown, context: Context) => {
  if (Array.isArray(value)) return repairList(schema, value, previous, context);
  if (object(value)) return repairObject(schema, value, previous, context);
};
