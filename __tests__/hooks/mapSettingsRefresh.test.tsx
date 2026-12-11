import { renderHook, waitFor } from '@testing-library/react-native';
import { useQuery } from 'react-apollo';

import { refreshTimeFor } from '../../src/helpers';
import { useMapSettings } from '../../src/hooks/map/mapFeatureConfig';

jest.mock('react-apollo', () => ({ useQuery: jest.fn() }));
jest.mock('../../src/config/secrets', () => ({ secrets: {} }), { virtual: true });
jest.mock('../../src/NetInfo', () => ({}));
jest.mock('../../src/helpers', () => ({
  graphqlFetchPolicy: jest.fn(() => 'network-only'),
  refreshTimeFor: jest.fn()
}));
jest.mock('../../src/queries', () => ({
  QUERY_TYPES: { PUBLIC_JSON_FILE: 'PUBLIC_JSON_FILE' },
  getQuery: () => 'MAP_SETTINGS_QUERY'
}));

it('skips map refresh bookkeeping until the settings are needed', async () => {
  jest.mocked(useQuery).mockReturnValue({ loading: false } as ReturnType<typeof useQuery>);
  jest.mocked(refreshTimeFor).mockResolvedValue(1);

  const { rerender } = renderHook(({ skip }) => useMapSettings({ skip }), {
    initialProps: { skip: true }
  });

  expect(refreshTimeFor).not.toHaveBeenCalled();
  expect(useQuery).toHaveBeenLastCalledWith(
    'MAP_SETTINGS_QUERY',
    expect.objectContaining({ skip: true })
  );

  rerender({ skip: false });

  await waitFor(() => {
    expect(refreshTimeFor).toHaveBeenCalledWith('map-settings', expect.anything());
    expect(useQuery).toHaveBeenLastCalledWith(
      'MAP_SETTINGS_QUERY',
      expect.objectContaining({ skip: false })
    );
  });

  rerender({ skip: true });

  expect(refreshTimeFor).toHaveBeenCalledTimes(1);
  expect(useQuery).toHaveBeenLastCalledWith(
    'MAP_SETTINGS_QUERY',
    expect.objectContaining({ skip: true })
  );
});
