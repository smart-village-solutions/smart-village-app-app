import type { InMemoryCache } from 'apollo-cache-inmemory';
import { ApolloLink, Operation } from 'apollo-link';

import { ConfigurationIssue, fileLabel, fileScope, reportIssues } from './diagnostics';
import { recover } from './recovery';
import type { Rule } from './rules';

type FileData = { publicJsonFile?: { content?: unknown } };

// Query variables include both the file name and the installed app version.
export const resolveFileData = (
  cache: Pick<InMemoryCache, 'readQuery'>,
  request: Pick<Operation, 'query' | 'variables'>,
  data: FileData | undefined,
  validate: Rule,
  allowCachedFile = true
) => {
  const raw = data?.publicJsonFile?.content;
  const { name, version } = request.variables;
  if (validate(raw)) {
    if (__DEV__) reportIssues([], fileScope(name, version));
    return data;
  }
  let previous: FileData | null;
  try {
    previous = cache.readQuery<FileData>(request);
  } catch {
    previous = null;
  }
  const issues: ConfigurationIssue[] | undefined = __DEV__ && raw != null ? [] : undefined;
  const before = previous?.publicJsonFile?.content;
  const content = recover(validate, raw, before, fileLabel(name), issues);
  if (issues) reportIssues(issues, fileScope(name, version));
  if (content === undefined) throw new Error('Invalid public JSON configuration');
  if (content === before && previous) {
    if (!allowCachedFile) return;
    return previous;
  }
  return { ...data, publicJsonFile: { ...data?.publicJsonFile, content } };
};

export const createContentLink = (cache: InMemoryCache) =>
  new ApolloLink((operation, forward) => {
    const validate: Rule | undefined = operation.getContext().validatePublicJson;
    const response = forward(operation);
    if (!validate) return response;
    return response.map((result) => {
      const { query, variables } = operation;
      const data = resolveFileData(cache, { query, variables }, result.data ?? undefined, validate);
      return { ...result, data };
    });
  });
