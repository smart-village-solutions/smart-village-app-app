import _sortBy from 'lodash/sortBy';
import moment from 'moment';
import PropTypes from 'prop-types';
import React, { useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView as NativeScrollView,
  StyleSheet,
  TouchableOpacity,
  View
} from 'react-native';
import { Calendar as RNCalendar } from 'react-native-calendars';
import { Overlay } from 'react-native-elements';
import { ScrollView } from 'react-native-gesture-handler';

import {
  AccessibilityHeader,
  BoldText,
  Button,
  CalendarListToggle,
  DefaultKeyboardAvoidingView,
  DrawerHeader,
  HeaderLeft,
  LoadingSpinner,
  RegularText,
  renderArrow,
  SafeAreaViewFlex,
  WasteCalendarLegend,
  WasteHeader,
  WasteInputForm,
  WasteList,
  Wrapper,
  WrapperRow
} from '../components';
import { HEADER_RIGHT_ICON_STROKE_WIDTH } from '../components/headerIconConfig';
import { DayComponent } from '../components/DayComponent';
import { FeedbackFooter } from '../components/FeedbackFooter';
import { consts, device, Icon, normalize, texts } from '../config';
import { momentFormat, parseListItemsFromQuery } from '../helpers';
import { getCalendarTheme, setupLocales } from '../helpers/calendarHelper';
import {
  useKeyboardHeight,
  useRenderSuggestions,
  useTriggerExport,
  useWasteStreetEditRequest,
  useWasteStreetRehydration,
  useWasteMarkedDates,
  useWasteStreet,
  useWasteTypes,
  useWasteUsedTypes
} from '../hooks';
import { NetworkContext } from '../NetworkProvider';
import { QUERY_TYPES } from '../queries';
import { SettingsContext } from '../SettingsProvider';
import { ScreenName } from '../types';
import { useThemeStyles } from '../hooks/useThemeStyles';
import { useTheme } from '../hooks/useTheme';

setupLocales();

const { CALENDAR } = consts;
const { DOT_SIZE } = CALENDAR;

export const today = moment().format('YYYY-MM-DD');

/** @param {string | number} [selectedStreetId] */
export const getLocationData = (streetData, selectedStreetId) => {
  const address = streetData?.wasteAddresses?.[0];
  if (typeof address?.street !== 'string' || !address.street.trim()) return;
  if (selectedStreetId != null && String(address.id) !== String(selectedStreetId)) return;

  const { city, street, zip } = address;
  return { city, street, zip };
};

const renderWasteHeaderRight = ({
  goToReminder,
  navigation,
  navigationType,
  canShowSchedule,
  styles
}) => {
  if (!canShowSchedule) {
    return navigationType === 'drawer' ? (
      <WrapperRow itemsCenter style={styles.headerRight}>
        <AccessibilityHeader style={styles.icon} />
        <DrawerHeader navigation={navigation} style={[styles.icon, styles.noPaddingLeft]} />
      </WrapperRow>
    ) : null;
  }

  return (
    <WrapperRow itemsCenter style={styles.headerRight}>
      <HeaderLeft
        onPress={goToReminder}
        backImage={({ tintColor }) => (
          <Icon.EditSetting
            color={tintColor}
            size={normalize(20)}
            style={styles.icon}
            strokeWidth={HEADER_RIGHT_ICON_STROKE_WIDTH}
          />
        )}
      />
      <AccessibilityHeader style={styles.icon} />
      {navigationType === 'drawer' && (
        <DrawerHeader navigation={navigation} style={[styles.icon, styles.noPaddingLeft]} />
      )}
    </WrapperRow>
  );
};

/**
 * WasteCollectionScreen component handles the waste collection screen functionality.
 * It manages the state and logic for displaying waste collection information, including
 * waste addresses, types, and calendar events. It also provides navigation to the waste
 * reminder screen and handles user interactions for selecting city and street inputs.
 */
