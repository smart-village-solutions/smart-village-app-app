import { useFocusEffect } from 'expo-router/react-navigation';
import { useCallback, useRef } from 'react';
import { useQuery } from 'react-apollo';

import { GET_EVENT_RECORDS_ADDRESSES } from '../queries/eventRecords';

const keepAvailableLocations = (variables, cities) => {
  if (!variables.location && !variables.locations?.length) return variables;

  const next = { ...variables };

  if (next.location && !cities.has(next.location)) delete next.location;

  if (Array.isArray(next.locations)) {
    const available = next.locations.filter((city) => cities.has(city));

    if (!available.length) delete next.locations;
    else if (available.length !== next.locations.length) next.locations = available;
  }

  return next.location === variables.location && next.locations === variables.locations
    ? variables
    : next;
};

export const useEventLocations = (enabled, online, setQueryVariables) => {
  const confirmedCities = useRef();

  // Keep watching the persisted list even if a network request fails.
  const { client, data } = useQuery(GET_EVENT_RECORDS_ADDRESSES, {
    fetchPolicy: 'cache-only',
    skip: !enabled
  });

  // The overlay can still hold a draft created before the last successful refresh.
  const applyFilters = useCallback(
    (update) => {
      const cities = confirmedCities.current;

      setQueryVariables((current) => {
        const next = typeof update === 'function' ? update(current) : update;

        return enabled && cities ? keepAvailableLocations(next, cities) : next;
      });
    },
    [enabled, setQueryVariables]
  );

  const refreshLocations = useCallback(async () => {
    if (!enabled || !online) return;

    // Apollo 2 cannot refetch a cache-only observable. This query updates its cache.
    const result = await client
      .query({ query: GET_EVENT_RECORDS_ADDRESSES, fetchPolicy: 'network-only' })
      .catch(() => null);
    const addresses = result?.data?.eventRecordsAddresses;

    // Only a successful list response (including an empty list) can invalidate a selection.
    if (!Array.isArray(addresses)) return;

    const cities = new Set(addresses.map(({ city }) => city).filter(Boolean));
    confirmedCities.current = cities;
    setQueryVariables((current) => keepAvailableLocations(current, cities));
  }, [client, enabled, online, setQueryVariables]);

  useFocusEffect(
    useCallback(() => {
      refreshLocations();
    }, [refreshLocations])
  );

  return { applyFilters, locations: data, refreshLocations };
};
