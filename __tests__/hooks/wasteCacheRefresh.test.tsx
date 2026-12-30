/* eslint-disable @typescript-eslint/no-var-requires, react/prop-types */
import { InMemoryCache } from 'apollo-cache-inmemory';
import ApolloClient from 'apollo-client';
import { ApolloLink, Observable } from 'apollo-link';
import React from 'react';
import { ApolloProvider } from 'react-apollo';
import renderer, { act } from 'react-test-renderer';

import { SettingsContext, initialContext } from '../../src/SettingsProvider';
import appJson from '../../app.json';
import {
  useWasteCollectionRefresh,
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
  SettingsContext: require('react').createContext({}),
  initialContext: { globalSettings: {} }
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
  let nextStreet = updatedStreet;
  let nextTypes: Record<string, { color: string }> = types;
  let failedQuery: 'street' | 'types' | undefined;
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
          const isTypesQuery = !!operation.variables.name;
          if (failedQuery === (isTypesQuery ? 'types' : 'street')) {
            observer.error(new Error('offline'));
          } else {
            observer.next({
              data: isTypesQuery ? config(nextTypes) : nextStreet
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
    const refresh = useWasteCollectionRefresh();
    const usedTypes = useWasteUsedTypes({ streetData: street.data, typesData: configuration.data });
    const markedDates = useWasteMarkedDates({ streetData: street.data, selectedTypes: usedTypes });
    React.useEffect(() => {
      current = { refresh, usedTypes, markedDates };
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
    await current.refresh('A', () => true);
    await flush();
  });
  expect(requests).toHaveLength(2);
  expect(Object.keys(current.usedTypes)).toEqual(['paper', 'BIO A']);
  expect(Object.keys(current.markedDates)).toEqual(['2028-02-01']);
  expect(cache.readQuery({ query: WASTE_STREET, variables: { ids: 'A' } })).toEqual(updatedStreet);
  nextStreet = address('A', '2029-01-01');
  nextTypes = {};
  await act(async () => {
    await expect(current.refresh('A', () => true)).rejects.toThrow('Invalid waste type');
    await flush();
  });
  expect(Object.keys(current.markedDates)).toEqual(['2028-02-01']);
  expect(cache.readQuery({ query: WASTE_STREET, variables: { ids: 'A' } })).toEqual(updatedStreet);
  expect(cache.readQuery({ query: GET_PUBLIC_JSON_FILE, variables: typeVariables })).toEqual(
    config(types)
  );

  nextTypes = { paper: types.paper };
  failedQuery = 'street';
  await act(async () => {
    await expect(current.refresh('A', () => true)).rejects.toThrow('offline');
    await flush();
  });
  expect(Object.keys(current.markedDates)).toEqual(['2028-02-01']);
  expect(cache.readQuery({ query: GET_PUBLIC_JSON_FILE, variables: typeVariables })).toEqual(
    config(types)
  );

  failedQuery = undefined;
  await act(async () => {
    await current.refresh('A', () => false);
    await flush();
  });
  expect(Object.keys(current.markedDates)).toEqual(['2028-02-01']);
  expect(cache.readQuery({ query: WASTE_STREET, variables: { ids: 'A' } })).toEqual(updatedStreet);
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
  const settings = { remoteConfiguration: { refreshOnHomeRefresh: true } };
  const managed = {
    ...initialContext,
    globalSettings: { ...initialContext.globalSettings, settings }
  };
  await act(async () => {
    tree.update(
      <ApolloProvider client={client}>
        <SettingsContext.Provider value={managed}>
          <Probe id="A" />
        </SettingsContext.Provider>
      </ApolloProvider>
    );
    await flush();
  });
  nextTypes = {};
  await act(async () => {
    await expect(current.refresh('A', () => true)).rejects.toThrow('Invalid waste type');
  });
  expect(cache.readQuery({ query: WASTE_STREET, variables: { ids: 'A' } })).toEqual(updatedStreet);
  nextTypes = { paper: { color: 'ungültig' }, 'BIO A': { color: 'red' } };
  await act(async () => {
    await current.refresh('A', () => true);
    await flush();
  });
  expect(cache.readQuery({ query: GET_PUBLIC_JSON_FILE, variables: typeVariables })).toEqual(
    config({ paper: types.paper, 'BIO A': { color: 'red' } })
  );
  expect(cache.readQuery({ query: WASTE_STREET, variables: { ids: 'A' } })).toEqual(nextStreet);
  act(() => tree.unmount());
  client.stop();
});
