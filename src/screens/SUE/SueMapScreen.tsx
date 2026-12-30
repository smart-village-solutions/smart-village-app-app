import { RouteProp } from 'expo-router/react-navigation';
import { StackNavigationProp } from 'expo-router/js-stack';
import * as Location from 'expo-location';
import _upperFirst from 'lodash/upperFirst';
import React, { useContext, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { ListItem } from 'react-native-elements';
import { useQuery } from 'react-query';

import { ConfigurationsContext } from '../../ConfigurationsProvider';
import { useSueScreenDiagnostics } from '../../hooks/useModuleDiagnostics';
import { SettingsContext } from '../../SettingsProvider';
import {
  BoldText,
  Image,
  LoadingContainer,
  MapAndListSwitcher,
  MapLibre,
  RegularText,
  SafeAreaViewFlex,
  SueImageFallback,
  SueStatus,
  Touchable,
  Wrapper,
  locationServiceEnabledAlert
} from '../../components';
import { Icon, consts, normalize, texts } from '../../config';
import { parseListItemsFromQuery } from '../../helpers';
import {
  useLastKnownPosition,
  useLocationSettings,
  usePosition,
  useSystemPermission
} from '../../hooks';
import { useTheme } from '../../hooks/useTheme';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { QUERY_TYPES, getQuery } from '../../queries';
import { MapMarker, SueViewType } from '../../types';

const CloseButton = ({ onPress }: { onPress: () => void }) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);

  return (
    <TouchableOpacity
      accessibilityLabel={consts.a11yLabel.closeIcon}
      onPress={onPress}
      style={styles.closeButton}
    >
      <Icon.Close size={normalize(16)} color={colors.onPrimary} />
    </TouchableOpacity>
  );
};

type ItemProps = {
  iconName: string;
  lat: number;
  long: number;
  serviceRequestId: string;
  status: string;
  title: string;
};

export const mapToMapMarkers = (items: ItemProps[]): MapMarker[] | undefined =>
  items
    ?.filter((item) => item.lat != null && item.long != null)
    ?.map((item: ItemProps) => ({
      ...item,
      iconName: `Sue${_upperFirst(item.iconName)}`,
      activeIconName: `Sue${_upperFirst(item.iconName)}Active`,
      id: item.serviceRequestId,
      position: {
        latitude: item.lat,
        longitude: item.long
      }
    }));

type Props = {
  navigation: StackNavigationProp<Record<string, any>>;
  route: RouteProp<any, never>;
  viewType: SueViewType;
  setViewType: (viewType: SueViewType) => void;
};

