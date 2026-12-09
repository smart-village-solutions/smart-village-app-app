import _filter from 'lodash/filter';
import _get from 'lodash/get';
import _shuffle from 'lodash/shuffle';
import _uniqBy from 'lodash/uniqBy';

import { consts, texts } from '../../config';
import { QUERY_TYPES } from '../../queries';
import { GenericType, ScreenName } from '../../types';
import { projectCategoryAvailability } from '../categoryAvailability';
import { visibleContent } from '../contentVisibility';
import { eventDate, isBeforeEndOfToday, isTodayOrLater } from '../dateTimeHelper';
import {
  getGenericItemDetailTitle,
  getGenericItemRootRouteName,
  getGenericItemSubtitle
} from '../genericTypeHelper';
import { mainImageOfMediaContents } from '../imageHelper';
import { momentFormatUtcToLocal } from '../momentHelper';
import {
  getParticipationProjectPreviewDate,
  getParticipationProjectStatusColor,
  getParticipationProjectStatusLabel,
  normalizeParticipationProjectStatusPosition,
  PARTICIPATION_PROJECT_STATUS_POSITION_PARAM
} from '../participationProjectHelper';
import { shareMessage } from '../shareHelper';
import { subtitle } from '../textHelper';

import { parseConsulData } from './consulParser';
import { parseSueData } from './sueParser';
import { parseVolunteerData } from './volunteerParser';
import { parseVouchersCategories, parseVouchersData } from './voucherParser';

const { ROOT_ROUTE_NAMES } = consts;

const GENERIC_TYPES_WITH_DATES = [
  GenericType.Commercial,
  GenericType.Deadline,
  GenericType.Job,
  GenericType.Noticeboard
];

const getParticipationProjectListPresentation = (genericItem, queryVariables) => {
  if (genericItem.genericType !== GenericType.ParticipationProject) return;

  const statusLabel = getParticipationProjectStatusLabel(genericItem);
  const statusPosition = normalizeParticipationProjectStatusPosition(
    queryVariables?.[PARTICIPATION_PROJECT_STATUS_POSITION_PARAM]
  );
  const accessibilityLabel = [genericItem.title, statusLabel]
    .filter(Boolean)
    .map((value) => `(${value})`)
    .join(' ');

  return {
    accessibilityLabel: `${accessibilityLabel} ${consts.a11yLabel.button}`,
    overtitle: subtitle(getParticipationProjectPreviewDate(genericItem), genericItem.payload?.type),
    statusColor: getParticipationProjectStatusColor(genericItem),
    statusLabel,
    statusPosition
  };
};

/* eslint-disable complexity */
export const filterGenericItems = (item, queryVariables, filterTypes) => {
  // INIT ALL WITH TRUE AND FILTER OUT WITH COMING CONDITIONS
  let hasNotEnded = true;
  let isPublished = true;
  let matchesZip = true;

  // DATE FILTERS
  if (GENERIC_TYPES_WITH_DATES.includes(item?.genericType)) {
    const dateEnd = item?.dates?.[0]?.dateEnd;
    hasNotEnded = dateEnd ? isTodayOrLater(dateEnd) : hasNotEnded;

    const publicationDate = item?.publicationDate;
    isPublished = publicationDate ? isBeforeEndOfToday(publicationDate) : isPublished;
  }

  // ZIP CODE FILTERS
  const zipStartFilter = filterTypes?.find(({ name }) => name === 'zipStart');
  const zipEndFilter = filterTypes?.find(({ name }) => name === 'zipEnd');
  const zipStart = queryVariables?.[zipStartFilter?.name];
  const zipEnd = queryVariables?.[zipEndFilter?.name];
  const doesZipMatch = (filter, zip) => {
    const content = _get(item, filter.where);
    if (!content || !zip) return false;

    // Use regex to match only complete 5-digit postal codes to avoid partial matches at
    // house numbers for example.
    const zipRegex = new RegExp(`\\b${zip}\\d{${5 - zip.length}}\\b`);

    return zipRegex.test(content);
  };

  if (zipStartFilter && zipEndFilter && zipStart && zipEnd) {
    matchesZip = doesZipMatch(zipStartFilter, zipStart) && doesZipMatch(zipEndFilter, zipEnd);
  } else if (zipStartFilter && zipStart) {
    matchesZip = doesZipMatch(zipStartFilter, zipStart);
  } else if (zipEndFilter && zipEnd) {
    matchesZip = doesZipMatch(zipEndFilter, zipEnd);
  }

  // RETURN TRUE IF ALL CONDITIONS ARE MET
  return hasNotEnded && isPublished && matchesZip;
};
/* eslint-enable complexity */

