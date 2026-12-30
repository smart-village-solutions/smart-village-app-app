import moment from 'moment';

import { style } from './design';
import { floorPlan } from './floorPlan';
import { params } from './home';
import { buttons, navigation, route, subQuery, tabNavigation, tiles } from './navigation';
import {
  atomic,
  bool,
  color,
  coordinates,
  count,
  either,
  finite,
  id,
  ids,
  limit,
  list,
  name,
  object,
  oneOf,
  positive,
  record,
  refine,
  Rule,
  shape,
  strings,
  text,
  themed,
  visibility
} from './rules';
import { reportProgress } from './sue';
import { wasteTypes } from './waste';

const aspectRatio = shape({ HEIGHT: positive, WIDTH: positive });
const picture = themed({
  ...route,
  aspectRatio,
  captionText: text,
  copyright: text,
  uri: text,
  url: text,
  height: positive,
  width: positive
});
const action = themed({
  ...route,
  navigationTo: text,
  webUrl: text,
  style: themed({
    big: bool,
    disabled: bool,
    iconColor: color,
    iconPosition: oneOf('left', 'right'),
    invert: bool,
    lightest: bool,
    notFullWidth: bool,
    small: bool,
    smallest: bool
  })
});

// Legacy active ranges allow timestamps as well as calendar dates.
const day: Rule = (value) =>
  text(value) && (!value || moment(value, moment.ISO_8601, true).isValid());
const time: Rule = (value) =>
  text(value) && (!value || moment(value, ['HH:mm', 'HH:mm:ss'], true).isValid());
const dates = atomic(list(shape({ dateStart: day, dateEnd: day, timeStart: time, timeEnd: time })));
const slide = themed({
  picture,
  button: action,
  buttons: list(action),
  message: text,
  refreshInterval: count,
  dates
});
const carousel = list(refine(slide, (value) => object(value) && value.picture !== undefined));
const info = {
  backgroundColor: color,
  description: text,
  headline: text,
  iconName: text,
  picture,
  title: text,
  webUrl: text
};
const disturber = list(
  themed({
    ...info,
    aspectRatio,
    autoplayInterval: count,
    button: action,
    dates,
    id,
    pictures: list(slide),
    showButtonToClose: bool,
    visibility
  })
);
const liveTicker = themed({
  text,
  liveTickerSettings: shape({
    direction: oneOf('horizontal', 'vertical'),
    reverse: bool,
    speed: positive,
    spacing: finite,
    style: either(style, list(style))
  })
});

const walletCards = list(
  shape({
    ...route,
    addCardScreenSettings: shape({
      description: text,
      title: text,
      inputsInformation: record(text)
    }),
    apiConnection: atomic(
      shape({
        endpoint: text,
        network: text,
        origin: text,
        qrEndpoint: text,
        referer: text
      })
    ),
    balanceAsEuro: finite,
    barcodeFormat: text,
    cardName: text,
    cardNumber: text,
    description: text,
    iconBackgroundColor: color,
    iconColor: color,
    imageStyle: style,
    imageUrl: text,
    isVisible: bool,
    pinCode: text,
    showClockWithAnimation: bool,
    showLiveClock: bool,
    subtitle: text,
    type: name
  })
);

