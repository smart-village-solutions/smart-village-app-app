import React, { useContext } from 'react';
import { StyleSheet } from 'react-native';
import { type Edge, SafeAreaView, type SafeAreaViewProps } from 'react-native-safe-area-context';

import { SettingsContext } from '../SettingsProvider';
import { useTheme } from '../hooks/useTheme';

export const SafeAreaViewFlex = ({
  children,
  horizontal = false,
  style,
  ...props
}: SafeAreaViewProps & { horizontal?: boolean }) => {
  const { globalSettings } = useContext(SettingsContext);
  const { colors } = useTheme();
  const { navigation = 'tab' } = globalSettings;
  const edges: Edge[] = horizontal ? ['left', 'right'] : [];
  if (navigation !== 'tab') edges.push('bottom');

  return (
    <SafeAreaView
      style={[styles.flex, { backgroundColor: colors.background }, style]}
      edges={edges}
      {...props}
    >
      {children}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  flex: {
    flex: 1
  }
});
