import { QUERY_TYPES } from '../queries/types';

import { addToStore, readFromStore } from './storageHelper';

/** AsyncStorage key for bookmark state. */
export const BOOKMARKS_STORE_KEY = 'BOOKMARKED_ITEMS';

/** Bookmark IDs grouped by list query type and optional category suffix. */
export type BookmarkList = {
  [key: string]: string[];
};

/** Maps a single-item query type to its list counterpart, falling back to the input. */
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

/**
 * Appends the category suffix to keep bookmark storage keys flat.
 * Returns the item type alone when the suffix is omitted, empty, or zero.
 */
export const getKeyFromTypeAndSuffix = (itemType: string, suffix?: number | string) =>
  suffix ? `${itemType}-${suffix}` : itemType;

/** Adds or removes an item in its bookmark category and returns the updated map. */
export const toggleBookmark = async (itemType: string, id: string, suffix?: number | string) => {
  const bookmarks: BookmarkList | undefined = await readFromStore(BOOKMARKS_STORE_KEY);
  const listQueryType = getListQueryType(itemType);

  // FIXME: add error handling
  if (!listQueryType) return;

  const key = getKeyFromTypeAndSuffix(listQueryType, suffix);

  let newBookmarkList: BookmarkList;

  // if there is no entry yet, create one
  if (!bookmarks) {
    newBookmarkList = { [key]: [id] };
    addToStore(BOOKMARKS_STORE_KEY, newBookmarkList);
    return newBookmarkList;
  }

  newBookmarkList = { ...bookmarks };
  let newCategory = bookmarks[key];

  if (!newCategory) {
    // if the category does not exist yet, create it
    newBookmarkList[key] = [id];
  } else {
    // otherwise check, if the item is already bookmarked, and if so, unbookmark it
    if (newCategory.find((item) => item === id)) {
      newCategory = newCategory.filter((item) => item !== id);
    } else {
      newCategory.unshift(id);
    }
    newBookmarkList[key] = newCategory;
  }

  addToStore(BOOKMARKS_STORE_KEY, newBookmarkList);
  return newBookmarkList;
};
