import * as ExpoVectorIcons from '@expo/vector-icons';
import _camelCase from 'lodash/camelCase';
import _upperFirst from 'lodash/upperFirst';
import React, { useContext } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import * as Tabler from 'tabler-icons-react-native';

import appJson from '../../../app.json';
import { IconLibrary, useIconLibraries } from '../../IconProvider';
import {
  addImage,
  arrowDown,
  arrowLeft,
  arrowNarrowUp,
  arrowRight,
  arrowUp,
  calendarToggle,
  close,
  constructionSite,
  drawerMenu,
  editSetting,
  emptySection,
  filter,
  gps,
  homeFilled,
  info,
  keyboardArrowUpDown,
  like,
  link,
  list,
  location,
  locationActive,
  logo,
  lunch,
  lupe,
  maxTemperature,
  member,
  minTemperature,
  notVerifiedBadge,
  ok,
  oParlCalendar,
  oParlOrganizations,
  oParlPeople,
  ownLocation,
  pen,
  rain,
  routePlanner,
  send,
  service,
  sueBroom,
  sueCheckSmall,
  sueClock,
  sueClockSmall,
  sueEye,
  sueEyeSmall,
  sueFace,
  sueFaceSmall,
  sunDown,
  sunUp,
  unvisible,
  userFilled,
  verifiedBadge,
  visible,
  voucher
} from '../../icons';
import { useTheme } from '../../hooks/useTheme';
import { SettingsContext } from '../../SettingsProvider';
import { normalize } from '../normalize';

import { getCustomSvgIcon, getMappedIconName } from './mappings';

export type IconProps = {
  accessibilityLabel?: string;
  color?: string;
  fillColor?: string;
  hasNoHitSlop?: boolean;
  iconStyle?: StyleProp<ViewStyle>;
  size?: number;
  strokeColor?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
  iconSet?: IconLibrary; // Optional: specify which library to use
};

export const IconSet = Tabler;

export const getHitSlops = (size: number) => {
  const hitSlop = (normalize(44) - size) / 2;

  return hitSlop > 0
    ? {
        top: hitSlop,
        bottom: hitSlop,
        left: hitSlop,
        right: hitSlop
      }
    : undefined;
};

const SvgIcon = ({
  accessibilityLabel,
  color: colorProp,
  fillColor: fillColorProp,
  iconStyle,
  size = normalize(24),
  strokeColor: strokeColorProp,
  strokeWidth = 0,
  style,
  xml
}: IconProps & { xml: (color: string, strokeColor: string, strokeWidth: number) => string }) => {
  const { colors } = useTheme();
  const color = fillColorProp ?? colorProp ?? colors.primary;
  const strokeColor = strokeColorProp || color;

  return (
    <View accessibilityLabel={accessibilityLabel} style={style} hitSlop={getHitSlops(size)}>
      <SvgXml
        xml={xml(color, strokeColor, strokeWidth)}
        width={size}
        height={size}
        style={iconStyle}
      />
    </View>
  );
};

type TablerIconName = keyof typeof Tabler;

type TablerIconComponent = React.ComponentType<{
  color?: string;
  fill?: string;
  size?: number;
  stroke?: number;
  style?: StyleProp<ViewStyle>;
}>;

const getTablerIcon = (name: unknown): TablerIconComponent | undefined => {
  if (typeof name !== 'string' || !name.trim()) return undefined;

  const tablerName = ('Icon' + _upperFirst(_camelCase(name))) as TablerIconName;
  const icon = Tabler?.[tablerName];

  return typeof icon === 'function' ? (icon as TablerIconComponent) : undefined;
};

export const hasNamedIcon = (name: unknown): boolean => {
  if (typeof name !== 'string' || !name.trim()) return false;

  return !!getCustomSvgIcon(name) || !!getTablerIcon(getMappedIconName(name, 'tabler'));
};

