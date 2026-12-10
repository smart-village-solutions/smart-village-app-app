import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { useFilterStreets, useWasteTypes, useWasteUsedTypes } from '../../src/hooks/waste';
import { useStaticContent } from '../../src/hooks/staticContent';
import { SettingsContext } from '../../src/SettingsProvider';

jest.mock('../../src/components', () => ({
  RegularText: () => null,
  Wrapper: () => null
}));

jest.mock('../../src/config', () => ({
  device: {},
  namespace: 'test',
  secrets: {},
  staticRestSuffix: ''
}));

jest.mock('../../src/helpers', () => ({
  graphqlFetchPolicy: jest.fn(() => 'cache-first'),
  openLink: jest.fn()
}));

jest.mock('../../src/NetworkProvider', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');

  return {
    NetworkContext: React.createContext({ isConnected: true, isMainserverUp: true })
  };
});

jest.mock('../../src/SettingsProvider', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const React = require('react');

  return {
    SettingsContext: React.createContext({ globalSettings: { settings: {} } })
  };
});

jest.mock('../../src/queries', () => ({
  getQuery: jest.fn(),
  QUERY_TYPES: {
    WASTE_ADDRESSES: 'wasteAddresses',
    WASTE_STREET: 'wasteStreet'
  }
}));

jest.mock('../../src/screens', () => ({
  getLocationData: jest.fn()
}));

jest.mock('../../src/hooks/staticContent', () => ({
  useStaticContent: jest.fn(() => ({ data: { paper: {} }, error: undefined, loading: false }))
}));

const TestWasteTypes = () => {
  useWasteTypes();

  return null;
};

describe('useFilterStreets', () => {
  const TestStreets = ({ addresses, city = '', search = '', onResult }) => {
    const { filterStreets } = useFilterStreets(city, false);
    onResult(filterStreets(search, addresses));
    return null;
  };

  it.each([undefined, null])(
    'returns no suggestions before addresses are available (%s)',
    (addresses) => {
      const onResult = jest.fn();
      let tree: renderer.ReactTestRenderer;

      act(() => {
        tree = renderer.create(<TestStreets addresses={addresses} onResult={onResult} />);
      });

      expect(onResult).toHaveBeenLastCalledWith([]);

      const loadedAddresses = Array.from({ length: 6 }, (_, index) => ({
        street: `Street ${index}`
      }));
      act(() => {
        tree.update(<TestStreets addresses={loadedAddresses} onResult={onResult} />);
      });
      expect(onResult).toHaveBeenLastCalledWith(loadedAddresses.slice(0, 5));

      act(() => tree.unmount());
    }
  );

  it.each([
    ['North locality', 'Ackerstr.', '  Ackerstraße  '],
    ['East locality', 'Bahnhofstr.', 'Bahnhofstrasse'],
    ['South locality', 'August-Bebel-Straße', 'August-Bebel-Str.']
  ])('matches equivalent street spellings within %s', (city, street, search) => {
    const address = { id: '1', city, street, zip: '00000' };
    const otherCityAddress = { ...address, id: '2', city: 'Other city' };
    const onResult = jest.fn();
    let tree: renderer.ReactTestRenderer;

    act(() => {
      tree = renderer.create(
        <SettingsContext.Provider
          value={{ globalSettings: { settings: { wasteAddresses: { twoStep: true } } } }}
        >
          <TestStreets
            addresses={[address, otherCityAddress]}
            city={city}
            search={search}
            onResult={onResult}
          />
        </SettingsContext.Provider>
      );
    });

    expect(onResult).toHaveBeenLastCalledWith([address]);
    act(() => tree.unmount());
  });
});

const TestWasteUsedTypes = ({ onResult, streetData, typesData }) => {
  const usedTypes = useWasteUsedTypes({ streetData, typesData });

  React.useEffect(() => {
    onResult(usedTypes);
  }, [onResult, usedTypes]);

  return null;
};

describe('useWasteTypes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('uses the stable waste types refresh-time key', async () => {
    await act(async () => {
      renderer.create(<TestWasteTypes />);
    });

    expect(useStaticContent).toHaveBeenCalledWith({
      refreshTimeKey: 'waste-types',
      name: 'wasteTypes',
      type: 'json'
    });
  });
});

describe('useWasteUsedTypes', () => {
  it('returns an empty type map when the street only has unknown waste types', async () => {
    const onResult = jest.fn();
    let tree: renderer.ReactTestRenderer;

    await act(async () => {
      tree = renderer.create(
        <TestWasteUsedTypes
          onResult={onResult}
          streetData={{
            wasteAddresses: [
              {
                wasteLocationTypes: [{ wasteType: 'Restmüll (60–1.100 L)' }]
              }
            ]
          }}
          typesData={{ 'RM-60-1100': { label: 'Restmüll' } }}
        />
      );
    });

    expect(onResult).toHaveBeenLastCalledWith({});
    act(() => tree.unmount());
  });

  it('excludes disruption types from normal waste type consumers', async () => {
    const onResult = jest.fn();

    await act(async () => {
      renderer.create(
        <TestWasteUsedTypes
          onResult={onResult}
          streetData={{
            wasteAddresses: [
              {
                wasteLocationTypes: [{ wasteType: 'paper' }, { wasteType: 'disruption_location' }]
              }
            ]
          }}
          typesData={{
            disruption_location: {
              label: 'Störungshinweise',
              notification_kind: 'disruption'
            },
            paper: { label: 'Papier' }
          }}
        />
      );
    });

    expect(onResult).toHaveBeenLastCalledWith({ paper: { label: 'Papier' } });
  });
});
