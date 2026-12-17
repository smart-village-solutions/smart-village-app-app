import * as ScreenOrientation from 'expo-screen-orientation';
import React, { useContext, useEffect, useState } from 'react';

import { CustomMatomoProvider } from './CustomMatomoProvider';
import { Initializer, Initializers } from './helpers/initializationHelper';
import { addToStore, readFromStore } from './helpers/storageHelper';
import RootView from './RootView';
import { AppIntroScreen, OnboardingRetry } from './screens/AppIntroScreen';
import { SettingsContext } from './SettingsProvider';

export const ONBOARDING_STORE_KEY = 'ONBOARDING_STORE_KEY';
export const TERMS_AND_CONDITIONS_STORE_KEY = 'TERMS_AND_CONDITIONS_STORE_KEY';
export const HAS_TERMS_AND_CONDITIONS_STORE_KEY = 'HAS_TERMS_AND_CONDITIONS_STORE_KEY';

// this hook ensures that all settings will be properly initialized, even when onboarding
// was completed before the settings where available, or an error occurred
const useInitializeAfterOnboarding = (onboardingComplete: boolean) => {
  const {
    globalSettings: {
      settings: {
        // @ts-expect-error settings context is not properly typed
        locationService: locationServiceActive,
        // @ts-expect-error settings context is not properly typed
        pushNotifications: pushNotificationsActive,
        // @ts-expect-error settings context is not properly typed
        matomo: matomoActive
      }
    }
  } = useContext(SettingsContext);

  // this effect ensures that all settings will be properly initialized, even when onboarding
  // was completed before the settings where available, or an error occurred
  useEffect(() => {
    if (onboardingComplete) {
      if (locationServiceActive) {
        Initializers[Initializer.LocationService]();
      }
      if (matomoActive) {
        Initializers[Initializer.MatomoTracking]();
      }
      if (pushNotificationsActive) {
        Initializers[Initializer.PushNotifications]();
      }

      // set orientation to "default", to allow both portrait and landscape
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.DEFAULT);
    } else {
      // lock to portrait during onboarding
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    }
  }, [onboardingComplete, locationServiceActive, matomoActive, pushNotificationsActive]);
};

type OnboardingState =
  | 'loading'
  | 'complete'
  | 'error'
  | {
      onlyTermsAndConditions: boolean;
      initialTermsAccepted: boolean;
      termsRequired: boolean;
    };

const readOnboardingValue = async (key: string) => {
  try {
    return await readFromStore(key);
  } catch (error) {
    // A retry cannot repair malformed JSON. Collect the missing answer again.
    if (error instanceof SyntaxError) return null;
    throw error;
  }
};

const loadOnboarding = async (): Promise<OnboardingState> => {
  const [onboarding, consent, hasTerms] = await Promise.all([
    readOnboardingValue(ONBOARDING_STORE_KEY),
    readOnboardingValue(TERMS_AND_CONDITIONS_STORE_KEY),
    readOnboardingValue(HAS_TERMS_AND_CONDITIONS_STORE_KEY)
  ]);
  const complete = onboarding === 'complete';
  const accepted = consent === 'accepted';
  const required = hasTerms === true || consent === 'declined';

  if (complete && (accepted || (hasTerms === false && !required))) return 'complete';

  return {
    onlyTermsAndConditions: complete && required,
    initialTermsAccepted: accepted,
    termsRequired: required
  };
};

export const OnboardingManager = ({ children }: { children: React.ReactNode }) => {
  const [state, setState] = useState<OnboardingState>('loading');
  const [attempt, setAttempt] = useState(0);
  const { globalSettings } = useContext(SettingsContext);
  // @ts-expect-error settings context is not properly typed
  const active = globalSettings.settings.onboarding;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    loadOnboarding().then(
      (result) => {
        if (!cancelled) setState(result);
      },
      () => {
        if (!cancelled) setState('error');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [active, attempt]);

  const finish = async (result: 'accepted' | 'notRequired') => {
    if (typeof state !== 'object' || (state.termsRequired && result !== 'accepted')) return;

    setState('loading');
    try {
      // Write completion last so a failed consent write cannot unlock the app.
      await addToStore(HAS_TERMS_AND_CONDITIONS_STORE_KEY, result === 'accepted');
      if (result === 'accepted') {
        await addToStore(TERMS_AND_CONDITIONS_STORE_KEY, 'accepted');
      }
      await addToStore(ONBOARDING_STORE_KEY, 'complete');
      setState('complete');
    } catch {
      setState('error');
    }
  };

  const ready = !active || state === 'complete';
  useInitializeAfterOnboarding(ready);

  let content: React.ReactNode = null;
  if (ready) {
    content = <CustomMatomoProvider>{children}</CustomMatomoProvider>;
  } else if (state === 'error') {
    content = (
      <OnboardingRetry
        onRetry={() => {
          setState('loading');
          setAttempt((value) => value + 1);
        }}
      />
    );
  } else if (typeof state === 'object') {
    content = <AppIntroScreen {...state} setOnboardingComplete={finish} />;
  }

  return <RootView>{content}</RootView>;
};
