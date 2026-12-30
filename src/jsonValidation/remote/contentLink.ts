import type { InMemoryCache } from 'apollo-cache-inmemory';
import { ApolloLink } from 'apollo-link';

import type { Rule } from './rules';

type FileData = { publicJsonFile?: { content?: unknown } };

// Check the response before Apollo writes it. Only reuse the same file and version.
export const createContentLink = (cache: InMemoryCache) =>
  new ApolloLink((operation, forward) => {
    const validate: Rule | undefined = operation.getContext().validatePublicJson;
    const response = forward(operation);
    if (!validate) return response;
    return response.map((result) => {
      if (validate(result.data?.publicJsonFile?.content)) return result;
      const { query, variables } = operation;
      const previous = cache.readQuery<FileData>({ query, variables });
      if (previous && validate(previous.publicJsonFile?.content)) return { data: previous };
      throw new Error('Invalid public JSON configuration');
    });
  });
