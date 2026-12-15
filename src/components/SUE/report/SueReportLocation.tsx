import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import * as Location from 'expo-location';
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { UseFormGetValues, UseFormSetValue } from 'react-hook-form';
import { Alert, Linking, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getStatusBarHeight } from 'react-native-status-bar-height';
import { useQuery } from 'react-query';

import { ConfigurationsContext } from '../../../ConfigurationsProvider';
import { SettingsContext } from '../../../SettingsProvider';
import { SUE_STATUS, consts, device, normalize, texts } from '../../../config';
import { parseListItemsFromQuery } from '../../../helpers';
import {
  useLastKnownPosition,
  useLocationSettings,
  usePosition,
  useReverseGeocode,
  useSystemPermission
} from '../../../hooks';
import { QUERY_TYPES, getQuery } from '../../../queries';
import { SETTINGS_SCREENS } from '../../../screens/SettingsScreen';
import { mapToMapMarkers } from '../../../screens/SUE/SueMapScreen';
import { TValues } from '../../../screens/SUE/SueReportScreen';
import { MapMarker, ScreenName } from '../../../types';
import { LoadingSpinner } from '../../LoadingSpinner';
import { RegularText } from '../../Text';
import { Wrapper } from '../../Wrapper';
import { Input } from '../../form';
import { MapLibre } from '../../map';

const { a11yLabel, INPUT_KEYS } = consts;

export const locationServiceEnabledAlert = ({
  currentPosition,
  locationServiceEnabled,
  navigation
}: {
  currentPosition?: Location.LocationObject;
  locationServiceEnabled?: boolean;
  navigation: StackNavigationProp<any>;
}) => {
  if (!locationServiceEnabled || !currentPosition) {
    Alert.alert(
      texts.settingsTitles.locationService,
      !locationServiceEnabled
        ? texts.settingsContents.locationService.onLocationServiceMissing
        : texts.settingsContents.locationService.onSystemPermissionMissing,
      [
        {
          text: texts.sue.report.alerts.imageSelectAlert.cancel
        },
        {
          text: texts.sue.report.alerts.settings,
          onPress: () => {
            if (!locationServiceEnabled) {
              navigation.navigate(ScreenName.Settings, {
                setting: SETTINGS_SCREENS.LOCATION,
                title: texts.settingsContents.locationService.setting
              });
            } else if (!currentPosition) {
              Linking.openSettings();
            }
          }
        }
      ]
    );
  }
};

export { SUE_STATUS } from '../../../config';

const SUE_MAP_STATUSES = [
  SUE_STATUS.IN_PROCESS,
  SUE_STATUS.INVALID,
  SUE_STATUS.OPEN,
  SUE_STATUS.WAIT_REQUESTOR,
  SUE_STATUS.WAIT_THIRDPARTY
];

