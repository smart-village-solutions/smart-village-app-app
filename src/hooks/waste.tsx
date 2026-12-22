import _isPlainObject from 'lodash/isPlainObject';
import _uniqBy from 'lodash/uniqBy';
import React, { useCallback, useContext, useMemo, useState } from 'react';
import { useApolloClient, useQuery } from 'react-apollo';
import { Alert, Keyboard, TouchableOpacity } from 'react-native';
import { Divider } from 'react-native-elements';

import appJson from '../../app.json';
import { RegularText, Wrapper } from '../components';
import { createWasteSuggestionStyles } from '../components/waste/wasteInputStyles';
import { device, namespace, secrets, staticRestSuffix } from '../config';
import { graphqlFetchPolicy, openLink } from '../helpers';
import { NetworkContext } from '../NetworkProvider';
import { getQuery, QUERY_TYPES } from '../queries';
import { GET_PUBLIC_JSON_FILE } from '../queries/publicJsonFiles';
import { WASTE_STREET } from '../queries/waste';
import { getLocationData } from '../screens';
import { SettingsContext } from '../SettingsProvider';

import { useStaticContent } from './staticContent';
import { useRefreshTime } from './TimeHooks';
import { useThemeStyles } from './useThemeStyles';

export const useWasteAddresses = ({
  minSearchLength = 0,
  search = ''
}: {
  minSearchLength?: number;
  search?: string;
}) => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const addressesRefreshTime = useRefreshTime('waste-addresses');
  const addressesFetchPolicy = graphqlFetchPolicy({
    isConnected,
    isMainserverUp,
    refreshTime: addressesRefreshTime
  });
  const { data, loading, error } = useQuery(getQuery(QUERY_TYPES.WASTE_ADDRESSES), {
    variables: { search },
    fetchPolicy: addressesFetchPolicy,
    skip: !addressesRefreshTime || search.length < minSearchLength
  });

  return {
    data,
    error,
    loading
  };
};

export const useWasteStreet = ({
  selectedStreetId,
  cacheOnly = false
}: {
  selectedStreetId?: number;
  cacheOnly?: boolean;
}) => {
  const { isConnected, isMainserverUp } = useContext(NetworkContext);
  const streetRefreshTime = useRefreshTime(
    selectedStreetId ? `waste-street-${selectedStreetId}` : 'waste-street'
  );
  const streetFetchPolicy = graphqlFetchPolicy({
    isConnected,
    isMainserverUp,
    refreshTime: streetRefreshTime
  });
  const { data, loading, error } = useQuery(getQuery(QUERY_TYPES.WASTE_STREET), {
    variables: { ids: selectedStreetId },
    fetchPolicy: cacheOnly ? 'cache-only' : streetFetchPolicy,
    skip: !streetRefreshTime || !selectedStreetId
  });

  return {
    data,
    error,
    loading
  };
};

const wasteTypesName = 'wasteTypes';

export const useWasteTypes = ({ cacheOnly = false } = {}) => {
  const { data, loading, error } = useStaticContent({
    fetchPolicy: cacheOnly ? 'cache-only' : undefined,
    refreshTimeKey: 'waste-types',
    name: wasteTypesName,
    type: 'json'
  });

  return {
    data,
    error,
    loading
  };
};

export const useWasteCollectionRefresh = () => {
  const client = useApolloClient();

  return useCallback(
    async (streetId: number, isCurrent: () => boolean) => {
      const street = {
        query: WASTE_STREET,
        variables: { ids: streetId }
      };
      const types = {
        query: GET_PUBLIC_JSON_FILE,
        variables: { name: wasteTypesName, version: appJson.expo.version }
      };

      // Dates and their type configuration are consumed together. Keep the cached pair
      // until both requests finish successfully and the address is still current.
      const [streetResult, typesResult] = await Promise.allSettled([
        client.query({ ...street, fetchPolicy: 'no-cache' }),
        client.query({ ...types, fetchPolicy: 'no-cache' })
      ]);

      if (streetResult.status === 'rejected') throw streetResult.reason;
      if (typesResult.status === 'rejected') throw typesResult.reason;

      const content = typesResult.value.data?.publicJsonFile?.content;
      if (
        !_isPlainObject(content) ||
        !Object.keys(content).length ||
        !Object.values(content).every(_isPlainObject)
      ) {
        throw new TypeError('Invalid waste type configuration');
      }
      if (!Array.isArray(streetResult.value.data?.wasteAddresses)) {
        throw new TypeError('Invalid waste address response');
      }

      if (!isCurrent()) return;

      client.cache.performTransaction((cache) => {
        cache.writeQuery({ ...street, data: streetResult.value.data });
        cache.writeQuery({ ...types, data: typesResult.value.data });
      });
    },
    [client]
  );
};

