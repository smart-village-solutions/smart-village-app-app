import React, { createContext, useContext } from 'react';
import { View } from 'react-native';

type Card = 'climate' | 'marketplace';

export const KlimaTalerPairLayout = createContext<{
  headerHeight: number;
  onHeaderLayout: (card: Card, height: number) => void;
} | null>(null);

export const pairedCardPaddingTop = { paddingTop: 12 };
export const pairedHeaderGap = 4;
export const balanceLineHeight = (fontSize: number) => (fontSize * 54) / 46;

export const KlimaTalerPairHeader = ({
  card,
  children
}: {
  card: Card;
  children: React.ReactNode;
}) => {
  const layout = useContext(KlimaTalerPairLayout);
  if (!layout) return <>{children}</>;

  return (
    <View testID={`${card}PairHeaderSlot`} style={{ minHeight: layout.headerHeight }}>
      <View
        testID={`${card}PairHeader`}
        style={{ gap: pairedHeaderGap }}
        onLayout={({ nativeEvent }) => layout.onHeaderLayout(card, nativeEvent.layout.height)}
      >
        {children}
      </View>
    </View>
  );
};