/* eslint-disable complexity */
export const SueReportLocation = ({
  areaServiceData,
  configuration,
  control,
  errorMessage,
  isFullscreenMap,
  requiredInputs,
  selectedPosition,
  setIsFullscreenMap,
  setSelectedPosition,
  setShowCoordinatesFromImageAlert,
  setUpdateRegionFromImage,
  setValue
}: {
  areaServiceData?: { postalCodes?: string[] };
  configuration: {
    geoMap: {
      clusterDistance: number;
      clusterThreshold: number;
    };
  };
  control: any;
  errorMessage: string;
  getValues: UseFormGetValues<TValues>;
  isFullscreenMap: boolean;
  requiredInputs: keyof TValues[];
  selectedPosition?: Location.LocationObjectCoords;
  setIsFullscreenMap: (value: boolean) => void;
  setSelectedPosition: (position?: Location.LocationObjectCoords) => void;
  setShowCoordinatesFromImageAlert: (value: boolean) => void;
  setUpdateRegionFromImage: (value: boolean) => void;
  setValue: UseFormSetValue<TValues>;
  updateRegionFromImage: boolean;
}) => {
  const reverseGeocode = useReverseGeocode();
  const navigation = useNavigation();
  const { locationSettings = {} } = useLocationSettings();
  const { locationService: locationServiceEnabled } = locationSettings;
  const { globalSettings } = useContext(SettingsContext);
  const { settings = {} } = globalSettings;
  const { locationService } = settings;
  const isMyLocationButtonVisible = locationService !== false;
  const systemPermission = useSystemPermission();
  const { appDesignSystem = {} } = useContext(ConfigurationsContext);
  const { sueStatus = {} } = appDesignSystem;
  const { mapPinColors = {} } = sueStatus;
  const {
    activeBackgroundColors = {},
    activeIconColors = {},
    backgroundColors = {},
    iconColors = {}
  } = mapPinColors;
  const [address, setAddress] = useState(
    {} as { street: string; houseNumber: string; postalCode: string; city: string }
  );
  const [selectedPointOfInterest, setSelectedPointOfInterest] = useState<string>();

  const { position } = usePosition(
    systemPermission?.status !== Location.PermissionStatus.GRANTED || !locationServiceEnabled
  );
  const { position: lastKnownPosition } = useLastKnownPosition(
    systemPermission?.status !== Location.PermissionStatus.GRANTED || !locationServiceEnabled
  );
  const currentPosition = position || lastKnownPosition;

  const streetInputRef = useRef();
  const houseNumberInputRef = useRef();
  const postalCodeInputRef = useRef();
  const cityInputRef = useRef();
  const latestReverseGeocodeRequestRef = useRef(0);

  const { bottom: safeAreaBottom, top: safeAreaTop } = useSafeAreaInsets();
  const bottomTabBarHeight = useBottomTabBarHeight();

  const queryVariables = {
    start_date: '1900-01-01T00:00:00+01:00',
    status: SUE_MAP_STATUSES
  };

  const { data, isLoading } = useQuery([QUERY_TYPES.SUE.REQUESTS, queryVariables], () =>
    getQuery(QUERY_TYPES.SUE.REQUESTS)(queryVariables)
  );

  const mapMarkers = useMemo(
    () =>
      mapToMapMarkers(
        parseListItemsFromQuery(QUERY_TYPES.SUE.REQUESTS_WITH_SERVICE_REQUEST_ID, data, undefined, {
          appDesignSystem
        }),
        activeBackgroundColors,
        activeIconColors,
        backgroundColors,
        iconColors
      ) || [],
    [data]
  );

  const geocode = useCallback(async () => {
    const { street, houseNumber, postalCode, city } = address;

    if (!street || !postalCode || !city) {
      return;
    }

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&street=${street}+${houseNumber}&city=${city}&postalcode=${postalCode}&country=germany&countrycodes=de`
      );

      const data = await response.json();
      const latitude = data?.[0]?.lat;
      const longitude = data?.[0]?.lon;

      if (latitude && longitude) {
        setSelectedPosition({ latitude: Number(latitude), longitude: Number(longitude) });
      }
    } catch (error) {
      console.error('Geocoding Error:', error);
    }
  }, [address, setSelectedPosition]);

  useEffect(() => {
    geocode();
  }, [address]);

  if (!systemPermission) {
    return <LoadingSpinner loading />;
  }

  const locations = mapMarkers as MapMarker[];

  if (isLoading) {
    return <LoadingSpinner loading />;
  }

  const clearAddressFields = () => {
    setValue('city', '');
    setValue('houseNumber', '');
    setValue('street', '');
    setValue('postalCode', '');
  };

  const onMapPress = async ({ geometry }: { geometry: { coordinates: number[] } }) => {
    const position = { latitude: geometry?.coordinates[1], longitude: geometry?.coordinates[0] };
    const requestId = latestReverseGeocodeRequestRef.current + 1;

    latestReverseGeocodeRequestRef.current = requestId;
    setShowCoordinatesFromImageAlert(true);
    setUpdateRegionFromImage(false);
    clearAddressFields();

    try {
      const reverseGeocodeResult = await reverseGeocode({
        areaServiceData,
        errorMessage,
        isLatestRequest: () => latestReverseGeocodeRequestRef.current === requestId,
        position,
        setValue
      });

      if (reverseGeocodeResult?.isStale) {
        return;
      }

      if (reverseGeocodeResult?.isWithinArea) {
        setSelectedPosition(position);
        return;
      }

      setSelectedPosition(undefined);
    } catch (error) {
      if (latestReverseGeocodeRequestRef.current !== requestId) {
        return;
      }

      setSelectedPosition(undefined);
      clearAddressFields();
      Alert.alert(texts.sue.report.alerts.hint, error?.message);
    }
  };

  const onMyLocationButtonPress = async ({
    isFullScreenMap = false
  }: {
    isFullScreenMap?: boolean;
  }) => {
    const resolvePosition = async () => {
      const fallbackPosition = position || lastKnownPosition;

      if (fallbackPosition?.coords) {
        return fallbackPosition;
      }

      try {
        const current = await Location.getCurrentPositionAsync({
          accuracy: Platform.select({
            ios: Location.Accuracy.Balanced,
            default: undefined
          })
        });

        return current || (await Location.getLastKnownPositionAsync({}));
      } catch (error) {
        return await Location.getLastKnownPositionAsync({});
      }
    };

    const applyCurrentPosition = async () => {
      if (!locationServiceEnabled) {
        locationServiceEnabledAlert({
          currentPosition: undefined,
          locationServiceEnabled: false,
          navigation
        });
        return;
      }

      const permissionResponse = await Location.getForegroundPermissionsAsync();
      const hasPermission = permissionResponse.status === Location.PermissionStatus.GRANTED;

      if (!hasPermission) {
        locationServiceEnabledAlert({
          currentPosition: undefined,
          locationServiceEnabled: true,
          navigation
        });
        return;
      }

      const resolvedPosition = await resolvePosition();

      if (!resolvedPosition?.coords) {
        locationServiceEnabledAlert({
          currentPosition: undefined,
          locationServiceEnabled: true,
          navigation
        });
        return;
      }

      onMapPress({
        geometry: {
          coordinates: [resolvedPosition.coords.longitude, resolvedPosition.coords.latitude]
        }
      });
    };

    if (!isFullScreenMap) {
      Alert.alert(texts.sue.report.alerts.hint, texts.sue.report.alerts.myLocation, [
        {
          text: texts.sue.report.alerts.no
        },
        {
          text: texts.sue.report.alerts.yes,
          onPress: applyCurrentPosition
        }
      ]);
    } else {
      await applyCurrentPosition();
    }
  };

  return (
    <>
      <Wrapper noPaddingBottom noPaddingTop={isFullscreenMap}>
        <MapLibre
          calloutTextEnabled
          clusterDistance={configuration.geoMap?.clusterDistance}
          clusterThreshold={configuration.geoMap?.clusterThreshold}
          currentPosition={currentPosition}
          isMultipleMarkersMap
          isMyLocationButtonVisible={isMyLocationButtonVisible}
          locations={locations}
          mapStyle={[
            styles.map,
            isFullscreenMap && styles.fullscreenMap,
            isFullscreenMap && {
              height:
                device.height -
                safeAreaBottom -
                safeAreaTop -
                bottomTabBarHeight -
                (device.platform === 'android' ? getStatusBarHeight() : 0)
            }
          ]}
          onMapPress={onMapPress}
          onMarkerPress={setSelectedPointOfInterest}
          onMyLocationButtonPress={onMyLocationButtonPress}
          onMaximizeButtonPress={() => setIsFullscreenMap((prev: boolean) => !prev)}
          selectedMarker={selectedPointOfInterest}
          selectedPosition={selectedPosition}
          setPinEnabled
          preserveZoomOnSelectedPosition
        />
      </Wrapper>

      <Wrapper style={[isFullscreenMap && styles.wrapperHidden]}>
        <RegularText small>{texts.sue.report.mapHint}</RegularText>
      </Wrapper>

      <Wrapper noPaddingTop style={[isFullscreenMap && styles.wrapperHidden]}>
        <Input
          accessibilityLabel={`${texts.sue.report.STREET} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.STREET) ? a11yLabel.required : ''
          }`}
          name={INPUT_KEYS.SUE.STREET}
          label={`${texts.sue.report.street} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.STREET) ? ' *' : ''
          }`}
          placeholder={texts.sue.report.street}
          textContentType="streetAddressLine1"
          control={control}
          onChange={({ nativeEvent }: { nativeEvent: { text: string } }) =>
            setAddress((prev) => ({ ...prev, [INPUT_KEYS.SUE.STREET]: nativeEvent.text }))
          }
          ref={streetInputRef}
          onSubmitEditing={() => houseNumberInputRef.current?.focus()}
        />
      </Wrapper>

      <Wrapper noPaddingTop style={[isFullscreenMap && styles.wrapperHidden]}>
        <Input
          accessibilityLabel={`${texts.sue.report.houseNumber} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.HOUSE_NUMBER) ? a11yLabel.required : ''
          }`}
          name={INPUT_KEYS.SUE.HOUSE_NUMBER}
          label={`${texts.sue.report.houseNumber} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.HOUSE_NUMBER) ? ' *' : ''
          }`}
          placeholder={texts.sue.report.houseNumber}
          textContentType="off"
          control={control}
          onChange={({ nativeEvent }: { nativeEvent: { text: string } }) =>
            setAddress((prev) => ({ ...prev, [INPUT_KEYS.SUE.HOUSE_NUMBER]: nativeEvent.text }))
          }
          ref={houseNumberInputRef}
          onSubmitEditing={() => postalCodeInputRef.current?.focus()}
        />
      </Wrapper>

      <Wrapper noPaddingTop style={[isFullscreenMap && styles.wrapperHidden]}>
        <Input
          accessibilityLabel={`${texts.sue.report.postalCode} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.POSTAL_CODE) ? a11yLabel.required : ''
          }`}
          name={INPUT_KEYS.SUE.POSTAL_CODE}
          label={`${texts.sue.report.postalCode} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.POSTAL_CODE) ? ' *' : ''
          }`}
          placeholder={texts.sue.report.postalCode}
          maxLength={5}
          keyboardType="numeric"
          textContentType="postalCode"
          control={control}
          onChange={({ nativeEvent }: { nativeEvent: { text: string } }) =>
            setAddress((prev) => ({ ...prev, [INPUT_KEYS.SUE.POSTAL_CODE]: nativeEvent.text }))
          }
          ref={postalCodeInputRef}
          onSubmitEditing={() => cityInputRef.current?.focus()}
        />
      </Wrapper>

      <Wrapper noPaddingTop style={[isFullscreenMap && styles.wrapperHidden]}>
        <Input
          accessibilityLabel={`${texts.sue.report.city} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.CITY) ? a11yLabel.required : ''
          }`}
          name={INPUT_KEYS.SUE.CITY}
          label={`${texts.sue.report.city} ${
            requiredInputs?.includes(INPUT_KEYS.SUE.CITY) ? ' *' : ''
          }`}
          placeholder={texts.sue.report.city}
          control={control}
          textContentType="addressCity"
          onChange={({ nativeEvent }: { nativeEvent: { text: string } }) =>
            setAddress((prev) => ({ ...prev, [INPUT_KEYS.SUE.CITY]: nativeEvent.text }))
          }
          ref={cityInputRef}
        />
      </Wrapper>
    </>
  );
};
/* eslint-enable complexity */

const styles = StyleSheet.create({
  fullscreenMap: {
    marginLeft: 0,
    marginRight: 0,
    width: device.width
  },
  map: {
    height: normalize(300),
    width: device.width - 2 * normalize(16)
  },
  wrapperHidden: {
    display: 'none'
  }
});