const parseEventRecords = (data, skipLastDivider, withDate, withTime) => {
  return data?.map((eventRecord, index) => ({
    id: eventRecord.id,
    overtitle: subtitle(
      withDate ? eventDate(eventRecord.listDate) : undefined,
      eventRecord.addresses?.[0]?.addition || eventRecord.addresses?.[0]?.city,
      withTime ? eventRecord?.date?.timeFrom || eventRecord?.dates?.[0]?.timeFrom : undefined
    ),
    addresses: eventRecord.addresses,
    title: eventRecord.title,
    picture: {
      url: mainImageOfMediaContents(eventRecord.mediaContents)
    },
    listDate: eventRecord.listDate,
    startTime: eventRecord?.date?.timeFrom || eventRecord?.dates?.[0]?.timeFrom,
    routeName: ScreenName.Detail,
    params: {
      title: texts.detailTitles.eventRecord,
      query: QUERY_TYPES.EVENT_RECORD,
      queryVariables: { id: `${eventRecord.id}` },
      rootRouteName: ROOT_ROUTE_NAMES.EVENT_RECORDS,
      shareContent: {
        message: shareMessage(eventRecord, QUERY_TYPES.EVENT_RECORD)
      },
      details: eventRecord
    },
    bottomDivider: !skipLastDivider || index !== data.length - 1
  }));
};

const parseGenericItems = (
  data,
  skipLastDivider,
  queryVariables,
  subQuery,
  filterTypes,
  authMode
) => {
  // this likely needs a rework in the future, but for now this is the place to filter items.
  const filteredData = data?.filter((item) =>
    filterGenericItems(item, queryVariables, filterTypes)
  );
  const isCarpool = subQuery?.params?.isCarpool ?? false;

  return filteredData?.map((genericItem, index) => {
    const isParticipationProject = genericItem.genericType === GenericType.ParticipationProject;
    const participationListPresentation = getParticipationProjectListPresentation(
      genericItem,
      queryVariables
    );

    return {
      id: genericItem.id,
      categories: genericItem.categories,
      overtitle:
        !isParticipationProject &&
        genericItem.genericType !== GenericType.Deadline &&
        subtitle(
          (isCarpool && genericItem?.payload?.departureDate) ||
            momentFormatUtcToLocal(genericItem.publicationDate || genericItem.createdAt),
          getGenericItemSubtitle(genericItem)
        ),
      title: genericItem.title,
      picture: {
        url: isParticipationProject
          ? mainImageOfMediaContents(genericItem.mediaContents)
          : genericItem.contentBlocks?.[0]?.mediaContents?.length &&
            _filter(
              genericItem.contentBlocks[0].mediaContents,
              (mediaContent) =>
                mediaContent.contentType === 'image' || mediaContent.contentType === 'thumbnail'
            )[0]?.sourceUrl?.url
      },
      routeName: ScreenName.Detail,
      params: {
        authMode,
        title: getGenericItemDetailTitle(
          genericItem.genericType,
          queryVariables,
          genericItem?.categories?.[0]?.name
        ),
        subQuery,
        suffix: genericItem.genericType,
        query: QUERY_TYPES.GENERIC_ITEM,
        queryVariables: { id: `${genericItem.id}` },
        rootRouteName: getGenericItemRootRouteName(genericItem.genericType),
        shareContent: {
          message: shareMessage(genericItem, QUERY_TYPES.GENERIC_ITEM)
        },
        details: genericItem
      },
      bottomDivider: !skipLastDivider || index !== filteredData.length - 1,
      ...participationListPresentation
    };
  });
};