export const useWasteUsedTypes = ({ streetData, typesData }) =>
  useMemo(
    () =>
      streetData?.[QUERY_TYPES.WASTE_ADDRESSES]?.[0]?.wasteLocationTypes?.reduce(
        (acc, { wasteType }) => {
          const typeData = typesData?.[wasteType];
          if (typeData && typeData.notification_kind !== 'disruption') {
            acc[wasteType] = typeData;
          }
          return acc;
        },
        {}
      ),
    [streetData, typesData]
  );

export const useWasteMarkedDates = ({ streetData, selectedTypes }) =>
  useMemo(() => {
    const dates = {};
    const wasteLocationTypes = streetData?.[QUERY_TYPES.WASTE_ADDRESSES]?.[0]?.wasteLocationTypes;

    if (wasteLocationTypes && selectedTypes) {
      wasteLocationTypes.forEach((wasteLocationType) => {
        // only add marked dates for known types
        if (!selectedTypes[wasteLocationType.wasteType]) {
          return;
        }

        const { color, selected_color: selectedColor } = selectedTypes[wasteLocationType.wasteType];
        wasteLocationType?.pickUpTimes?.forEach((date) => {
          const pickupDate = date?.pickupDate;
          if (!pickupDate) {
            return;
          }

          const previousEntry = dates[pickupDate] ?? { marked: true, note: null, dots: [] };
          const colorExists = previousEntry.dots.some((dot) => dot.color === color);
          const nextDots = colorExists
            ? previousEntry.dots
            : [...previousEntry.dots, { color, selectedColor }];
          const nextNote = previousEntry.note ?? (typeof date.note === 'string' ? date.note : null);

          dates[pickupDate] = {
            marked: true,
            note: nextNote,
            dots: nextDots
          };
        });
      });
    }

    return dates;
  }, [streetData, selectedTypes]);

export const useStreetString = () => {
  const { globalSettings } = useContext(SettingsContext);
  const { settings = {} } = globalSettings;
  const { wasteAddresses = {} } = settings;
  const { twoStep: hasWasteAddressesTwoStep = false } = wasteAddresses;

  const getStreetString = useCallback(
    (address: { street?: string; zip?: string; city?: string }) => {
      if (!hasWasteAddressesTwoStep) {
        return address.street || '';
      }

      const zipAndCity = [address.zip, address.city].filter(Boolean).join(' ');

      return `${address.street} (${zipAndCity})`;
    },
    [hasWasteAddressesTwoStep]
  );

  return {
    getStreetString
  };
};

export const useFilterCities = (isCityInputFocused: boolean) => {
  const { globalSettings } = useContext(SettingsContext);
  const { settings = {} } = globalSettings;
  const { wasteAddresses = {} } = settings;
  const { isInputAutoFocus, cityCount: wasteAddressesCityCount = 5 } = wasteAddresses;

  // filter cities that contain the string in it
  const filterCities = useCallback(
    (currentInputValue, addressesData) => {
      if (isInputAutoFocus && currentInputValue === '' && !isCityInputFocused) return [];

      const cities = addressesData?.filter((address) =>
        address.city?.toLowerCase().includes(currentInputValue?.toLowerCase())
      );

      const sortedCities = _uniqBy(cities, 'city');

      if (isInputAutoFocus) {
        return sortedCities;
      }

      return sortedCities.slice(0, wasteAddressesCityCount);
    },
    [isCityInputFocused]
  );

  return {
    filterCities
  };
};

