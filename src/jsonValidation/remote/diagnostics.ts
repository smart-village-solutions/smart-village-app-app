// Session-only development diagnostics. Store metadata, never the configuration payload.
export type ConfigurationIssue = {
  path: string;
  expected: string;
  received: string;
  fallback: 'previous' | 'default' | 'observed';
};

export const fileScope = (name: string, version: string, type = 'json') =>
  JSON.stringify([type, name, version]);

// Custom file names may be URLs. Never show query strings, URLs or credentials.
export const fileLabel = (name: string, kind = 'publicJsonFile') =>
  /^[a-zA-Z0-9äöüÄÖÜß_. -]{1,100}$/.test(name) ? name : kind;

const globalScope = 'globalSettings';
const consumers = new Map<string, number>();
const listeners = new Set<() => void>();
let history: { source: string; issue: ConfigurationIssue }[] = [];
let visible: ConfigurationIssue[] = [];

export const getIssues = () => visible;
export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const active = (source: string) => source === globalScope || consumers.has(source);
const update = () => {
  const next = history.filter(({ source }) => active(source)).map(({ issue }) => issue);
  if (visible.length === next.length && next.every((item, index) => item === visible[index]))
    return;
  visible = next;
  listeners.forEach((listener) => listener());
};

// Multiple focused components can depend on the same file.
export const showSource = (source: string) => {
  consumers.set(source, (consumers.get(source) ?? 0) + 1);
  update();
  return () => {
    const count = consumers.get(source) ?? 0;
    if (count > 1) consumers.set(source, count - 1);
    else consumers.delete(source);
    update();
  };
};

export const reportIssues = (batch: ConfigurationIssue[], source = globalScope) => {
  if (!__DEV__) return;
  const latest = new Map(batch.map((issue) => [issue.path, issue]));
  history = history.filter((entry) => entry.source !== source);
  for (const issue of latest.values()) history.push({ source, issue });
  history = history.slice(-50);
  update();
};

export const clearIssues = () => {
  history = history.filter(({ source }) => !active(source));
  update();
};
