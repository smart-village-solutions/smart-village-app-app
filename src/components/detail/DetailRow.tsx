import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { normalize } from '../../config';
import { WrapperRow, WrapperVertical } from '../Wrapper';

// Reserve the same column for vector icons, custom SVGs and detail actions.
export const detailRowStyles = StyleSheet.create({
  icon: {
    alignItems: 'center',
    marginRight: normalize(12),
    width: normalize(26)
  },
  content: {
    flex: 1,
    minWidth: 0
  }
});

export const DetailRow = ({ children, icon }: { children: ReactNode; icon: ReactNode }) => (
  <WrapperVertical>
    <WrapperRow centerVertical>
      <View style={detailRowStyles.icon}>{icon}</View>
      <View style={detailRowStyles.content}>{children}</View>
    </WrapperRow>
  </WrapperVertical>
);