const marker = shape({
  uri: text,
  color,
  source: either(count, shape({ uri: text })),
  sdf: bool,
  scale: positive
});
// MapLibre accepts expression arrays in addition to literal paint values.
const expression: Rule = (value) => Array.isArray(value) && name(value[0]);
const paintColor = either(color, expression);
const paintNumber = either(finite, expression);
const circle = shape({
  circleRadius: paintNumber,
  circleColor: paintColor,
  circleOpacity: paintNumber,
  circleBlur: paintNumber,
  circleStrokeColor: paintColor,
  circleStrokeWidth: paintNumber,
  circleStrokeOpacity: paintNumber,
  circleTranslate: list(finite)
});
const mapSettings = shape({
  clusterFallbackColor: color,
  clusterFallbackTextColor: color,
  clusterRadius: positive,
  clusterMaxZoom: finite,
  clusterMinPoints: limit,
  clusterSuperiorColor: color,
  clusterSuperiorTextColor: color,
  mapCenterPosition: coordinates,
  layerStyles: shape({
    singleIcon: shape({
      iconAnchor: text,
      iconSize: positive,
      iconColor: paintColor,
      iconOpacity: paintNumber,
      iconOffset: list(finite),
      iconAllowOverlap: bool,
      iconIgnorePlacement: bool
    }),
    clusteredCircle: circle,
    clusteredCircleShadow: circle,
    clusterCount: shape({
      textColor: paintColor,
      textSize: paintNumber,
      textFont: strings,
      textOpacity: paintNumber,
      textHaloColor: paintColor,
      textHaloWidth: paintNumber
    })
  }),
  labelStyles: shape({
    labelBackgroundColor: color,
    labelBackgroundActiveColor: color,
    labelColor: color,
    labelColorActive: color,
    labelSize: positive,
    labelSizeActive: positive
  }),
  markerImages: record(either(count, marker)),
  zoomLevel: shape({
    initialZoom: finite,
    minZoom: finite,
    maxZoom: finite,
    multipleMarkers: finite,
    singleMarker: finite
  })
});

const participation = shape({
  allButtonTitle: text,
  carouselPublicJsonFile: text,
  categoryOrder: list(either(id, shape({ id, title: text }, ['id']))),
  categoryTitle: text,
  fallbackCategoryTitle: text,
  featuredLimit: limit,
  featuredOrder: text,
  featuredTitle: text,
  hiddenCategoryIds: ids,
  indexLimit: limit,
  indexOrder: text,
  introHtmlName: text,
  isCarouselImageFullWidth: bool,
  showAllButton: bool,
  showCarousel: bool,
  showEmptyCategories: bool,
  showFeatured: bool,
  showIntro: bool,
  statusPosition: oneOf('belowTeaser', 'replaceTeaser'),
  subtitleNumberOfLines: count,
  title: text,
  titleNumberOfLines: count
});

// Consumers with configurable file names select a rule by kind. Fixed files use their server name.
const rules = {
  appIntroSlides: list(
    shape({ image: text, title: text, text, onLeaveSlide: text }, ['image', 'title', 'text'])
  ),
  encounterWelcome: shape({ imageUrl: text, welcomeText: text, welcomeTitle: text }, [
    'imageUrl',
    'welcomeText',
    'welcomeTitle'
  ]),
  floorPlan,
  navigation,
  tabNavigation,
  mapSettings,
  wasteTypes,
  'bus-top10': ids,
  carpoolInputConfig: record(strings),
  chatbot: shape(
    {
      customerId: text,
      initPayload: text,
      inputHint: text,
      showAvatar: bool,
      socketPath: text,
      socketUrl: name,
      subtitle: text,
      title: text
    },
    [],
    ['customerId', 'initPayload', 'socketUrl', 'socketPath']
  ),
  cities: strings,
  floatingButton: buttons,
  homeAbout: buttons,
  homeButtons: buttons,
  homeCarousel: carousel,
  homeDisturber: disturber,
  homeLiveTicker: liveTicker,
  homeService: tiles,
  infoModal: list(record(shape(info))),
  loginModal: shape(info),
  nestedInfo: shape({ title: text, content: text, children: buttons, subQuery }),
  participationProjectHome: participation,
  profileHome: shape({ ...info, subQuery }),
  profileCreateContentServiceTop: tiles,
  profileCreateContentServiceBottom: tiles,
  serviceContent: shape({
    forAbove: text,
    forAboveFullWidth: bool,
    forBelow: text,
    forBelowFullWidth: bool
  }),
  staticContentList: list(shape({ ...route, subtitle: text, overtitle: text, picture, params })),
  sueReportProgress: reportProgress,
  volunteerCarousel: carousel,
  'volunteerCarousel-loggedIn': carousel,
  walletCardTypes: walletCards
};
export type ContentKind = keyof typeof rules;
export const contentRule = (key: string): Rule | undefined =>
  Object.prototype.hasOwnProperty.call(rules, key) ? rules[key as ContentKind] : undefined;
