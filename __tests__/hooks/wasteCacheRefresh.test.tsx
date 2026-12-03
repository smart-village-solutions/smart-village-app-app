/* eslint-disable @typescript-eslint/no-var-requires, react/prop-types */
import { InMemoryCache } from 'apollo-cache-inmemory';
import ApolloClient from 'apollo-client';
import { ApolloLink, Observable } from 'apollo-link';
import React from 'react';
import { ApolloProvider } from 'react-apollo';
import renderer, { act } from 'react-test-renderer';

import appJson from '../../app.json';
import {
  useWasteMarkedDates,
  useWasteStreet,
  useWasteTypes,
  useWasteUsedTypes
} from '../../src/hooks/waste';
import { WASTE_STREET } from '../../src/queries/waste';
import { GET_PUBLIC_JSON_FILE } from '../../src/queries/publicJsonFiles';

jest.mock('@apollo/react-hooks', () => jest.requireActual('@apollo/react-hooks'));
jest.mock('../../src/components', () => ({}));
jest.mock('../../src/config', () => ({ consts: { REFRESH_INTERVALS: {} } }));
jest.mock('../../src/hooks/TimeHooks', () => ({ useRefreshTime: () => Number.MAX_SAFE_INTEGER }));
jest.mock('../../src/helpers', () => ({
  graphqlFetchPolicy: ({ isConnected }) => (isConnected ? 'cache-first' : 'cache-only')
}));
jest.mock('../../src/screens', () => ({}));
jest.mock('../../src/NetworkProvider', () => ({
  NetworkContext: require('react').createContext({ isConnected: true, isMainserverUp: true })
}));
jest.mock('../../src/SettingsProvider', () => ({
  SettingsContext: require('react').createContext({})
}));
jest.mock('../../src/queries', () => ({
  QUERY_TYPES: {
    WASTE_STREET: 'wasteStreet',
    WASTE_ADDRESSES: 'wasteAddresses',
    PUBLIC_JSON_FILE: 'publicJsonFile'
  },
  getQuery: (key) =>
    key === 'wasteStreet'
      ? require('../../src/queries/waste').WASTE_STREET
      : require('../../src/queries/publicJsonFiles').GET_PUBLIC_JSON_FILE
}));

const types = {
  paper: { color: 'blue' },
  'BIO A': { color: 'green' },
  'BIO B': { color: 'brown' }
};
const address = (id, date, wasteType = 'paper') => ({
  wasteAddresses: [
    {
      __typename: 'WasteAddress',
      id,
      street: id,
      city: 'Test',
      zip: '12345',
      wasteLocationTypes: [
        {
          __typename: 'WasteLocationType',
          id: id + wasteType,
          wasteType,
          pickUpTimes: [{ __typename: 'WastePickUpTime', pickupDate: date, note: null }]
        }
      ]
    }
  ]
});
const config = (content) => ({ publicJsonFile: { __typename: 'PublicJsonFile', content } });
const typeVariables = { name: 'wasteTypes', version: appJson.expo.version };
const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

it('replaces removed dates and refreshes missing Bio mapping inside the cache interval without clearing other streets', async () => {
  const updatedStreet = address('A', '2028-02-01', 'BIO A');
  updatedStreet.wasteAddresses[0].wasteLocationTypes.unshift({
    ...address('A', '2027-01-01').wasteAddresses[0].wasteLocationTypes[0],
    pickUpTimes: []
  });
  const requests = [];
  let fail = false;
  const cache = new InMemoryCache();
  cache.writeQuery({
    query: WASTE_STREET,
    variables: { ids: 'A' },
    data: address('A', '2027-01-01')
  });
  cache.writeQuery({
    query: WASTE_STREET,
    variables: { ids: 'B' },
    data: address('B', '2028-03-01', 'BIO B')
  });
  cache.writeQuery({
    query: GET_PUBLIC_JSON_FILE,
    variables: typeVariables,
    data: config({ paper: types.paper })
  });
  const client = new ApolloClient({
    cache,
    link: new ApolloLink(
      (operation) =>
        new Observable((observer) => {
          requests.push(operation.variables);
          if (fail) observer.error(new Error('offline'));
          else {
            observer.next({
              data: operation.variables.name ? config(types) : updatedStreet
            });
            observer.complete();
          }
        })
    )
  });
  let current;
  const Probe = ({ id }) => {
    const street = useWasteStreet({ selectedStreetId: id });
    const configuration = useWasteTypes();
    const usedTypes = useWasteUsedTypes({ streetData: street.data, typesData: configuration.data });
    const markedDates = useWasteMarkedDates({ streetData: street.data, selectedTypes: usedTypes });
    React.useEffect(() => {
      current = { street, configuration, usedTypes, markedDates };
    });
    return null;
  };
  let tree;
  await act(async () => {
    tree = renderer.create(
      <ApolloProvider client={client}>
        <Probe id="A" />
      </ApolloProvider>
    );
    await flush();
  });
  expect(requests).toEqual([]);
  expect(Object.keys(current.markedDates)).toEqual(['2027-01-01']);
  await act(async () => {
    await Promise.all([current.street.refetch(), current.configuration.refetch()]);
    await flush();
  });
  expect(requests).toHaveLength(2);
  expect(Object.keys(current.usedTypes)).toEqual(['paper', 'BIO A']);
  expect(Object.keys(current.markedDates)).toEqual(['2028-02-01']);
  expect(cache.readQuery({ query: WASTE_STREET, variables: { ids: 'A' } })).toEqual(updatedStreet);
  fail = true;
  await act(async () => {
    await Promise.allSettled([current.street.refetch(), current.configuration.refetch()]);
    await flush();
  });
  expect(Object.keys(current.markedDates)).toEqual(['2028-02-01']);
  await act(async () => {
    tree.update(
      <ApolloProvider client={client}>
        <Probe id="B" />
      </ApolloProvider>
    );
    await flush();
  });
  expect(Object.keys(current.usedTypes)).toEqual(['BIO B']);
  expect(Object.keys(current.markedDates)).toEqual(['2028-03-01']);
  act(() => tree.unmount());
  client.stop();
});