const parseNewsItems = (
  data,
  skipLastDivider,
  titleDetail,
  bookmarkable,
  dateTimeFormat,
  bookmarkSuffix
) => {
  return _uniqBy(
    data?.map((newsItem, index) => ({
      id: newsItem.id,
      overtitle: subtitle(
        momentFormatUtcToLocal(newsItem.publishedAt, dateTimeFormat),
        newsItem.dataProvider?.name
      ),
      title: newsItem.contentBlocks?.[0]?.title,
      picture: {
        url:
          newsItem.contentBlocks?.[0]?.mediaContents?.length &&
          _filter(
            newsItem.contentBlocks[0].mediaContents,
            (mediaContent) =>
              mediaContent.contentType === 'image' || mediaContent.contentType === 'thumbnail'
          )[0]?.sourceUrl?.url
      },
      routeName: ScreenName.Detail,
      params: {
        bookmarkable,
        details: newsItem,
        query: QUERY_TYPES.NEWS_ITEM,
        queryVariables: { id: `${newsItem.id}` },
        rootRouteName: ROOT_ROUTE_NAMES.NEWS_ITEMS,
        shareContent: { message: shareMessage(newsItem, QUERY_TYPES.NEWS_ITEM) },
        suffix:
          bookmarkSuffix ?? (newsItem.categories?.[0]?.parent?.id || newsItem.categories?.[0]?.id),
        title: titleDetail
      },
      bottomDivider: !skipLastDivider || index !== data.length - 1
    })),
    'id'
  );
};

const parsePointOfInterest = (data, skipLastDivider = false, queryVariables = undefined) => {
  return data?.map((pointOfInterest, index) => ({
    iconName: pointOfInterest.category?.iconName?.length
      ? pointOfInterest.category.iconName
      : undefined,
    id: pointOfInterest.id,
    title: pointOfInterest.title || pointOfInterest.name,
    overtitle: pointOfInterest.category?.name,
    picture: {
      url: mainImageOfMediaContents(pointOfInterest.mediaContents)
    },
    addresses: pointOfInterest.addresses,
    routeName: ScreenName.Detail,
    params: {
      title: texts.detailTitles.pointOfInterest,
      query: QUERY_TYPES.POINT_OF_INTEREST,
      queryVariables: { id: `${pointOfInterest.id}`, categoryName: queryVariables?.category },
      rootRouteName: ROOT_ROUTE_NAMES.POINTS_OF_INTEREST_AND_TOURS,
      shareContent: {
        message: shareMessage(pointOfInterest, QUERY_TYPES.POINT_OF_INTEREST)
      },
      details: {
        ...pointOfInterest,
        title: pointOfInterest.name
      }
    },
    bottomDivider: !skipLastDivider || index !== data.length - 1
  }));
};

const parseTours = (data, skipLastDivider) => {
  return data?.map((tour, index) => ({
    id: tour.id,
    overtitle: tour.category?.name,
    title: tour.name,
    picture: {
      url: mainImageOfMediaContents(tour.mediaContents)
    },
    addresses: tour.addresses,
    routeName: ScreenName.Detail,
    params: {
      title: texts.detailTitles.tour,
      query: QUERY_TYPES.TOUR,
      queryVariables: { id: `${tour.id}` },
      rootRouteName: ROOT_ROUTE_NAMES.POINTS_OF_INTEREST_AND_TOURS,
      shareContent: {
        message: shareMessage(tour, QUERY_TYPES.TOUR)
      },
      details: {
        ...tour,
        title: tour.name
      }
    },
    bottomDivider: !skipLastDivider || index !== data.length - 1
  }));
};

