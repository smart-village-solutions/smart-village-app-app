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
import type { WasteAddress } from '../helpers/wasteAddressHelper';
import { refreshPolicy } from '../jsonValidation/globalSettings';
import { resolveFileData } from '../jsonValidation/remote/contentLink';
import { wasteTypes } from '../jsonValidation/remote/waste';
import { NetworkContext } from '../NetworkProvider';
import { getQuery, QUERY_TYPES } from '../queries';
import { GET_PUBLIC_JSON_FILE } from '../queries/publicJsonFiles';
import { getLocationData } from '../screens';
import { SettingsContext } from '../SettingsProvider';
import { WasteMarkedDate } from '../types';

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

export const useWasteStreet = ({ selectedStreetId }: { selectedStreetId?: number }) => {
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
    fetchPolicy: streetFetchPolicy,
    skip: !streetRefreshTime || !selectedStreetId
  });

  return {
    data,
    error,
    loading
  };
};

const wasteTypesName = 'wasteTypes';

export const useWasteTypes = () => {
  const { data, loading, error } = useStaticContent({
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
  const { globalSettings } = useContext(SettingsContext);
  const validate = !!refreshPolicy(globalSettings);
  const client = useApolloClient();

  return useCallback(
    async (streetId: number, isCurrent: () => boolean) => {
      const street = {
        query: getQuery(QUERY_TYPES.WASTE_STREET),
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

      const data = validate
        ? resolveFileData(client.cache, types, typesResult.value.data, wasteTypes, false)
        : typesResult.value.data;
      const content = data?.publicJsonFile?.content;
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
        cache.writeQuery({ ...types, data });
      });
    },
    [client, validate]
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
    const dates: Record<string, WasteMarkedDate> = {};
    const wasteLocationTypes = streetData?.[QUERY_TYPES.WASTE_ADDRESSES]?.[0]?.wasteLocationTypes;

    if (wasteLocationTypes && selectedTypes) {
      wasteLocationTypes.forEach(({ wasteType, pickUpTimes }) => {
        // only add marked dates for known types
        if (!selectedTypes[wasteType]) {
          return;
        }

        const { color, selected_color: selectedColor } = selectedTypes[wasteType];
        pickUpTimes?.forEach((date) => {
          const pickupDate = date?.pickupDate;
          if (!pickupDate) {
            return;
          }

          const day = (dates[pickupDate] ??= {
            marked: true,
            dots: [],
            notesByType: Object.create(null)
          });
          if (!day.dots.some((dot) => dot.color === color)) {
            day.dots.push({ color, selectedColor });
          }

          const notes = (day.notesByType[wasteType] ??= []);
          if (typeof date.note === 'string' && date.note && !notes.includes(date.note)) {
            notes.push(date.note);
          }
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

const normalizeWasteStreetSearch = (value: string) =>
  value
    .normalize('NFC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/ß/g, 'ss')
    .replace(/str\.(?=$|[\s(),-])/g, 'strasse');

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

      const normalizeSearch = hasWasteAddressesTwoStep
        ? normalizeWasteStreetSearch
        : (value: string) => value.toLowerCase();
      const search = normalizeSearch(currentInputValue);
      const streets = addressesData?.filter((address) => {
        if (hasWasteAddressesTwoStep && address.city !== inputValueCity) return false;

        return normalizeSearch(getStreetString(address)).includes(search);
      });

      if (isInputAutoFocus) {
        return streets || [];
      }

      return streets?.slice(0, wasteAddressesStreetCount) || [];
    },
    [
      getStreetString,
      hasWasteAddressesTwoStep,
      inputValueCity,
      isInputAutoFocus,
      isStreetInputFocused,
      wasteAddressesStreetCount
    ]
  );

  return {
    filterStreets
  };
};

type WasteAddressSelectionOptions = {
  isAutoSelectedSingleOption?: boolean;
};

export const useRenderSuggestions = (
  selectionCallback?: (item: WasteAddress, options?: WasteAddressSelectionOptions) => void
) => {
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

  const onSelectItem = useCallback(
    (item: WasteAddress, options?: WasteAddressSelectionOptions) => {
      setInputValue(getStreetString(item));
      selectionCallback?.(item, options);
    },
    [getStreetString, selectionCallback]
  );

  const renderSuggestion = useCallback(
    ({ item }) => {
      const streetString = getStreetString(item);

      return (
        <TouchableOpacity
          accessibilityLabel={streetString}
          onPress={() => {
            onSelectItem(item);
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
    [getStreetString, onSelectItem, styles.divider, styles.row]
  );

  return {
    inputValue,
    setInputValue,
    inputValueCity,
    setInputValueCity,
    inputValueCitySelected,
    setInputValueCitySelected,
    onSelectItem,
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
