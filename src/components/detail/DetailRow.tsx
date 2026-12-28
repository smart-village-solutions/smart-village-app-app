import React, { type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { normalize } from '../../config';
import { WrapperRow, WrapperVertical } from '../Wrapper';

export const useDetailIconStyle = () => {
  // Recalculate both the glyph and its column when a desktop or tablet window resizes.
  useWindowDimensions();
  return {
    alignItems: 'center' as const,
    marginRight: normalize(12),
    width: normalize(26)
  };
};

type Props = {
  children: ReactNode;
  renderIcon: (size: number) => ReactNode;
};

export const DetailRow = ({ children, renderIcon }: Props) => {
  const iconStyle = useDetailIconStyle();

  return (
    <WrapperVertical>
      <WrapperRow centerVertical>
        <View style={iconStyle}>{renderIcon(iconStyle.width)}</View>
        <View style={styles.content}>{children}</View>
      </WrapperRow>
    </WrapperVertical>
  );
};

const styles = StyleSheet.create({
  content: {
    flex: 1,
    minWidth: 0
  }
});