const parseCategories = (data, skipLastDivider, routeName, queryVariables, query = '') => {
  const categories = [];

  data?.forEach((category, index) => {
    const item = {
      id: category.id,
      iconName: category.iconName?.length ? category.iconName : undefined,
      title: category.name,
      routeName,
      parent: category.parent,
      params: {
        title: category.name,
        query,
        queryVariables: {
          limit: 15,
          order: 'name_ASC',
          category: `${category.name}`,
          location: queryVariables?.location
        },
        rootRouteName: ROOT_ROUTE_NAMES.POINTS_OF_INTEREST_AND_TOURS
      },
      bottomDivider: !skipLastDivider || index !== data.length - 1
    };

    if (query === QUERY_TYPES.CATEGORIES) {
      categories.push(item);
    }

    if (query !== QUERY_TYPES.TOURS && category.pointsOfInterestTreeCount) {
      categories.push({
        ...item,
        pointsOfInterestTreeCount: category.pointsOfInterestTreeCount,
        params: {
          ...item.params,
          categories: parseCategories(
            category.children,
            skipLastDivider,
            ScreenName.Index,
            queryVariables,
            QUERY_TYPES.POINTS_OF_INTEREST
          ),
          query: QUERY_TYPES.POINTS_OF_INTEREST
        }
      });
    }

    if (query !== QUERY_TYPES.POINTS_OF_INTEREST && category.toursTreeCount) {
      categories.push({
        ...item,
        toursTreeCount: category.toursTreeCount,
        params: {
          ...item.params,
          categories: parseCategories(
            category.children,
            skipLastDivider,
            ScreenName.Index,
            queryVariables,
            QUERY_TYPES.TOURS
          ),
          query: QUERY_TYPES.TOURS
        }
      });
    }
  });

  return categories;
};

const parsePointsOfInterestAndTours = (data) => {
  const pointsOfInterest = parsePointOfInterest(
    data?.[QUERY_TYPES.POINTS_OF_INTEREST]?.filter((item) => item.visible !== false)
  );
  const tours = parseTours(data?.[QUERY_TYPES.TOURS]?.filter((item) => item.visible !== false));

  return _shuffle([...(pointsOfInterest || []), ...(tours || [])]);
};

const parseWasteData = (data) => {
  return Object.entries(data).map(([listDate, value]) => ({
    listDate,
    dots: value.dots || [],
    note: value.note || '',
    title: listDate
  }));
};

const parseConversations = (data) =>
  data?.map((conversation, index) => ({
    ...conversation,
    bottomDivider: index !== data.length - 1,
    createdAt: conversation.latestMessage?.createdAt,
    genericItemId: conversation.conversationableId,
    params: {
      query: QUERY_TYPES.PROFILE.GET_MESSAGES,
      queryVariables: conversation,
      rootRouteName: ROOT_ROUTE_NAMES.CONVERSATIONS,
      title: texts.detailTitles.conversation
    },
    routeName: ScreenName.ProfileMessaging,
    subtitle: conversation.latestMessage?.messageText
  }));

/* eslint-disable complexity */

/**
 * Parses list items from query a query result
 * @param {string} query
 * @param {any} data
 * @param {string | undefined} titleDetail
 * @param {{
 *     appDesignSystem?: any;
 *     authMode?: import('../../graphqlAuth').GraphqlAuthMode;
 *     bookmarkable?: boolean;
 *     dateTimeFormat?: string;
 *     filterTypes?: any;
 *     isSectioned?: boolean;
 *     includeCatalogueAvailability?: boolean;
 *     queryKey?: string;
 *     queryVariables?: any;
 *     skipLastDivider?: boolean;
 *     subQuery?: any;
 *     withDate?: boolean;
 *     withTime?: boolean;
 *   }} options
 * @returns
 */
