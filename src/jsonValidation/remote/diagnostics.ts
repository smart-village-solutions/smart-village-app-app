// Session-only development history. Never retain payloads, credentials or user-defined keys.
export type ConfigurationIssue = {
  path: string;
  expected: string;
  received: string;
  fallback: 'previous' | 'default';
};

let issues: ConfigurationIssue[] = [];
const listeners = new Set<() => void>();

export const getIssues = () => issues;
export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const notify = () => listeners.forEach((listener) => listener());

export const reportIssues = (batch: ConfigurationIssue[]) => {
  if (!__DEV__ || !batch.length) return;
  const latest = new Map(issues.map((issue) => [issue.path, issue]));
  for (const issue of batch) {
    latest.delete(issue.path);
    latest.set(issue.path, issue);
  }
  issues = Array.from(latest.values()).slice(-50);
  notify();
};

export const clearIssues = () => {
  issues = [];
  notify();
};
