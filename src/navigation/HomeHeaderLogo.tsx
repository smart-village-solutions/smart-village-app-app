import React, { useContext } from 'react';
import { Image } from 'react-native';

import { OrientationContext } from '../OrientationProvider';
import type { HomeHeaderLogo as LogoConfig } from '../config/branding';
import { lightColors } from '../config/colors';
import { normalize } from '../config/normalize';
import { useTheme } from '../hooks/useTheme';

export const HomeHeaderLogo = ({ logo }: { logo: LogoConfig }) => {
  const { isDark } = useTheme();
  const { orientation } = useContext(OrientationContext);
  const size = orientation === 'portrait' ? logo.portrait : logo.landscape;
  const variant = isDark ? logo.dark : undefined;
  const logoStyle = {
    backgroundColor:
      isDark && !variant?.source && !variant?.tintColor ? lightColors.surface : undefined,
    height: normalize(size.height),
    maxWidth: '100%' as const,
    width: normalize(size.width)
  };

  return (
    <Image
      accessible
      accessibilityLabel={logo.label}
      resizeMode="contain"
      source={variant?.source ?? logo.source}
      style={logoStyle}
      tintColor={variant?.tintColor}
    />
  );
};
