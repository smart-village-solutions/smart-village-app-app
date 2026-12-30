import { isServiceTileColumnCount } from '../../helpers/serviceTileLayout';

import { style } from './design';
import { params, queryVariables } from './home';
import {
  bool,
  color,
  count,
  either,
  iconSet,
  list,
  name,
  object,
  positive,
  record,
  refine,
  shape,
  strings,
  text,
  themed,
  visibility
} from './rules';

export const route = {
  accessibilityLabel: text,
  icon: text,
  iconName: text,
  iconSet,
  params,
  query: text,
  queryVariables,
  routeName: text,
  rootRouteName: text,
  targetTabIndex: count,
  title: text,
  visibility
};

export const buttons = list(shape({ ...route, text, visibleScreens: strings }));
export const subQuery = shape({
  ...route,
  buttonTitle: text,
  isExternal: bool,
  pdfUrl: text,
  webUrl: text,
  buttons: list(
    shape({ ...route, buttonTitle: text, iconPosition: text, invert: bool, webUrl: text })
  )
});
export const tiles = list(
  themed({
    ...route,
    image: text,
    isVisible: bool,
    numberOfTiles: shape({
      landscape: isServiceTileColumnCount,
      portrait: isServiceTileColumnCount
    }),
    style: themed({ fontStyle: style, iconStyle: style, numberOfLines: count, tileStyle: style }),
    svg: text,
    tile: text,
    tileSizeFactor: positive
  })
);

const tabColors = {
  activeTintColor: color,
  inactiveTintColor: color,
  activeBackgroundColor: color,
  inactiveBackgroundColor: color
};
const images = shape({ icon: text, activeIcon: text });
const stack = shape(
  {
    initialRouteName: name,
    screenOptions: object,
    screenConfigs: list(shape({ routeName: name, initialParams: params, screenOptions: object }))
  },
  ['initialRouteName', 'screenConfigs']
);
const tab = shape({
  ...route,
  activeIcon: text,
  activeIconName: text,
  activeSvg: text,
  svg: text,
  iconLandscapeStyle: style,
  iconSize: positive,
  iconStyle: style,
  isHighlightedTab: bool,
  label: text,
  screen: name,
  stackConfig: stack,
  strokeColor: color,
  strokeWidth: count,
  tabBarIconFillOnFocus: bool,
  tabBarLabelStyle: style,
  tabOptions: object,
  tilesScreenParams: object,
  themeImages: shape({ light: images, dark: images })
});
const drawer = shape({ ...route, screen: name });
export const navigation = either(record(drawer), list(drawer));
export const tabNavigation = shape({
  ...tabColors,
  tabBarIconFillOnFocus: bool,
  tabConfigs: list(
    either(
      name,
      refine(
        tab,
        (value) => object(value) && (value.screen !== undefined || value.stackConfig !== undefined)
      )
    ),
    true
  ),
  themeColors: shape({ light: shape(tabColors), dark: shape(tabColors) })
});
