import { act, renderHook } from '@testing-library/react-native';
import React from 'react';
import { AppState } from 'react-native';

import { ProfileContext } from '../../src/ProfileContext';
import { useVisibleItems } from '../../src/hooks/useVisibility';

describe('visibility updates', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 25, 10, 29, 59));
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('shares one clock only for scheduled rules, catches up on resume and unsubscribes', () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const items = ['weather', { visibility: { timeStart: '10:30', timeEnd: '11:00' } }];
    const simple = ['event'];
    const first = renderHook((input: typeof items) => useVisibleItems(input), {
      initialProps: simple as typeof items
    });
    expect(first.result.current).toBe(simple);
    expect(listen).not.toHaveBeenCalled();

    first.rerender(items);
    const second = renderHook(() => useVisibleItems(items));
    expect(first.result.current).toEqual(['weather']);
    expect(listen).toHaveBeenCalledTimes(1);
    act(() => jest.advanceTimersByTime(1000));
    expect(first.result.current).toEqual(items);
    expect(second.result.current).toEqual(items);

    const onChange = listen.mock.calls[0][1] as (state: string) => void;
    act(() => onChange('background'));
    jest.setSystemTime(new Date(2026, 11, 25, 11, 1));
    act(() => onChange('active'));
    expect(first.result.current).toEqual(['weather']);
    const remove = jest.spyOn(listen.mock.results[0].value, 'remove');
    first.unmount();
    expect(remove).not.toHaveBeenCalled();
    second.unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('waits for profile initialization and reacts to login and logout', () => {
    const items = [
      'public',
      { visibility: { authentication: 'loggedIn' } },
      { visibility: { authentication: 'loggedOut' } }
    ];
    let session = { isLoggedIn: false, isLoading: true };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ProfileContext.Provider
        value={{ ...session, currentUserData: null, isError: false, refresh: async () => {} }}
      >
        {children}
      </ProfileContext.Provider>
    );
    const tree = renderHook(() => useVisibleItems(items), { wrapper });
    expect(tree.result.current).toEqual(['public']);
    session = { isLoggedIn: true, isLoading: false };
    tree.rerender({});
    expect(tree.result.current).toEqual(['public', items[1]]);
    session = { isLoggedIn: false, isLoading: false };
    tree.rerender({});
    expect(tree.result.current).toEqual(['public', items[2]]);
    tree.unmount();
  });
});
