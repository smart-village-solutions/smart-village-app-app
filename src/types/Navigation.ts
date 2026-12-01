import { BottomTabNavigationOptions } from 'expo-router/js-tabs';
import { RouteProp } from 'expo-router/react-navigation';
import { StackNavigationOptions } from 'expo-router/js-stack';
import { ComponentType } from 'react';
import { ViewStyle } from 'react-native';

import { IconLibrary } from '../IconProvider';

import type { ResolvedThemeMode } from './Theme';

export enum ScreenName {
  About = 'About',
  ARShow = 'ARShow',
  ARInfo = 'ARInfo',
  ArtworkDetail = 'ArtworkDetail',
  BusCategory = 'BusCategory',
  BusDetail = 'BusDetail',
  BusDetailFallback = 'BBBUSDetail',
  BusIndex = 'BusIndex',
  BusIndexFallback = 'BBBUSIndex',
  BookmarkCategory = 'BookmarkCategory',
  Bookmarks = 'Bookmarks',
  Category = 'Category',
  Chatbot = 'Chatbot',
  CitySelection = 'CitySelection',
  Company = 'Company',
  ConstructionSiteDetail = 'ConstructionSiteDetail',
  ConstructionSiteOverview = 'ConstructionSiteOverview',
  ConsulHomeScreen = 'ConsulHomeScreen',
  ConsulRegisterScreen = 'ConsulRegisterScreen',
  ConsulRegisteredScreen = 'ConsulRegisteredScreen',
  ConsulLoginScreen = 'ConsulLoginScreen',
  ConsulIndexScreen = 'ConsulIndexScreen',
  ConsulDetailScreen = 'ConsulDetailScreen',
  ConsulStartNewScreen = 'ConsulStartNewScreen',
  DefectReportForm = 'DefectReportForm',
  DataProvider = 'DataProvider',
  Detail = 'Detail',
  DocIcons = 'DocIcons',
  EncounterData = 'EncounterData',
  EncounterHome = 'EncounterHome',
  EncounterRegistration = 'EncounterRegistration',
  EncounterScanner = 'EncounterScanner',
  EncounterUserDetail = 'EncounterUserDetail',
  Events = 'Events',
  EventSuggestion = 'EventSuggestion',
  Feedback = 'Feedback',
  FloorPlan = 'FloorPlan',
  Form = 'Form',
  GiftSeries = 'GiftSeries',
  GiftSeriesCreate = 'GiftSeriesCreate',
  GiftSeriesEdit = 'GiftSeriesEdit',
  Home = 'Home',
  Html = 'Html',
  Index = 'Index',
  Lunch = 'Lunch',
  Map = 'Map',
  MapView = 'MapView',
  MultiButton = 'MultiButton',
  NestedInfo = 'NestedInfo',
  Noticeboard = 'Noticeboard',
  NoticeboardForm = 'NoticeboardForm',
  NoticeboardMemberIndex = 'NoticeboardMemberIndex',
  NoticeboardSuccess = 'NoticeboardSuccess',
  OParlCalendar = 'OParlCalendar',
  OParlDetail = 'OParlDetail',
  OParlOrganizations = 'OParlOrganizations',
  OParlOverview = 'OParlOverview',
  OParlPersons = 'OParlPersons',
  OParlSearch = 'OParlSearch',
  Pdf = 'Pdf',
  ParticipationProjectHome = 'ParticipationProject',
  ParticipationProjectMap = 'ParticipationProjectMap',
  Profile = 'Profile',
  ProfileContent = 'ProfileContent',
  ProfileConversations = 'ProfileConversations',
  ProfileCreateContentForm = 'ProfileCreateContentForm',
  ProfileCreateContentHome = 'ProfileCreateContentHome',
  ProfileDelete = 'ProfileDelete',
  ProfileEditMail = 'ProfileEditMail',
  ProfileEditPassword = 'ProfileEditPassword',
  ProfileLogin = 'ProfileLogin',
  ProfileMessaging = 'ProfileMessaging',
  ProfileRegistration = 'ProfileRegistration',
  ProfileResetPassword = 'ProfileResetPassword',
  ProfileSettings = 'ProfileSettings',
  ProfileSignup = 'ProfileSignup',
  ProfileUpdate = 'ProfileUpdate',
  Search = 'Search',
  Service = 'Service',
  Settings = 'Settings',
  SueHome = 'SueHome',
  SueList = 'SueList',
  SueMap = 'SueMap',
  SueReport = 'SueReport',
  SueReportMapView = 'SueReportMapView',
  SurveyDetail = 'SurveyDetail',
  SurveyOverview = 'SurveyOverview',
  TilesScreen = 'TilesScreen',
  TourStopDetail = 'TourStopDetail',
  VolunteerDetail = 'VolunteerDetail',
  VolunteerForm = 'VolunteerForm',
  VolunteerGroupSearch = 'VolunteerGroupSearch',
  VolunteerHome = 'VolunteerHome',
  VolunteerIndex = 'VolunteerIndex',
  VolunteerLogin = 'VolunteerLogin',
  VolunteerLogout = 'VolunteerLogout',
  VolunteerMe = 'VolunteerMe',
  VolunteerPersonal = 'VolunteerPersonal',
  VolunteerRegistered = 'VolunteerRegistered',
  VolunteerRegistration = 'VolunteerRegistration',
  VolunteerSettings = 'VolunteerSettings',
  VolunteerSignup = 'VolunteerSignup',
  VolunteerStream = 'VolunteerStream',
  VoucherDetail = 'VoucherDetail',
  VoucherHome = 'VoucherHome',
  VoucherIndex = 'VoucherIndex',
  VoucherLogin = 'VoucherLogin',
  VoucherScanner = 'VoucherScanner',
  WalletCardAdd = 'WalletCardAdd',
  WalletCardDetail = 'WalletCardDetail',
  WalletCardsList = 'WalletCardsList',
  WalletHome = 'WalletHome',
  WasteCollection = 'WasteCollection',
  WasteCollectionSettings = 'WasteCollectionSettings',
  Weather = 'Weather',
  Web = 'Web',
  WhistleblowCode = 'WhistleblowCode',
  WhistleblowForm = 'WhistleblowForm'
}

