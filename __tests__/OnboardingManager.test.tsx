/* eslint-disable @typescript-eslint/no-var-requires */
import React from 'react';
import renderer from 'react-test-renderer';

const mockAddToStore = jest.fn();
const mockReadFromStore = jest.fn();
const mockRootMount = jest.fn();
const mockRootUnmount = jest.fn();

jest.mock('expo-screen-orientation', () => ({
  lockAsync: jest.fn(),
  OrientationLock: {
    DEFAULT: 'default',
    PORTRAIT_UP: 'portrait-up'
  }
}));

jest.mock('../src/CustomMatomoProvider', () => ({
  CustomMatomoProvider: ({ children }: { children?: React.ReactNode }) => children
}));

jest.mock('../src/helpers/initializationHelper', () => ({
  Initializer: {
    LocationService: 'location-service',
    MatomoTracking: 'matomo-tracking',
    PushNotifications: 'push-notifications'
  },
  Initializers: {
    'location-service': jest.fn(),
    'matomo-tracking': jest.fn(),
    'push-notifications': jest.fn()
  }
}));

jest.mock('../src/helpers/storageHelper', () => ({
  addToStore: (...args: unknown[]) => mockAddToStore(...args),
  readFromStore: (...args: unknown[]) => mockReadFromStore(...args)
}));

jest.mock('../src/RootView', () => {
  const ReactLocal = require('react');

  return ({ children }: { children?: React.ReactNode }) => {
    ReactLocal.useEffect(() => {
      mockRootMount();

      return () => mockRootUnmount();
    }, []);

    return ReactLocal.createElement('mock-root-view', null, children);
  };
});

jest.mock('../src/screens/AppIntroScreen', () => {
  const ReactLocal = require('react');

  return {
    OnboardingRetry: (props: object) => ReactLocal.createElement('mock-retry', props),
    AppIntroScreen: (props: object) => ReactLocal.createElement('mock-app-intro', props)
  };
});

import {
  HAS_TERMS_AND_CONDITIONS_STORE_KEY,
  ONBOARDING_STORE_KEY,
  OnboardingManager,
  TERMS_AND_CONDITIONS_STORE_KEY
} from '../src/OnboardingManager';
import { SettingsContext } from '../src/SettingsProvider';

const Home = () => null;

describe('OnboardingManager', () => {
  let tree: renderer.ReactTestRenderer;
  const intro = () => tree.root.findByType('mock-app-intro' as never);
  const home = () => tree.root.findAllByType(Home);
  const render = async (onboarding = true) => {
    const settings = { globalSettings: { settings: { onboarding } } };
    await renderer.act(async () => {
      tree = renderer.create(
        <SettingsContext.Provider value={settings as never}>
          <OnboardingManager>
            <Home />
          </OnboardingManager>
        </SettingsContext.Provider>
      );
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockReadFromStore.mockResolvedValue(null);
    mockAddToStore.mockResolvedValue(undefined);
  });

  afterEach(() => {
    renderer.act(() => tree.unmount());
  });

  it('keeps the themed root mounted and records consent before completion', async () => {
    await render();
    expect(home()).toHaveLength(0);
    expect(mockAddToStore).not.toHaveBeenCalled();
    await renderer.act(async () => intro().props.setOnboardingComplete('accepted'));
    expect(mockAddToStore.mock.calls).toEqual([
      [HAS_TERMS_AND_CONDITIONS_STORE_KEY, true],
      [TERMS_AND_CONDITIONS_STORE_KEY, 'accepted'],
      [ONBOARDING_STORE_KEY, 'complete']
    ]);
    expect(home()).toHaveLength(1);
    expect(mockRootMount).toHaveBeenCalledTimes(1);
    expect(mockRootUnmount).not.toHaveBeenCalled();
  });

  it('does not manufacture consent for a tenant without a policy', async () => {
    await render();
    await renderer.act(async () => intro().props.setOnboardingComplete('notRequired'));
    expect(mockAddToStore.mock.calls).toEqual([
      [HAS_TERMS_AND_CONDITIONS_STORE_KEY, false],
      [ONBOARDING_STORE_KEY, 'complete']
    ]);
    expect(home()).toHaveLength(1);
  });

  it('retries a read failure without granting access or losing revoked consent', async () => {
    mockReadFromStore.mockRejectedValueOnce(new Error('unavailable'));
    await render();
    expect(home()).toHaveLength(0);
    expect(mockAddToStore).not.toHaveBeenCalled();
    mockReadFromStore.mockResolvedValueOnce('complete').mockResolvedValueOnce('declined');
    await renderer.act(async () => tree.root.findByType('mock-retry' as never).props.onRetry());
    expect(intro().props.onlyTermsAndConditions).toBe(true);
    expect(intro().props.initialTermsAccepted).toBe(false);
    await renderer.act(async () => intro().props.setOnboardingComplete('notRequired'));
    expect(home()).toHaveLength(0);
    expect(mockAddToStore).not.toHaveBeenCalled();
  });

  it('asks again when a stored consent record is malformed', async () => {
    mockReadFromStore
      .mockResolvedValueOnce('complete')
      .mockRejectedValueOnce(new SyntaxError('Malformed JSON'))
      .mockResolvedValueOnce(true);
    await render();
    expect(home()).toHaveLength(0);
    expect(intro().props.onlyTermsAndConditions).toBe(true);
    expect(intro().props.initialTermsAccepted).toBe(false);
    expect(mockAddToStore).not.toHaveBeenCalled();
    await renderer.act(async () => intro().props.setOnboardingComplete('accepted'));
    expect(home()).toHaveLength(1);
    expect(mockAddToStore).toHaveBeenCalledWith(TERMS_AND_CONDITIONS_STORE_KEY, 'accepted');
  });

  it('does not mark onboarding complete if saving consent fails', async () => {
    mockAddToStore.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('unavailable'));
    await render();
    await renderer.act(async () => intro().props.setOnboardingComplete('accepted'));
    expect(home()).toHaveLength(0);
    expect(tree.root.findByType('mock-retry' as never)).toBeDefined();
    expect(mockAddToStore).not.toHaveBeenCalledWith(ONBOARDING_STORE_KEY, 'complete');
  });

  it.each([
    ['accepted', true],
    [null, false]
  ])('resumes completed onboarding for %s', async (consent, required) => {
    mockReadFromStore
      .mockResolvedValueOnce('complete')
      .mockResolvedValueOnce(consent)
      .mockResolvedValueOnce(required);
    await render();
    expect(home()).toHaveLength(1);
    expect(mockAddToStore).not.toHaveBeenCalled();
  });

  it('preserves disabled onboarding without accessing consent storage', async () => {
    await render(false);
    expect(home()).toHaveLength(1);
    expect(mockReadFromStore).not.toHaveBeenCalled();
    expect(mockAddToStore).not.toHaveBeenCalled();
  });
});
