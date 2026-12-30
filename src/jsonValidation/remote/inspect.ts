import type { ConfigurationIssue } from './diagnostics';
import { recover } from './recovery';
import type { Rule } from './rules';

// Observe legacy configurations without changing what their consumers receive.
export const inspect = (rule: Rule, value: unknown, path: string) => {
  const issues: ConfigurationIssue[] = [];
  if (__DEV__ && value != null) recover(rule, value, undefined, path, issues);
  for (const issue of issues) issue.fallback = 'observed';
  return issues;
};
