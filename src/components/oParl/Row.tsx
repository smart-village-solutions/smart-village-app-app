import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon, normalize } from '../../config';
import { openLink, parseMarkdownLink } from '../../helpers';
import { useTheme } from '../../hooks/useTheme';
import { useThemeStyles } from '../../hooks/useThemeStyles';
import { BoldText, RegularText } from '../Text';
import { Touchable } from '../Touchable';
import { Wrapper, WrapperRow, WrapperWrap } from '../Wrapper';

type Props = {
  fullText?: boolean;
  left: string;
  lineThrough?: boolean;
  onPress?: () => void;
  right?: number | string;
  selectable?: boolean;
};

export const Row = ({
  left,
  right,
  topDivider,
  bottomDivider = true,
  leftWidth = 100,
  fullText,
  onPress,
  smallLeft = true
}: {
  left: string;
  right?: string | JSX.Element;
  topDivider?: boolean;
  bottomDivider?: boolean;
  leftWidth?: number;
  fullText?: boolean;
  onPress?: () => void;
  smallLeft?: boolean;
}) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);

  if (!right) return null;

  // Check if right is a markdown link
  const markdownLink = typeof right === 'string' ? parseMarkdownLink(right) : null;

  // If it's a markdown link, override onPress
  const handlePress = markdownLink ? () => openLink(markdownLink.url) : onPress;
  const displayText = markdownLink ? markdownLink.text : right;

  return (
    <Touchable accessibilityLabel={left} onPress={handlePress} disabled={!handlePress}>
      <WrapperRow
        style={[
          topDivider ? styles.doubleLine : styles.line,
          !bottomDivider && styles.noBottomLine
        ]}
      >
        <Wrapper shrink style={[styles.left, { width: normalize(leftWidth) }]}>
          <RegularText small={smallLeft} numberOfLines={fullText ? undefined : 1}>
            {left}
          </RegularText>
        </Wrapper>
        <Wrapper shrink style={styles.right}>
          {typeof displayText === 'string' ? (
            <RegularText numberOfLines={fullText ? undefined : 1}>{displayText}</RegularText>
          ) : (
            displayText
          )}
        </Wrapper>
        {!!handlePress && (
          <Wrapper style={styles.icon}>
            <Icon.ArrowRight color={colors.text} size={normalize(18)} />
          </Wrapper>
        )}
      </WrapperRow>
    </Touchable>
  );
};

export const SimpleRow = ({ fullText, left, lineThrough, onPress, right, selectable }: Props) => {
  const styles = useThemeStyles(createStyles);

  if (!right || (typeof right === 'string' && !right?.length)) {
    return null;
  }

  const SelectedWrapper = fullText ? WrapperWrap : WrapperRow;

  const innerComponent = (
    <View style={styles.shrink}>
      <RegularText
        numberOfLines={fullText ? undefined : 1}
        lineThrough={lineThrough}
        primary={!!onPress}
        selectable={selectable}
        underline={!!onPress}
      >
        {right}
      </RegularText>
    </View>
  );

  return (
    <SelectedWrapper style={styles.marginTop}>
      <BoldText>{left}</BoldText>
      {onPress ? (
        <Touchable accessibilityLabel={left} style={styles.shrink} onPress={onPress}>
          {innerComponent}
        </Touchable>
      ) : (
        innerComponent
      )}
    </SelectedWrapper>
  );
};

const createStyles = (colors) => ({
  shrink: {
    flexShrink: 1
  },
  marginTop: {
    marginTop: normalize(12)
  },
  doubleLine: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border
  },
  icon: {
    justifyContent: 'center',
    paddingLeft: 0,
    paddingRight: 0
  },
  left: {
    justifyContent: 'center',
    paddingLeft: 0
  },
  line: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border
  },
  noBottomLine: {
    borderBottomWidth: 0
  },
  right: {
    flex: 1,
    justifyContent: 'center',
    paddingRight: 0
  }
});