/* eslint-disable complexity */
export const SueMapScreen = ({ navigation, route, viewType, setViewType }: Props) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const { locationSettings = {} } = useLocationSettings();
  const { locationService: locationServiceEnabled } = locationSettings;
  const { appDesignSystem = {}, sueConfig = {} } = useContext(ConfigurationsContext);
  useSueScreenDiagnostics();
  const { globalSettings } = useContext(SettingsContext);
  const { navigation: navigationType, settings = {} } = globalSettings;
  const { locationService } = settings;
  const isMyLocationButtonVisible = locationService !== false;
  const { sueListItem = {} } = appDesignSystem;
  const { showViewSwitcherButton = false } = sueListItem;
  const { geoMap = {} } = sueConfig;
  const systemPermission = useSystemPermission();
  const { position } = usePosition(systemPermission?.status !== Location.PermissionStatus.GRANTED);
  const { position: lastKnownPosition } = useLastKnownPosition(
    systemPermission?.status !== Location.PermissionStatus.GRANTED
  );
  const currentPosition = position || lastKnownPosition;

  const queryVariables = route.params?.queryVariables ?? {
    start_date: '1900-01-01T00:00:00+01:00'
  };
  const [selectedRequestId, setSelectedRequestId] = useState<string>();

  const { data, isLoading } = useQuery([QUERY_TYPES.SUE.LOCATION, queryVariables], () =>
    getQuery(QUERY_TYPES.SUE.LOCATION)(queryVariables)
  );

  const mapMarkers = useMemo(
    () =>
      mapToMapMarkers(
        parseListItemsFromQuery(QUERY_TYPES.SUE.REQUESTS_WITH_SERVICE_REQUEST_ID, data, undefined, {
          appDesignSystem
        })
      ),
    [data]
  );

  const { data: detailsData, isLoading: detailsLoading } = useQuery(
    [QUERY_TYPES.SUE.REQUESTS_WITH_SERVICE_REQUEST_ID, selectedRequestId],
    () => getQuery(QUERY_TYPES.SUE.REQUESTS_WITH_SERVICE_REQUEST_ID)(selectedRequestId),
    { enabled: !!selectedRequestId }
  );

  if (isLoading) {
    return (
      <LoadingContainer>
        <ActivityIndicator color={colors.refreshControl} />
      </LoadingContainer>
    );
  }

  if (!mapMarkers?.length) {
    return (
      <Wrapper>
        <RegularText placeholder small center>
          {texts.map.noGeoLocations}
        </RegularText>
      </Wrapper>
    );
  }

  const item = detailsData
    ? parseListItemsFromQuery(
        QUERY_TYPES.SUE.REQUESTS_WITH_SERVICE_REQUEST_ID,
        [detailsData],
        undefined,
        { appDesignSystem }
      )?.[0]
    : undefined;

  return (
    <SafeAreaViewFlex>
      <MapLibre
        clusterDistance={geoMap?.clusterDistance}
        clusterThreshold={geoMap?.clusterThreshold}
        currentPosition={currentPosition}
        isMultipleMarkersMap
        isMyLocationButtonVisible={isMyLocationButtonVisible}
        locations={mapMarkers}
        mapStyle={styles.map}
        onMarkerPress={setSelectedRequestId}
        onMyLocationButtonPress={() => {
          locationServiceEnabledAlert({
            currentPosition: currentPosition,
            locationServiceEnabled,
            navigation
          });
        }}
        selectedMarker={selectedRequestId}
      />
      {!detailsLoading && !!selectedRequestId && !!item && (
        <View style={[styles.listItemContainer, stylesWithProps({ navigationType }).position]}>
          <ListItem
            accessibilityLabel={`${item.title} ${consts.a11yLabel.button}`}
            containerStyle={styles.listItem}
            Component={Touchable}
            delayPressIn={0}
            onPress={() => navigation.push(item.routeName, item.params)}
          >
            {item.picture?.url ? (
              <>
                <Image
                  source={{ uri: item.picture.url }}
                  style={styles.image}
                  containerStyle={styles.imageContainer}
                />
                <CloseButton onPress={() => setSelectedRequestId(undefined)} />
              </>
            ) : (
              <>
                <SueImageFallback style={styles.mapPreviewFallback} />
                <CloseButton onPress={() => setSelectedRequestId(undefined)} />
              </>
            )}

            <ListItem.Content>
              <BoldText small>{item.title}</BoldText>
              <View style={styles.padding}>
                <RegularText smallest>{item.address}</RegularText>
              </View>
              <SueStatus iconName={item.iconName} status={item.status} small />
            </ListItem.Content>
          </ListItem>
        </View>
      )}
      {!!showViewSwitcherButton && (
        <MapAndListSwitcher viewType={viewType} setViewType={setViewType} />
      )}
    </SafeAreaViewFlex>
  );
};
/* eslint-enable complexity */

const createStyles = (colors) => ({
  closeButton: {
    alignItems: 'center',
    backgroundColor: colors.placeholder,
    borderRadius: normalize(12),
    height: normalize(22),
    justifyContent: 'center',
    left: normalize(12),
    position: 'absolute',
    top: normalize(12),
    width: normalize(22)
  },
  listItemContainer: {
    backgroundColor: colors.surface,
    borderRadius: normalize(8),
    left: '4%',
    position: 'absolute',
    right: '4%',
    width: '92%',
    // shadow:
    elevation: 2,
    shadowColor: colors.shadowRgba,
    shadowOffset: {
      height: 5,
      width: 0
    },
    shadowOpacity: 0.5,
    shadowRadius: 3
  },
  listItem: {
    backgroundColor: colors.surface,
    borderRadius: normalize(8),
    padding: 0,
    paddingRight: 14
  },
  map: {
    height: '100%',
    width: '100%'
  },
  image: {
    height: normalize(120),
    width: normalize(120)
  },
  mapPreviewFallback: {
    borderBottomLeftRadius: normalize(8),
    borderTopLeftRadius: normalize(8),
    height: normalize(120),
    width: normalize(120)
  },
  imageContainer: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: normalize(8),
    borderTopLeftRadius: normalize(8)
  },
  padding: {
    paddingVertical: normalize(4)
  }
});

/* eslint-disable react-native/no-unused-styles */
/* this works properly, we do not want that warning */
const stylesWithProps = ({ navigationType }: { navigationType: string }) => {
  return StyleSheet.create({
    position: {
      bottom: navigationType === 'drawer' ? '8%' : '4%'
    }
  });
};
/* eslint-enable react-native/no-unused-styles */
