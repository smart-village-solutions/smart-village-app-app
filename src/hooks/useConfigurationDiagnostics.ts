import { NavigationContext } from 'expo-router/react-navigation';
import { useContext, useEffect } from 'react';

import { ConfigurationIssue, reportIssues, showSource } from '../jsonValidation/remote/diagnostics';

// A screen can remain mounted in another tab or under a pushed route. Providers
// outside navigation stay visible for their lifetime.
export const useConfigurationDiagnostics = (
  source?: string,
  issues?: ConfigurationIssue[],
  deferred = false
) => {
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    if (!__DEV__ || !source) return;
    if (deferred) {
      if (issues) reportIssues(issues, source);
      return;
    }
    let hide: (() => void) | undefined;
    const focus = () => {
      if (hide) return;
      if (issues) reportIssues(issues, source);
      hide = showSource(source);
    };
    const blur = () => {
      hide?.();
      hide = undefined;
    };
    if (!navigation || navigation.isFocused()) focus();
    const offFocus = navigation?.addListener('focus', focus);
    const offBlur = navigation?.addListener('blur', blur);
    return () => {
      offFocus?.();
      offBlur?.();
      blur();
    };
  }, [source, issues, navigation, deferred]);
};
