import { act, renderHook, waitFor } from '@testing-library/react-native';

import { createOffersClient } from '../../src/klimaTaler/createOffersClient';
import { loadKlimaTalerOffers } from '../../src/klimaTaler/offers';
import { useOffers } from '../../src/klimaTaler/useOffers';

jest.mock('../../src/klimaTaler/offers', () => ({ loadKlimaTalerOffers: jest.fn() }));

test('a new offers query reports the active cooldown and can be retried once it expires', async () => {
  jest.useFakeTimers();
  try {
    const data = {
      center: { latitude: 51.938, longitude: 8.879 },
      radius_km: 10,
      count: 0,
      locations: []
    };
    const fetcher = jest
      .fn()
      .mockResolvedValueOnce({
        status: 429,
        headers: { get: () => '60' }
      })
      .mockResolvedValue({
        status: 200,
        json: async () => data
      });
    const client = createOffersClient(fetcher, () => Date.now());
    jest.mocked(loadKlimaTalerOffers).mockImplementation((query) => client.load('stage', query));

    const { result, rerender } = renderHook((query) => useOffers(query), {
      initialProps: { area: 'detmold' }
    });
    await waitFor(() => expect(result.current.blocked).toBe(true));

    rerender({ area: 'bielefeld' });
    await waitFor(() =>
      expect(result.current).toMatchObject({
        loading: false,
        blocked: true,
        error: { code: 'E_RATE_LIMIT' }
      })
    );
    expect(fetcher).toHaveBeenCalledTimes(1);

    act(() => jest.advanceTimersByTime(60_000));
    expect(result.current.blocked).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);

    await act(async () => result.current.refresh());
    expect(result.current).toMatchObject({ data, loading: false, blocked: false });
    expect(fetcher).toHaveBeenLastCalledWith(
      expect.stringContaining('area=bielefeld'),
      expect.anything()
    );
  } finally {
    jest.useRealTimers();
  }
});
