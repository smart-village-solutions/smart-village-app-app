export const PERSONALIZED_PUSH_SETTINGS = 'PERSONALIZED_PUSH_SETTINGS';

export type ExcludeMap = Record<string, Record<string, unknown>>;
export type CategoryPreference = { id: string; tags: string[] };

export const toCategoryPreferences = (configuration: ExcludeMap): CategoryPreference[] =>
  Object.entries(configuration).flatMap(([tag, items]) =>
    Object.keys(items).map((id) => ({ id, tags: [tag] }))
  );
