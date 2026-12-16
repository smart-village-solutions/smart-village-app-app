import React, { ReactNode, useContext } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';

import { normalize } from '../../config';
import { normalizeStyleValues } from '../../helpers/normalizeStyleValues';

import { omitResponsiveDimensions, WidgetLayoutContext } from './WidgetLayoutContext';

const MIN_WIDGET_TOUCH_SIZE = 48;

type Props = {
  accessibilityLabel: string;
  children: ReactNode;
  onPress: () => void;
  widgetStyle?: unknown;
};

export const WidgetContainer = ({ accessibilityLabel, children, onPress, widgetStyle }: Props) => {
  const { mode } = useContext(WidgetLayoutContext);
  // Preserve the touch target when normalization scales down on smaller screens.
  const touchTargetSize = Math.max(MIN_WIDGET_TOUCH_SIZE, normalize(MIN_WIDGET_TOUCH_SIZE));
  const normalizedStyle =
    StyleSheet.flatten(omitResponsiveDimensions(normalizeStyleValues(widgetStyle ?? {}))) || {};
  const paddingStyle = {
    padding: normalize(16),
    // An explicit all-edge override also replaces the layout's default horizontal inset.
    ...(normalizedStyle.padding == null && {
      paddingHorizontal: normalize(mode === 'list' ? 12 : 4)
    })
  };

  return (
    <TouchableOpacity
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      onPress={onPress}
      style={[
        mode === 'compact'
          ? [styles.compact, { minHeight: touchTargetSize, minWidth: touchTargetSize }]
          : paddingStyle,
        normalizedStyle,
        mode !== 'compact' && styles.container
      ]}
    >
      {children}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  compact: {
    alignItems: 'center',
    justifyContent: 'center'
  },
  container: {
    alignItems: 'stretch',
    justifyContent: 'center',
    minHeight: MIN_WIDGET_TOUCH_SIZE,
    width: '100%'
  }
});
