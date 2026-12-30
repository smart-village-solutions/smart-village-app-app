import { DEFAULT_HOME_SCREEN_SECTIONS } from '../../config/homeScreen';
import { QUERY_TYPES } from '../../queries/types';

import { widgetStyle } from './design';
import {
  bool,
  count,
  either,
  id,
  ids,
  limit,
  list,
  name,
  object,
  oneOf,
  positive,
  record,
  Rule,
  shape,
  strings,
  text,
  visibility
} from './rules';

export const queryVariables = shape({
  id,
  ids,
  idsPoi: ids,
  idsTour: ids,
  limit,
  take: limit,
  offset: count,
  categoryId: id,
  categoryIds: ids,
  dataProvider: text,
  dataProviderId: id,
  dataProviderIds: ids,
  excludeDataProviderIds: ids,
  excludeMowasRegionalKeys: strings,
  dateRange: strings,
  location: text,
  locations: strings,
  order: text,
  orderPoi: text,
  orderTour: text,
  onlyWithImage: bool,
  onlyUniqEvents: bool
});

export const params = shape({
  query: text,
  queryVariables,
  title: text,
  webUrl: text,
  inModalBrowser: bool,
  isExternal: bool,
  isIncognito: bool,
  injectedJavaScript: text,
  hasBotControl: bool
});

const additionalProps = shape({
  accessibilityActionLabel: text,
  accessibilityLabel: text,
  dataProviderId: id,
  htmlName: text,
  iconName: text,
  image: shape({ uri: name, width: positive, height: positive }, ['uri']),
  limit,
  noCount: bool,
  noFilterByDailyEvents: bool,
  params,
  routeName: text,
  staticContentName: text,
  staticContentTitle: text,
  svg: text,
  webUrl: text,
  inModalBrowser: bool,
  isExternal: bool,
  isIncognito: bool
});

export const widgets = list(
  either(
    name,
    shape(
      {
        widgetName: name,
        text,
        additionalProps,
        widgetStyle,
        visibility
      },
      ['widgetName']
    )
  )
);

const options = {
  categoriesNews: list(
    shape({
      categoryButton: text,
      categoryId: id,
      categoryTitle: text,
      categoryTitleDetail: text,
      indexCategoryIds: ids,
      parentCategoryId: id,
      rootRouteName: text
    })
  ),
  limitNews: limit,
  limitEvents: limit,
  limitPointsOfInterestAndTours: limit,
  showNews: bool,
  showEvents: bool,
  showPointsOfInterestAndTours: bool
};

export const navigationMode = oneOf('tab', 'drawer');
const fields = shape({
  ...options,
  buttonTitle: text,
  navigationTypes: list(navigationMode),
  publicJsonFile: text,
  query: oneOf(
    QUERY_TYPES.NEWS_ITEMS,
    QUERY_TYPES.POINTS_OF_INTEREST_AND_TOURS,
    QUERY_TYPES.EVENT_RECORDS
  ),
  queryVariables,
  show: bool,
  showGradient: bool,
  showVersionNumber: bool,
  skipLastDivider: bool,
  title: text,
  type: oneOf(...Object.values(DEFAULT_HOME_SCREEN_SECTIONS)),
  visibility,
  widgets
});
const section: Rule = (value) =>
  object(value) && (value.type !== undefined || value.query !== undefined) && fields(value);
export const homeScreen = list(section);

export const sectionFields = {
  ...options,
  buttonEvents: text,
  buttonPointsOfInterestAndTours: text,
  categoryListFooter: shape({ buttonTitle: text, footerText: text, url: text }),
  categoryListIntroText: text,
  categoryTitles: record(text),
  eventListIntro: shape({
    buttonTitle: text,
    buttonType: oneOf('top', 'bottom-floating'),
    formIntroText: text,
    introText: text,
    url: text
  }),
  headlineAbout: text,
  headlineButtons: text,
  headlineEvents: text,
  headlinePointsOfInterestAndTours: text,
  headlineService: text,
  headlineServiceImage: text,
  poiListIntro: record(text),
  staticContentList: shape({
    horizontal: bool,
    showStaticContentList: bool,
    staticContentListDescription: text,
    staticContentListTitle: text,
    staticContentName: text
  }),
  sueListTargetTabIndex: count,
  sueReportListNavigationButton: oneOf('top', 'bottom')
};