/* eslint-disable complexity */
export const WasteCollectionScreen = ({ navigation, route }) => {
  const { colors } = useTheme();

  const styles = useThemeStyles(createStyles);
  const { globalSettings } = useContext(SettingsContext);
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const { navigation: navigationType, settings = {}, waste = {} } = globalSettings;
  const { wasteAddresses = {} } = settings;
  const {
    hasCalendar = true,
    hasExport = true,
    hasHeaderSearchBarOption = false,
    texts: wasteAddressesTexts = {},
    twoStep: hasWasteAddressesTwoStep = false
  } = wasteAddresses;
  const wasteTexts = { ...texts.wasteCalendar, ...wasteAddressesTexts };
  const [isRehydrating, setIsRehydrating] = useState(false);
  const [selectedStreetId, setSelectedStreetId] = useState(waste.streetId);
  const [showCalendar, setShowCalendar] = useState(false);
  const [isDayOverlayVisible, setIsDayOverlayVisible] = useState(false);
  const [selectedDay, setSelectedDay] = useState('');
  const [isEditingStreet, setIsEditingStreet] = useState(false);
  const renderSuggestions = useRenderSuggestions((item) => {
    if (item?.id) {
      setSelectedStreetId(item.id);
      setIsEditingStreet(false);
      navigation.navigate(ScreenName.WasteCollectionSettings, { currentSelectedStreetId: item.id });
    }
  });
  const { setInputValue, setInputValueCity, setInputValueCitySelected } = renderSuggestions;
  const { data: typesData, loading: typesLoading, refetch: refetchTypes } = useWasteTypes();
  const {
    data: streetData,
    loading: streetLoading,
    refetch: refetchStreet
  } = useWasteStreet({ selectedStreetId });
  const locationData = useMemo(
    () => (selectedStreetId ? getLocationData(streetData, selectedStreetId) : undefined),
    [streetData, selectedStreetId]
  );
  const usedTypes = useWasteUsedTypes({ streetData, typesData });
  const hasUnavailableAddress = !!selectedStreetId && !locationData && !streetLoading;
  const showAddressForm = isEditingStreet || !selectedStreetId || hasUnavailableAddress;
  const canCancelStreetEdit = isEditingStreet && !!locationData;
  const canShowSchedule = !showAddressForm && !!locationData && !!typesData && !!usedTypes;
  const selectedTypes = useMemo(() => {
    if (!usedTypes) return;

    return Object.fromEntries(
      (waste.selectedTypeKeys ?? Object.keys(usedTypes)).map((typeKey) => [
        typeKey,
        usedTypes[typeKey]
      ])
    );
  }, [usedTypes, waste.selectedTypeKeys]);
  const { triggerExport } = useTriggerExport({ streetData, wasteTexts });
  const markedDates = useWasteMarkedDates({
    streetData,
    selectedTypes: selectedTypes || typesData
  });
  const keyboardHeight = useKeyboardHeight();
  const isIOS = device.platform === 'ios';
  const query = QUERY_TYPES.WASTE_STREET;

  const [refreshing, setRefreshing] = useState(false);
  const refreshInFlight = useRef(null);
  const { refresh: refreshTitle, refreshOffline, refreshFailed } = wasteTexts;
  const refresh = useCallback(async () => {
    if (!selectedStreetId || refreshInFlight.current?.streetId === selectedStreetId) return;
    if (!isConnected || !isMainserverUp) {
      Alert.alert(refreshTitle, refreshOffline);
      return;
    }

    const request = { streetId: selectedStreetId };
    refreshInFlight.current = request;
    setRefreshing(true);
    try {
      // Keep the gesture busy until both requests finish, even if one fails first.
      const results = await Promise.allSettled([refetchStreet(), refetchTypes()]);
      if (
        refreshInFlight.current === request &&
        results.some(({ status }) => status === 'rejected')
      ) {
        Alert.alert(refreshTitle, refreshFailed);
      }
    } finally {
      if (refreshInFlight.current === request) {
        refreshInFlight.current = null;
        setRefreshing(false);
      }
    }
  }, [
    selectedStreetId,
    isConnected,
    isMainserverUp,
    refetchStreet,
    refetchTypes,
    refreshTitle,
    refreshOffline,
    refreshFailed
  ]);

  const refreshControl = useMemo(
    () => (
      <RefreshControl
        refreshing={refreshing}
        onRefresh={refresh}
        colors={[colors.refreshControl]}
        tintColor={colors.refreshControl}
      />
    ),
    [colors.refreshControl, refresh, refreshing]
  );

  const listItems = useMemo(() => {
    if (!markedDates || !selectedTypes) return;

    const parsedListItem = parseListItemsFromQuery(query, markedDates);

    // sort by listDate and filter out all entries in the past and that have no dots
    return _sortBy(parsedListItem, 'listDate').filter((item) => {
      if (!item.dots?.length) return false;

      const dotsColors = item.dots.map((dot) => dot.color);
      const hasMatchesForItem = Object.keys(selectedTypes).some(
        (typeKey) => selectedTypes[typeKey] && dotsColors?.includes(selectedTypes[typeKey].color)
      );

      return item.listDate >= today && hasMatchesForItem;
    });
  }, [markedDates, query, selectedTypes]);

  // Ensures that when the screen comes into focus, the state is properly reset and rehydrated.
  // If a street id already exists in the waste settings, it is used to set the `selectedStreetId`
  // state. The `isRehydrating` flag prevents unnecessary UI updates during this process.
  const rehydrateSelectedStreet = useCallback(() => {
    setIsRehydrating(true);
    if (waste.streetId) setSelectedStreetId(waste.streetId);
    setIsRehydrating(false);
  }, [waste.streetId]);

  useWasteStreetRehydration({
    editStreet: route?.params?.editStreet,
    isReset: isEditingStreet,
    onRehydrate: rehydrateSelectedStreet
  });

  const goToReminder = useCallback(
    () =>
      navigation.navigate(ScreenName.WasteCollectionSettings, {
        currentSelectedStreetId: selectedStreetId
      }),
    [navigation, selectedStreetId]
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        renderWasteHeaderRight({
          goToReminder,
          navigation,
          navigationType,
          canShowSchedule,
          styles
        })
    });

    if (canCancelStreetEdit) {
      navigation.setOptions({
        headerLeft: () => (
          <HeaderLeft
            onPress={() => setIsEditingStreet(false)}
            text={consts.a11yLabel.closeIcon}
            backImage={({ tintColor }) => (
              <Icon.Close
                color={tintColor}
                size={normalize(22)}
                style={{ paddingHorizontal: normalize(14) }}
              />
            )}
          />
        )
      });
    } else {
      navigation.setOptions({
        headerLeft: () => <HeaderLeft onPress={navigation.goBack} />
      });
    }
  }, [canCancelStreetEdit, canShowSchedule, goToReminder, navigation, navigationType, styles]);

  const editStreet = useCallback(() => {
    setInputValue('');
    setInputValueCity('');
    setInputValueCitySelected(false);
    setIsEditingStreet(true);
  }, [setInputValue, setInputValueCity, setInputValueCitySelected]);

  useWasteStreetEditRequest({
    editStreet: route?.params?.editStreet,
    onReset: editStreet,
    onRequestHandled: () => navigation.setParams({ editStreet: undefined })
  });

  const wasteHeader = useCallback(() => {
    return <WasteHeader locationData={locationData} onPress={editStreet} />;
  }, [locationData, editStreet]);

  const wasteList = useCallback(() => {
    return (
      <WasteList
        data={selectedStreetId ? listItems : []}
        query={query}
        refreshControl={selectedStreetId ? refreshControl : undefined}
        selectedTypes={selectedTypes}
      />
    );
  }, [selectedStreetId, listItems, query, refreshControl, selectedTypes]);

  const onDayPress = useCallback((day) => {
    setSelectedDay(day.dateString);
    setIsDayOverlayVisible(true);
  }, []);

  const isLoadingSchedule =
    (streetLoading && !locationData) ||
    (isConnected && isMainserverUp && typesLoading && !typesData);

  if (isRehydrating || (!refreshing && !showAddressForm && isLoadingSchedule)) {
    return <LoadingSpinner loading />;
  }

  return (
    <SafeAreaViewFlex>
      {canShowSchedule ? (
        !hasHeaderSearchBarOption || showCalendar ? (
          <>
            {wasteHeader()}
            {hasCalendar && (
              <CalendarListToggle showCalendar={showCalendar} setShowCalendar={setShowCalendar} />
            )}
            {showCalendar ? (
              <>
                <NativeScrollView
                  alwaysBounceVertical
                  contentContainerStyle={styles.calendarContent}
                  refreshControl={refreshControl}
                >
                  <Wrapper>
                    <RegularText small>{wasteTexts.calendarIntro}</RegularText>
                  </Wrapper>
                  <RNCalendar
                    dayComponent={DayComponent}
                    firstDay={1}
                    markedDates={markedDates}
                    markingType="multi-dot"
                    onDayPress={onDayPress}
                    renderArrow={renderArrow}
                    theme={{
                      ...getCalendarTheme(colors),
                      dotStyle: {
                        borderRadius: DOT_SIZE / 2,
                        height: DOT_SIZE,
                        marginBottom: normalize(8),
                        marginTop: normalize(8),
                        width: DOT_SIZE
                      }
                    }}
                  />

                  {!!hasExport && (
                    <View style={styles.paddingTop}>
                      <Wrapper style={styles.noPaddingBottom}>
                        <Button
                          title={wasteTexts.exportButton}
                          notFullWidth
                          onPress={() => triggerExport({ selectedTypes: waste.selectedTypeKeys })}
                        />
                      </Wrapper>
                    </View>
                  )}
                  <FeedbackFooter containerStyle={styles.feedbackContainer} />
                </NativeScrollView>
                <Overlay
                  animationType="fade"
                  isVisible={isDayOverlayVisible}
                  onBackdropPress={() => setIsDayOverlayVisible(false)}
                  windowBackgroundColor={colors.overlayRgba}
                  overlayStyle={[styles.overlay, styles.overlayWidth]}
                  supportedOrientations={['portrait', 'landscape']}
                >
                  {!!selectedDay && (
                    <WrapperRow spaceBetween>
                      <BoldText>{momentFormat(selectedDay, 'dddd, DD.MM.YYYY')}</BoldText>

                      <TouchableOpacity
                        accessibilityLabel={consts.a11yLabel.closeIcon}
                        accessibilityRole="button"
                        onPress={() => setIsDayOverlayVisible(false)}
                        style={styles.overlayCloseButton}
                      >
                        <Icon.Close size={normalize(20)} color={colors.text} />
                      </TouchableOpacity>
                    </WrapperRow>
                  )}

                  {!!usedTypes && (
                    <WasteCalendarLegend
                      data={usedTypes}
                      selectedDay={markedDates?.[selectedDay]}
                    />
                  )}

                  <Button title={texts.close} onPress={() => setIsDayOverlayVisible(false)} />
                </Overlay>
              </>
            ) : (
              wasteList()
            )}
          </>
        ) : (
          <>
            {wasteHeader()}
            {hasCalendar && (
              <CalendarListToggle showCalendar={showCalendar} setShowCalendar={setShowCalendar} />
            )}
            {wasteList()}
          </>
        )
      ) : showAddressForm ? (
        // Use native keyboard insets on iOS so the scroll range follows the keyboard on rotation.
        <DefaultKeyboardAvoidingView enabled={!isIOS}>
          <ScrollView
            automaticallyAdjustKeyboardInsets={isIOS}
            keyboardDismissMode="none"
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled
          >
            <Wrapper>
              {hasUnavailableAddress && !isEditingStreet && (
                <View accessibilityRole="alert">
                  <RegularText small>{wasteTexts.addressUnavailable}</RegularText>
                  <Button
                    disabled={refreshing}
                    onPress={() => refresh()}
                    title={wasteTexts.wasteReminderFailedAction}
                  />
                </View>
              )}
              <RegularText small>
                {hasWasteAddressesTwoStep ? wasteTexts.hintCityAndStreet : wasteTexts.hintStreet}
              </RegularText>
            </Wrapper>
            <WasteInputForm renderSuggestions={renderSuggestions} />
          </ScrollView>
        </DefaultKeyboardAvoidingView>
      ) : (
        <Wrapper>
          <View accessibilityRole="alert">
            <RegularText>{wasteTexts.scheduleUnavailable}</RegularText>
          </View>
          <Button
            disabled={refreshing}
            onPress={() => refresh()}
            title={wasteTexts.wasteReminderFailedAction}
          />
          <Button onPress={editStreet} title={wasteTexts.changeWasteLocation} />
        </Wrapper>
      )}
      {showAddressForm && !keyboardHeight && (
        <FeedbackFooter containerStyle={styles.feedbackContainer} />
      )}

      {!!hasExport && !showCalendar && canShowSchedule && (
        <View
          style={[
            styles.paddingTop,
            styles.exportButtonContainer,
            getPositionStyleByNavigation({ navigationType }).position
          ]}
        >
          <Wrapper noPaddingBottom>
            <Button
              title={wasteTexts.exportButton}
              notFullWidth
              onPress={() => triggerExport({ selectedTypes: waste.selectedTypeKeys })}
            />
          </Wrapper>
        </View>
      )}
    </SafeAreaViewFlex>
  );
};
/* eslint-enable complexity */