export const parseListItemsFromQuery = (query, data, titleDetail = '', options = {}) => {
  data = visibleContent(data);
  if (!data) return [];

  const {
    appDesignSystem,
    authMode,
    bookmarkSuffix,
    bookmarkable = true,
    dateTimeFormat,
    filterTypes,
    isSectioned = false,
    includeCatalogueAvailability = false,
    queryKey,
    queryVariables,
    skipLastDivider = false,
    subQuery,
    withDate = true,
    withTime = false
  } = options;

  switch (query) {
    case QUERY_TYPES.EVENT_RECORDS:
      return parseEventRecords(data[query], skipLastDivider, withDate, withTime);
    case QUERY_TYPES.GENERIC_ITEMS:
      return parseGenericItems(
        data[query],
        skipLastDivider,
        queryVariables,
        subQuery,
        filterTypes,
        authMode
      );
    case QUERY_TYPES.NEWS_ITEMS:
      return parseNewsItems(
        data[query],
        skipLastDivider,
        titleDetail,
        bookmarkable,
        dateTimeFormat,
        bookmarkSuffix
      );
    case QUERY_TYPES.POINT_OF_INTEREST:
    case QUERY_TYPES.POINTS_OF_INTEREST:
      return parsePointOfInterest(data[query], skipLastDivider, queryVariables);
    case QUERY_TYPES.TOURS:
      return parseTours(data[query], skipLastDivider);
    case QUERY_TYPES.CATEGORIES:
      return parseCategories(
        (includeCatalogueAvailability ? projectCategoryAvailability(data) : data)[query],
        skipLastDivider,
        ScreenName.Category,
        queryVariables,
        query
      );
    case QUERY_TYPES.POINTS_OF_INTEREST_AND_TOURS:
      return parsePointsOfInterestAndTours(data);
    case QUERY_TYPES.WASTE_STREET:
      return parseWasteData(data);
    case QUERY_TYPES.PROFILE.GET_CONVERSATIONS:
      return parseConversations(data[query]);

    // CONSUL
    case QUERY_TYPES.CONSUL.DEBATES:
    case QUERY_TYPES.CONSUL.PROPOSALS:
    case QUERY_TYPES.CONSUL.POLLS:
    case QUERY_TYPES.CONSUL.PUBLIC_DEBATES:
    case QUERY_TYPES.CONSUL.PUBLIC_PROPOSALS:
    case QUERY_TYPES.CONSUL.PUBLIC_COMMENTS:
      return parseConsulData(data[query], query, skipLastDivider);

    // SUE
    case QUERY_TYPES.SUE.REQUESTS:
    case QUERY_TYPES.SUE.MY_REQUESTS:
    case QUERY_TYPES.SUE.REQUESTS_WITH_SERVICE_REQUEST_ID:
      return parseSueData(data, query, appDesignSystem);

    // VOLUNTEER
    case QUERY_TYPES.VOLUNTEER.CALENDAR_ALL:
    case QUERY_TYPES.VOLUNTEER.CALENDAR_ALL_MY:
      return parseVolunteerData(
        data,
        QUERY_TYPES.VOLUNTEER.CALENDAR,
        skipLastDivider,
        withDate,
        isSectioned
      );
    case QUERY_TYPES.VOLUNTEER.GROUPS:
    case QUERY_TYPES.VOLUNTEER.GROUPS_MY:
      return parseVolunteerData(data, QUERY_TYPES.VOLUNTEER.GROUP, skipLastDivider);
    case QUERY_TYPES.VOLUNTEER.CONVERSATIONS:
      return parseVolunteerData(
        data,
        QUERY_TYPES.VOLUNTEER.CONVERSATION,
        skipLastDivider,
        withDate
      );
    case QUERY_TYPES.VOLUNTEER.MEMBERS:
    case QUERY_TYPES.VOLUNTEER.APPLICANTS:
    case QUERY_TYPES.VOLUNTEER.CALENDAR:
      return parseVolunteerData(
        data,
        QUERY_TYPES.VOLUNTEER.USER,
        skipLastDivider,
        undefined,
        undefined,
        queryVariables?.currentUserId
      );
    case QUERY_TYPES.VOLUNTEER.PROFILE:
      return parseVolunteerData(data, query, skipLastDivider);

    // VOUCHERS
    case QUERY_TYPES.VOUCHERS:
    case QUERY_TYPES.VOUCHERS_REDEEMED:
      return parseVouchersData(data[queryKey], skipLastDivider);
    case QUERY_TYPES.VOUCHERS_CATEGORIES:
      return parseVouchersCategories(data[QUERY_TYPES.GENERIC_ITEMS], skipLastDivider);
    default:
      return data;
  }
};
/* eslint-enable complexity */
