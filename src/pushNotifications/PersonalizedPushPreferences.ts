import { EVENT_CATEGORY_TAG } from '../helpers/eventReminderPlan';

export const PERSONALIZED_PUSH_SETTINGS = 'PERSONALIZED_PUSH_SETTINGS';
export const DEFAULT_PUSH_CATEGORY_QUERY_VARIABLES = { tagList: ['news_item'] };

export type ExcludeMap = Record<string, Record<string, unknown>>;
export type CategoryPreference = { id: string; tags: string[] };

export const readPushTagList = (tags: unknown): string[] => {
  if (Array.isArray(tags)) return tags.filter((tag): tag is string => typeof tag === 'string');
  return typeof tags === 'string' ? tags.split(',').map((tag) => tag.trim()) : [];
};

export const getRemotePushPreferenceTags = (tags: string[]) =>
  tags.filter((tag) => tag !== EVENT_CATEGORY_TAG);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isExcludeMap = (value: unknown): value is ExcludeMap =>
  isRecord(value) && Object.values(value).every(isRecord);

export const toCategoryPreferences = (configuration: ExcludeMap): CategoryPreference[] =>
  Object.entries(configuration).flatMap(([tag, items]) =>
    Object.keys(items).map((id) => ({ id, tags: [tag] }))
  );

export const mergePushPreferenceBackup = (
  configuration: ExcludeMap,
  backup: unknown,
  configuredTags?: string[]
): ExcludeMap | undefined => {
  if (isExcludeMap(backup)) return { ...configuration, ...backup };
  if (!Array.isArray(backup)) return;

  // Older backups store only selected IDs, with absent configured tags treated as empty.
  const categories: CategoryPreference[] = backup;
  const tags = configuredTags ?? [...new Set(categories.flatMap(({ tags: values }) => values))];
  const restored = Object.fromEntries(
    tags.map((tag) => [
      tag,
      Object.fromEntries(
        categories.filter(({ tags }) => tags.includes(tag)).map(({ id }) => [id, {}])
      )
    ])
  );
  return { ...configuration, ...restored };
};