export const createStyles = (colors) => ({
  calendarContent: {
    flexGrow: 1
  },
  exportButtonContainer: {
    alignSelf: 'center',
    position: 'absolute',
    width: '100%'
  },

  feedbackContainer: {
    flex: 0,
    justifyContent: 'flex-end',
    marginTop: normalize(10)
  },

  headerRight: {
    alignItems: 'center',
    paddingRight: normalize(8)
  },

  icon: {
    paddingHorizontal: normalize(16)
  },

  noPaddingLeft: {
    paddingLeft: 0
  },

  overlay: {
    backgroundColor: colors.surface,
    borderRadius: normalize(8),
    padding: normalize(30),
    paddingBottom: normalize(9)
  },

  overlayWidth: {
    width: '80%'
  },

  paddingTop: {
    paddingTop: normalize(14)
  }
});

/* eslint-disable react-native/no-unused-styles */
/* this works properly, we do not want that warning */
export const getPositionStyleByNavigation = ({ navigationType }) => {
  return StyleSheet.create({
    position: {
      bottom: navigationType === 'drawer' ? '5%' : 0
    }
  });
};
/* eslint-enable react-native/no-unused-styles */

WasteCollectionScreen.propTypes = {
  navigation: PropTypes.object.isRequired,
  route: PropTypes.object.isRequired
};