export const useFilterStreets = (inputValueCity: string, isStreetInputFocused: boolean) => {
  const { globalSettings } = useContext(SettingsContext);
  const { settings = {} } = globalSettings;
  const { wasteAddresses = {} } = settings;
  const {
    isInputAutoFocus,
    streetCount: wasteAddressesStreetCount = 5,
    twoStep: hasWasteAddressesTwoStep = false
  } = wasteAddresses;
  const { getStreetString } = useStreetString();

  // filter streets that contain the string in it
  // consider the city if it is set because of the two step process
  const filterStreets = useCallback(
    (currentInputValue, addressesData) => {
      if (hasWasteAddressesTwoStep && inputValueCity === '') return [];
      if (isInputAutoFocus && currentInputValue === '' && !isStreetInputFocused) return [];

      const streets = addressesData
        ?.filter((address) => {
          const street = getStreetString(address);

          return street?.toLowerCase().includes(currentInputValue.toLowerCase());
        })
        ?.filter((address) => (hasWasteAddressesTwoStep ? address.city === inputValueCity : true));

      if (isInputAutoFocus) {
        return streets || [];
      }

      return streets?.slice(0, wasteAddressesStreetCount) || [];
    },
    [getStreetString, inputValueCity, isStreetInputFocused]
  );

  return {
    filterStreets
  };
};

export const useRenderSuggestions = (selectionCallback?: (item: any) => void) => {
  const styles = useThemeStyles(createWasteSuggestionStyles);
  const [inputValueCity, setInputValueCity] = useState('');
  const [inputValueCitySelected, setInputValueCitySelected] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const { getStreetString } = useStreetString();

  const renderSuggestionCities = useCallback(
    ({ item }) => (
      <TouchableOpacity
        accessibilityLabel={item.city}
        onPress={() => {
          setInputValueCity(item.city);
          setInputValue('');
          setInputValueCitySelected(true);
          Keyboard.dismiss();
        }}
      >
        <Wrapper style={styles.row}>
          <RegularText small>{item.city}</RegularText>
        </Wrapper>
        <Divider style={styles.divider} />
      </TouchableOpacity>
    ),
    [setInputValue, setInputValueCity, setInputValueCitySelected, styles.divider, styles.row]
  );

  const renderSuggestion = useCallback(
    ({ item }) => {
      const streetString = getStreetString(item);

      return (
        <TouchableOpacity
          accessibilityLabel={streetString}
          onPress={() => {
            setInputValue(streetString);
            selectionCallback?.(item);
            Keyboard.dismiss();
          }}
        >
          <Wrapper style={styles.row}>
            <RegularText small>{streetString}</RegularText>
          </Wrapper>
          <Divider style={styles.divider} />
        </TouchableOpacity>
      );
    },
    [getStreetString, selectionCallback, setInputValue, styles.divider, styles.row]
  );

  return {
    inputValue,
    setInputValue,
    inputValueCity,
    setInputValueCity,
    inputValueCitySelected,
    setInputValueCitySelected,
    renderSuggestionCities,
    renderSuggestion
  };
};

export const useTriggerExport = ({ streetData, wasteTexts }) => {
  const triggerExport = useCallback(
    ({ selectedTypes }: { selectedTypes: string[] }) => {
      const { street, zip, city } = getLocationData(streetData);

      const baseUrl = secrets[namespace].serverUrl + staticRestSuffix.wasteCalendarExport;

      let params = `street=${encodeURIComponent(street)}`;

      if (zip) {
        params += `&zip=${encodeURIComponent(zip)}`;
      }

      if (city) {
        params += `&city=${encodeURIComponent(city)}`;
      }

      if (selectedTypes?.length) {
        params += `&waste_types=${selectedTypes.join(',')}`;
      }

      const combinedUrl = baseUrl + params;

      if (device.platform === 'android') {
        return Alert.alert(
          wasteTexts.exportAlertTitle,
          wasteTexts.exportAlertBody,
          [
            {
              onPress: () => {
                openLink(combinedUrl);
              }
            }
          ],
          {
            onDismiss: () => {
              openLink(combinedUrl);
            }
          }
        );
      } else {
        openLink(combinedUrl);
      }
    },
    [streetData]
  );

  return {
    triggerExport
  };
};