/**
 * Get icon component from a specific library
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable complexity */
const getIconComponentFromLibrary = (
  library: IconLibrary,
  iconName: string
): { Component: React.ComponentType<any>; name: string } | null => {
  switch (library) {
    case 'fontawesome': {
      return { Component: ExpoVectorIcons.FontAwesome, name: iconName };
    }
    case 'fontawesome5': {
      return { Component: ExpoVectorIcons.FontAwesome5, name: iconName };
    }
    case 'fontawesome6': {
      return { Component: ExpoVectorIcons.FontAwesome6, name: iconName };
    }
    case 'ionicons': {
      return { Component: ExpoVectorIcons.Ionicons, name: iconName };
    }
    case 'materialcommunityicons': {
      return { Component: ExpoVectorIcons.MaterialCommunityIcons, name: iconName };
    }
    case 'materialicons': {
      return { Component: ExpoVectorIcons.MaterialIcons, name: iconName };
    }
    case 'simplelineicons': {
      return { Component: ExpoVectorIcons.SimpleLineIcons, name: iconName };
    }
    case 'tabler': {
      const Component = getTablerIcon(iconName);

      // Check if Component exists and is actually a component
      return Component ? { Component, name: iconName } : null;
    }
    default:
      return null;
  }
};
/* eslint-enable @typescript-eslint/no-explicit-any */
/* eslint-enable complexity */

/**
 * Try to get icon from specified library
 */
const tryGetIconFromLibrary = (
  name: string,
  library: IconLibrary
): {
  Component: React.ComponentType<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  name: string;
  library: IconLibrary;
} | null => {
  const mappedName = getMappedIconName(name, library);
  const result = getIconComponentFromLibrary(library, mappedName);
  if (!result) return null;

  return { ...result, library };
};

/**
 * Try to get icon from multiple libraries
 */
const tryGetIconFromLibraries = (
  name: string,
  libraries: IconLibrary[]
): {
  Component: React.ComponentType<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  name: string;
  library: IconLibrary;
} | null => {
  for (const library of libraries) {
    const result = tryGetIconFromLibrary(name, library);
    if (result) return result;
  }
  return null;
};

type IconDefaults = { size?: number; strokeWidth?: number };

const bundledIconDefaults = (appJson.expo.extra as { iconDefaults?: IconDefaults })?.iconDefaults;

/* eslint-disable complexity */
const NamedIcon = ({
  accessibilityLabel,
  color: colorProp,
  fillColor,
  hasNoHitSlop = false,
  iconStyle,
  iconSet,
  name,
  strokeColor: strokeColorProp,
  strokeWidth: strokeWidthProp,
  size: sizeProp,
  style
}: IconProps & {
  name: string;
  strokeWidth?: number;
}) => {
  const { colors } = useTheme();
  const { iconLibraries } = useIconLibraries();
  const { globalSettings } = useContext(SettingsContext);
  const configuredDefaults = (globalSettings?.settings as { iconDefaults?: IconDefaults })
    ?.iconDefaults;
  const configuredSize = configuredDefaults?.size;
  const configuredStrokeWidth = configuredDefaults?.strokeWidth;
  const size =
    sizeProp ??
    normalize(
      typeof configuredSize === 'number' && Number.isFinite(configuredSize) && configuredSize > 0
        ? configuredSize
        : bundledIconDefaults?.size ?? 24
    );
  const strokeWidth =
    strokeWidthProp ??
    (typeof configuredStrokeWidth === 'number' &&
    Number.isFinite(configuredStrokeWidth) &&
    configuredStrokeWidth >= 0
      ? configuredStrokeWidth
      : bundledIconDefaults?.strokeWidth ?? 1);
  const strokeColor = strokeColorProp ?? colorProp ?? colors.primary;

  // First, check if there's a custom SVG for this icon (custom SVGs always have priority)
  const customSvg = getCustomSvgIcon(name);

  if (customSvg) {
    return (
      <SvgIcon
        accessibilityLabel={accessibilityLabel}
        color={colorProp}
        fillColor={fillColor}
        iconStyle={iconStyle}
        size={size}
        strokeColor={strokeColorProp}
        strokeWidth={strokeWidth}
        style={style}
        xml={customSvg}
      />
    );
  }

  // Try to get icon from specified iconSet or fallback to configured libraries
  const iconResult = iconSet
    ? tryGetIconFromLibrary(name, iconSet)
    : tryGetIconFromLibraries(name, iconLibraries);

  const IconComponent = iconResult?.Component || Tabler.IconQuestionMark;
  const finalIconName = iconResult?.name || 'question-mark';
  const usedLibrary = iconResult?.library || 'tabler';
  const iconColor = fillColor ?? strokeColor;

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={style}
      hitSlop={hasNoHitSlop ? undefined : getHitSlops(size)}
    >
      {usedLibrary === 'tabler' ? (
        // The component is selected dynamically from the configured icon registry.
        // eslint-disable-next-line react-hooks/static-components
        <IconComponent
          color={strokeColor}
          {...(fillColor !== undefined ? { fill: fillColor } : {})}
          size={size}
          style={iconStyle as any} // eslint-disable-line @typescript-eslint/no-explicit-any
          stroke={strokeWidth}
        />
      ) : (
        // The component is selected dynamically from the configured icon registry.
        // eslint-disable-next-line react-hooks/static-components
        <IconComponent
          name={finalIconName}
          size={size}
          color={iconColor}
          style={iconStyle as any} // eslint-disable-line @typescript-eslint/no-explicit-any
        />
      )}
    </View>
  );
};
/* eslint-enable complexity */

