import { QUERY_TYPES } from '../queries/types';

import { addToStore, readFromStore } from './storageHelper';

export const BOOKMARKS_STORE_KEY = 'BOOKMARKED_ITEMS';

export type BookmarkList = {
  [key: string]: string[];
};

export const getListQueryType = (singleItemType: string) => {
  switch (singleItemType) {
    case QUERY_TYPES.EVENT_RECORD:
      return QUERY_TYPES.EVENT_RECORDS;
    case QUERY_TYPES.NEWS_ITEM:
      return QUERY_TYPES.NEWS_ITEMS;
    case QUERY_TYPES.TOUR:
      return QUERY_TYPES.TOURS;
    case QUERY_TYPES.POINT_OF_INTEREST:
      return QUERY_TYPES.POINTS_OF_INTEREST;
    case QUERY_TYPES.GENERIC_ITEM:
      return QUERY_TYPES.GENERIC_ITEMS;
    case QUERY_TYPES.VOLUNTEER.CALENDAR:
      return QUERY_TYPES.VOLUNTEER.CALENDAR_ALL;
    default:
      return singleItemType;
  }
};

// add category as a suffix to the itemType to avoid handling NewsItem different
// than the other item types in every other component
// this way the hierarchy in the storage remains flat and homogeneous
export const getKeyFromTypeAndSuffix = (itemType: string, suffix?: number | string) =>
  suffix ? `${itemType}-${suffix}` : itemType;

export const toggleBookmark = async (
  itemType: string,
  id: string,
  suffix?: number | string,
  target?: boolean
) => {
  const bookmarks: BookmarkList | undefined = await readFromStore(BOOKMARKS_STORE_KEY);
  const listQueryType = getListQueryType(itemType);

  // FIXME: add error handling
  if (!listQueryType) return;

  const key = getKeyFromTypeAndSuffix(listQueryType, suffix);

  const category = bookmarks?.[key] ?? [];
  const isBookmarked = category.includes(id);
  const nextBookmarked = target ?? !isBookmarked;

  if (nextBookmarked === isBookmarked) return bookmarks;

  const newBookmarkList: BookmarkList = {
    ...bookmarks,
    [key]: nextBookmarked ? [id, ...category] : category.filter((item) => item !== id)
  };

  await addToStore(BOOKMARKS_STORE_KEY, newBookmarkList);
  return newBookmarkList;
};
