import React, { useContext } from 'react';
import { StyleSheet } from 'react-native';

import { consts, IconProps, IconUrl, normalize } from '../../config';
import { useTheme } from '../../hooks/useTheme';
import type { WidgetProps } from '../../types';
import { Image } from '../Image';
import { BoldText } from '../Text';
import { WrapperRow } from '../Wrapper';
import { normalizeStyleValues } from '../../helpers';

import { WidgetContent } from './WidgetContent';
import { WidgetContainer } from './WidgetContainer';
import { WidgetLayoutContext } from './WidgetLayoutContext';

const WIDGET_ICON_SIZE = 24;

type Props = {
  accessibilityLabel?: string;
  count?: number | string;
  Icon: (props: IconProps) => JSX.Element;
  image?: NonNullable<WidgetProps['additionalProps']>['image'];
  onPress: () => void;
  svg?: string;
  text: string;
  widgetStyle?: {
    fontStyle?: unknown;
    iconStyle?: unknown;
    widgetStyle?: unknown;
  };
};

type WidgetVisualProps = Pick<Props, 'Icon' | 'count' | 'image' | 'svg'> & {
  iconStyle: IconProps['style'];
};

type WidgetIconStyle = {
  color?: string;
  fillColor?: string;
  strokeColor?: string;
  strokeWidth?: number;
};

const WidgetVisual = ({ Icon, count, iconStyle, image, svg }: WidgetVisualProps) => {
  const { mode } = useContext(WidgetLayoutContext);
  const { colors } = useTheme();
  const isCompact = mode === 'compact';
  const { color, fillColor, strokeColor, strokeWidth } = (iconStyle || {}) as WidgetIconStyle;
  const themedIconProps = {
    color: color ?? (isCompact ? colors.textMuted : undefined),
    fillColor,
    strokeColor,
    strokeWidth
  };
  const visualStyle = [!!count?.toString() && styles.iconWithCount, iconStyle];
  const iconSize = isCompact ? undefined : normalize(WIDGET_ICON_SIZE);

  return (
    <WrapperRow center style={styles.visual}>
      {image?.uri ? (
        <Image
          source={image}
          style={{
            height: normalize(image?.height ?? 24),
            tintColor: image.tintColor,
            width: normalize(image?.width ?? 30)
          }}
        />
      ) : svg ? (
        <IconUrl
          iconName={svg}
          isMonochrome
          size={iconSize}
          style={visualStyle}
          {...themedIconProps}
        />
      ) : (
        <Icon size={iconSize} style={visualStyle} {...themedIconProps} />
      )}
      {count !== undefined && (
        <BoldText primary={!isCompact} lighter={isCompact} big style={styles.count}>
          {count}
        </BoldText>
      )}
    </WrapperRow>
  );
};

export const DefaultWidget = ({
  accessibilityLabel,
  Icon,
  count,
  onPress,
  text,
  image,
  svg,
  widgetStyle
}: Props) => {
  const { fontStyle = {}, iconStyle = {}, widgetStyle: customWidgetStyle } = widgetStyle || {};
  const baseAccessibilityLabel = accessibilityLabel ?? text;
  const buttonAccessibilityLabel = baseAccessibilityLabel.includes(consts.a11yLabel.button)
    ? baseAccessibilityLabel
    : `${baseAccessibilityLabel} ${consts.a11yLabel.button}`;

  const normalizedFontStyle = normalizeStyleValues(fontStyle);
  const normalizedIconStyle = normalizeStyleValues(iconStyle);

  return (
    <WidgetContainer
      accessibilityLabel={buttonAccessibilityLabel}
      onPress={onPress}
      widgetStyle={customWidgetStyle}
    >
      <WidgetContent
        label={text}
        labelStyle={normalizedFontStyle}
        visual={
          <WidgetVisual
            Icon={Icon}
            count={count}
            iconStyle={normalizedIconStyle}
            image={image}
            svg={svg}
          />
        }
      />
    </WidgetContainer>
  );
};

const styles = StyleSheet.create({
  count: {
    flexShrink: 1,
    maxWidth: '100%'
  },
  iconWithCount: {
    paddingRight: normalize(8)
  },
  visual: {
    flexWrap: 'wrap',
    maxWidth: '100%'
  }
});