export const Icon = {
  About: (props: IconProps) => <NamedIcon name="about" {...props} />,
  AddImage: (props: IconProps) => <SvgIcon xml={addImage} {...props} />,
  Albums: (props: IconProps) => <NamedIcon name="albums" {...props} />,
  AlertHexagonFilled: (props: IconProps) => <NamedIcon name="alert-hexagon-filled" {...props} />,
  ArrowDown: (props: IconProps) => <SvgIcon xml={arrowDown} {...props} />,
  ArrowDownCircle: (props: IconProps) => <NamedIcon name="arrow-down-circle" {...props} />,
  ArrowLeft: (props: IconProps) => <SvgIcon xml={arrowLeft} {...props} />,
  ArrowRight: (props: IconProps) => <SvgIcon xml={arrowRight} {...props} />,
  ArrowRight2: (props: IconProps) => <NamedIcon name="arrow-right" {...props} />,
  ArrowUp: (props: IconProps) => <SvgIcon xml={arrowUp} {...props} />,
  ArrowNarrowUp: (props: IconProps) => <SvgIcon xml={arrowNarrowUp} {...props} />,
  At: (props: IconProps) => <NamedIcon name="at" {...props} />,
  BookmarkEmpty: (props: IconProps) => <NamedIcon name="bookmark" {...props} />,
  BookmarkFilled: (props: IconProps) => <NamedIcon name="bookmark-filled" {...props} />,
  Calendar: (props: IconProps) => <NamedIcon name="calendar" {...props} />,
  CalendarToggle: (props: IconProps) => <SvgIcon xml={calendarToggle} {...props} />,
  Camera: (props: IconProps) => <NamedIcon name="camera" {...props} />,
  Check: (props: IconProps) => <NamedIcon name="check" {...props} />,
  Circle: (props: IconProps) => <NamedIcon name="circle" {...props} />,
  CircleCheckFilled: (props: IconProps) => <NamedIcon name="circle-check-filled" {...props} />,
  Clock: (props: IconProps) => <NamedIcon name="clock" {...props} />,
  Close: (props: IconProps) => <SvgIcon xml={close} {...props} />,
  CloseCircle: (props: IconProps) => <NamedIcon name="close-circle" {...props} />,
  CloseCircleOutline: (props: IconProps) => <NamedIcon name="close-circle-outline" {...props} />,
  Company: (props: IconProps) => <NamedIcon name="company" {...props} />,
  CondenseMap: (props: IconProps) => <NamedIcon name="condense-map" {...props} />,
  ConstructionSite: (props: IconProps) => <SvgIcon xml={constructionSite} {...props} />,
  Copy: (props: IconProps) => <NamedIcon name="copy" {...props} />,
  Document: (props: IconProps) => <NamedIcon name="document" {...props} />,
  DrawerMenu: (props: IconProps) => (
    <SvgIcon xml={drawerMenu} {...props} strokeWidth={props.strokeWidth ?? 1.75} />
  ),
  EditSetting: (props: IconProps) => (
    <SvgIcon xml={editSetting} {...props} strokeWidth={props.strokeWidth ?? 1.75} />
  ),
  EmptySection: (props: IconProps) => <SvgIcon xml={emptySection} {...props} />,
  ExpandMap: (props: IconProps) => <NamedIcon name="expand-map" {...props} />,
  Flag: (props: IconProps) => <NamedIcon name="flag" {...props} />,
  Filter: (props: IconProps) => <SvgIcon xml={filter} {...props} />,
  GPS: (props: IconProps) => <SvgIcon xml={gps} {...props} />,
  HeartEmpty: (props: IconProps) => <NamedIcon name="heart-empty" {...props} />,
  HeartFilled: (props: IconProps) => <NamedIcon name="heart-filled" {...props} />,
  Home: (props: IconProps) => <NamedIcon name="home" {...props} />,
  HomeFilled: (props: IconProps) => <SvgIcon xml={homeFilled} {...props} />,
  Info: (props: IconProps) => <SvgIcon xml={info} {...props} />,
  KeyboardArrowUpDown: (props: IconProps) => <SvgIcon xml={keyboardArrowUpDown} {...props} />,
  Like: (props: IconProps) => <SvgIcon xml={like} {...props} />,
  Link: (props: IconProps) => <SvgIcon xml={link} {...props} />,
  List: (props: IconProps) => <SvgIcon xml={list} {...props} />,
  Location: (props: IconProps) => (
    <SvgIcon xml={location} {...props} strokeWidth={props.strokeWidth ?? 1} />
  ),
  LocationActive: (props: IconProps) => (
    <SvgIcon xml={locationActive} {...props} strokeWidth={props.strokeWidth ?? 1} />
  ),
  Login: (props: IconProps) => <NamedIcon name="login-2" {...props} />,
  Logo: (props: IconProps) => <SvgIcon xml={logo} {...props} />,
  Logout: (props: IconProps) => <NamedIcon name="logout-2" {...props} />,
  Lunch: (props: IconProps) => <SvgIcon xml={lunch} {...props} />,
  Lupe: (props: IconProps) => <SvgIcon xml={lupe} {...props} />,
  Mail: (props: IconProps) => <NamedIcon name="mail" {...props} />,
  Map: (props: IconProps) => <NamedIcon name="map" {...props} />,
  MaxTemperature: (props: IconProps) => <SvgIcon xml={maxTemperature} {...props} />,
  Member: (props: IconProps) => <SvgIcon xml={member} {...props} />,
  MinTemperature: (props: IconProps) => <SvgIcon xml={minTemperature} {...props} />,
  NamedIcon,
  NotVerifiedBadge: (props: IconProps) => <SvgIcon xml={notVerifiedBadge} {...props} />,
  Ok: (props: IconProps) => <SvgIcon xml={ok} {...props} />,
  OParlCalendar: (props: IconProps) => <SvgIcon xml={oParlCalendar} {...props} />,
  OParlOrganizations: (props: IconProps) => <SvgIcon xml={oParlOrganizations} {...props} />,
  OParlPeople: (props: IconProps) => <SvgIcon xml={oParlPeople} {...props} />,
  OwnLocation: (props: IconProps) => (
    <SvgIcon xml={ownLocation} {...props} strokeWidth={props.strokeWidth ?? 1} />
  ),
  Pause: (props: IconProps) => <NamedIcon name="pause" {...props} />,
  Pen: (props: IconProps) => (
    <SvgIcon xml={pen} {...props} strokeWidth={props.strokeWidth ?? 1.75} />
  ),
  Pencil: (props: IconProps) => <NamedIcon name="pencil" {...props} />,
  PencilPlus: (props: IconProps) => <NamedIcon name="pencil-plus" {...props} />,
  Phone: (props: IconProps) => <NamedIcon name="phone" {...props} />,
  Pin: (props: IconProps) => <NamedIcon name="pin" {...props} />,
  PinFilled: (props: IconProps) => <NamedIcon name="pin-filled" {...props} />,
  Play: (props: IconProps) => <NamedIcon name="play" {...props} />,
  Plus: (props: IconProps) => <NamedIcon name="plus" {...props} />,
  Profile: (props: IconProps) => <NamedIcon name="profile" {...props} />,
  ProfileFilled: (props: IconProps) => <SvgIcon xml={userFilled} {...props} />,
  RadioButtonEmpty: (props: IconProps) => <NamedIcon name="radio-button-empty" {...props} />,
  RadioButtonFilled: (props: IconProps) => <NamedIcon name="radio-button-filled" {...props} />,
  Rain: (props: IconProps) => <SvgIcon xml={rain} {...props} />,
  RoutePlanner: (props: IconProps) => <SvgIcon xml={routePlanner} {...props} />,
  Search: (props: IconProps) => <NamedIcon name="search" {...props} />,
  Send: (props: IconProps) => <SvgIcon xml={send} {...props} />,
  Service: (props: IconProps) => <SvgIcon xml={service} {...props} />,
  Settings: (props: IconProps) => <NamedIcon name="settings" {...props} />,
  Share: (props: IconProps) => <NamedIcon name="share" {...props} />,
  Square: (props: IconProps) => <NamedIcon name="square" {...props} />,
  SquareCheckFilled: (props: IconProps) => <NamedIcon name="square-check-filled" {...props} />,
  SueBroom: (props: IconProps) => <SvgIcon xml={sueBroom} {...props} />,
  SueCheckSmall: (props: IconProps) => <SvgIcon xml={sueCheckSmall} {...props} />,
  SueClock: (props: IconProps) => <SvgIcon xml={sueClock} {...props} />,
  SueClockSmall: (props: IconProps) => <SvgIcon xml={sueClockSmall} {...props} />,
  SueEye: (props: IconProps) => <SvgIcon xml={sueEye} {...props} />,
  SueEyeSmall: (props: IconProps) => <SvgIcon xml={sueEyeSmall} {...props} />,
  SueFace: (props: IconProps) => <SvgIcon xml={sueFace} {...props} />,
  SueFaceSmall: (props: IconProps) => <SvgIcon xml={sueFaceSmall} {...props} />,
  SunDown: (props: IconProps) => <SvgIcon xml={sunDown} {...props} />,
  SunUp: (props: IconProps) => <SvgIcon xml={sunUp} {...props} />,
  Surveys: (props: IconProps) => <NamedIcon name="surveys" {...props} />,
  Trash: (props: IconProps) => <NamedIcon name="trash" {...props} />,
  Unvisible: (props: IconProps) => <SvgIcon xml={unvisible} {...props} />,
  Url: (props: IconProps) => <NamedIcon name="url" {...props} />,
  VerifiedBadge: (props: IconProps) => <SvgIcon xml={verifiedBadge} {...props} />,
  Visible: (props: IconProps) => <SvgIcon xml={visible} {...props} />,
  Volunteer: (props: IconProps) => <NamedIcon name="volunteer" {...props} />,
  Voucher: (props: IconProps) => <SvgIcon xml={voucher} {...props} />
};