export type ScreenOptions =
  | StackNavigationOptions
  | ((props: {
      // eslint-disable-next-line @typescript-eslint/ban-types
      route: RouteProp<Record<string, object | undefined>, string>;
      navigation: any;
    }) => StackNavigationOptions)
  | undefined;

export type TabOptions =
  | BottomTabNavigationOptions
  | ((props: {
      // eslint-disable-next-line @typescript-eslint/ban-types
      route: RouteProp<Record<string, object | undefined>, string>;
      navigation: any;
    }) => BottomTabNavigationOptions)
  | undefined;

export type ScreenConfig = {
  routeName: ScreenName;
  screenComponent: ComponentType<any>;
  screenOptions?: ScreenOptions;
  // eslint-disable-next-line @typescript-eslint/ban-types
  initialParams?: Object;
};

export type StackConfig = {
  initialRouteName: ScreenName;
  screenOptions?: ScreenOptions;
  screenConfigs: ScreenConfig[];
};

export type TabImageConfiguration = {
  activeIcon?: string;
  icon?: string;
};

export type TabIconConfiguration = TabImageConfiguration & {
  activeIconName?: string;
  activeSvg?: string;
  iconName?: string;
  svg?: string;
  themeImages?: Partial<Record<ResolvedThemeMode, TabImageConfiguration>>;
};

export type CustomTab = TabIconConfiguration & {
  accessibilityLabel: string;
  iconLandscapeStyle?: ViewStyle;
  iconSet?: IconLibrary;
  iconSize?: number;
  iconStyle?: ViewStyle;
  isHighlightedTab?: boolean;
  label: string;
  params?: Record<string, unknown>;
  screen: ScreenName;
  strokeColor?: string;
  strokeWidth?: number;
  tabBarIconFillOnFocus?: boolean;
  tabBarLabelStyle?: ViewStyle;
  tilesScreenParams?: Record<string, unknown>;
};

export type TabConfig = {
  stackConfig: StackConfig;
  tabOptions: TabOptions;
};

export type TabBarColorConfig = {
  activeTintColor: string;
  inactiveTintColor: string;
  activeBackgroundColor: string;
  inactiveBackgroundColor: string;
};

export type TabNavigatorConfig = TabBarColorConfig & {
  tabConfigs: (CustomTab | string | TabConfig)[];
};

export type TabNavigationStaticContent = Partial<TabBarColorConfig> & {
  tabBarIconFillOnFocus?: boolean;
  tabConfigs: (CustomTab | string | TabConfig)[];
  themeColors?: Partial<Record<ResolvedThemeMode, Partial<TabBarColorConfig>>>;
};

export type NavigatorConfig = { type: 'drawer' } | { type: 'tab' };

export type RouteTarget = {
  params?: Record<string, unknown>;
  routeName: string;
  targetTabIndex?: number;
};
