import { isValidThemeColor } from '../../helpers/themeHelper';

import {
  bool,
  color,
  count,
  either,
  finite,
  integer,
  list,
  dictionary,
  oneOf,
  positive,
  record,
  Rule,
  shape,
  strings,
  text,
  themed
} from './rules';

const scale = integer(0, 6);
const palette = record(isValidThemeColor);
export const accessibility = shape({
  defaults: shape({
    boldText: bool,
    boldTextEnabled: bool,
    highContrastEnabled: bool,
    isGrayscaleEnabled: bool,
    readAloudEnabled: bool,
    reduceMotionEnabled: bool,
    reduceTransparencyEnabled: bool,
    switchLabels: bool,
    switchLabelsEnabled: bool,
    textScaleLevel: scale,
    textScaling: scale,
    themeMode: oneOf('system', 'dark', 'light')
  }),
  enabledFeatures: record(bool),
  themePalettes: shape({ light: palette, dark: palette })
});

const dimension = either(finite, (value) => text(value) && /^(auto|-?\d+(\.\d+)?%)$/.test(value));
const styleField = (key: string): Rule => {
  if (key === 'dark') return style;
  if (/Color$|^color$/.test(key)) return color;
  if (
    /^(margin|padding)|^(min|max)?(Width|Height)$|^(width|height|top|left|right|bottom)$/.test(key)
  )
    return dimension;
  if (
    /Radius$|Width$|^(opacity|flex|flexGrow|flexShrink|letterSpacing|lineHeight|gap|zIndex)$/.test(
      key
    )
  )
    return finite;
  if (key === 'fontSize') return positive;
  if (key === 'transform') return list(record(either(text, finite, list(finite))));
  if (key === 'shadowOffset') return shape({ height: finite, width: finite });
  return either(text, finite, bool);
};

export const style = dictionary(styleField);

const listItem = themed({
  containerStyle: style,
  contentContainerStyle: style,
  contentSequence: strings,
  imageBorderRadius: count,
  imageStyle: style,
  textsStyle: themed({
    generalStyle: style,
    subtitleStyle: style,
    titleStyle: style,
    overtitleStyle: style
  })
});
const colorMap = dictionary((key) => (key === 'dark' ? either(record(color), color) : color));

export const widgetStyle = themed({ fontStyle: style, iconStyle: style, widgetStyle: style });

export const designSystem = themed({
  serviceTiles: themed({
    fontStyle: style,
    iconStyle: style,
    tileStyle: style,
    numberOfLines: count
  }),
  widgets: widgetStyle,
  staticContentList: listItem,
  sueListItem: listItem,
  sueProgress: themed({ subtitleStyle: style, titleStyle: style, textContainer: style }),
  sueStatus: themed({
    containerStyle: style,
    textStyle: style,
    mapPinColors: themed({
      activeBackgroundColors: colorMap,
      activeIconColors: colorMap,
      backgroundColors: colorMap,
      iconColors: colorMap
    }),
    statusBorderColors: colorMap,
    statusTextColors: colorMap,
    statusTextColorsFilter: colorMap,
    statusViewColorsFilter: colorMap,
    statuses: list(
      themed({ status: text, matchingStatuses: strings, codesForFilter: text, iconName: text })
    )
  })
});
