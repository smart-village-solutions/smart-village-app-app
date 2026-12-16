import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { LocationOverview } from '../../../src/components/map/LocationOverview';
import { MapLibre } from '../../../src/components/map/MapLibre';
import { getReadableDay } from '../../../src/helpers/openingHoursHelper';

const mockUseQuery = jest.fn();

jest.mock('react-apollo', () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args)
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 })
}));
jest.mock('../../../src/config', () => ({
  consts: { MAP: { DEFAULT_PIN: 'pin' } },
  normalize: (value: number) => value
}));
jest.mock('../../../src/helpers', () => ({
  graphqlFetchPolicy: () => 'cache-first',
  isOpen: jest.requireActual('../../../src/helpers/openingHoursHelper').isOpen
}));
jest.mock('../../../src/hooks', () => ({
  useLocationSettings: () => ({ locationSettings: {} })
}));
jest.mock('../../../src/NetworkProvider', () => ({
  NetworkContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../../src/OrientationProvider', () => ({
  OrientationContext: jest.requireActual('react').createContext({})
}));
jest.mock('../../../src/SettingsProvider', () => ({
  SettingsContext: jest.requireActual('react').createContext({ globalSettings: {} })
}));
jest.mock('../../../src/queries', () => ({
  getQuery: (name: string) => name,
  QUERY_TYPES: { POINTS_OF_INTEREST: 'pointsOfInterest', POINT_OF_INTEREST: 'pointOfInterest' }
}));
jest.mock('../../../src/components/map/MapLibre', () => ({ MapLibre: () => null }));
jest.mock('../../../src/components/map/ChipFilter', () => ({ ChipFilter: () => null }));
jest.mock('../../../src/components/TextListItem', () => ({ TextListItem: () => null }));
jest.mock('../../../src/components/LoadingSpinner', () => ({ LoadingSpinner: () => null }));
jest.mock('../../../src/components/screens/AvailableVehicles', () => ({}));

const place = (id: string, open: boolean) => ({
  id,
  addresses: [{ geoLocation: { latitude: 52, longitude: 13 } }],
  openingHours: [{ weekday: getReadableDay(new Date()), open }]
});

const overview = (onlyCurrentlyOpen?: boolean) => (
  <LocationOverview
    navigation={{} as never}
    queryVariables={{ onlyCurrentlyOpen }}
    route={{} as never}
  />
);

describe('LocationOverview', () => {
  let tree: renderer.ReactTestRenderer;

  beforeEach(() => {
    mockUseQuery.mockImplementation((query: string) => ({
      data:
        query === 'pointsOfInterest'
          ? { pointsOfInterest: [place('open', true), place('closed', false)] }
          : undefined,
      loading: false
    }));
  });

  afterEach(() => act(() => tree.unmount()));

  it('updates visible markers and clears the selection of a filtered-out place', () => {
    act(() => {
      tree = renderer.create(overview());
    });
    const map = () => tree.root.findByType(MapLibre);
    expect(map().props.locations.map(({ id }) => id)).toEqual(['open', 'closed']);

    act(() => map().props.onMarkerPress('closed'));
    expect(map().props.selectedMarker).toBe('closed');
    act(() => tree.update(overview(true)));
    expect(map().props.locations.map(({ id }) => id)).toEqual(['open']);
    expect(map().props.selectedMarker).toBeUndefined();

    act(() => tree.update(overview(false)));
    expect(map().props.locations.map(({ id }) => id)).toEqual(['open', 'closed']);
    expect(map().props.selectedMarker).toBeUndefined();
  });

  it('keeps the map visible when no places are open', () => {
    mockUseQuery.mockReturnValue({ data: { pointsOfInterest: [place('closed', false)] } });
    act(() => {
      tree = renderer.create(overview(true));
    });

    const map = tree.root.findByType(MapLibre);
    expect(map.props.locations).toEqual([]);
  });
});
