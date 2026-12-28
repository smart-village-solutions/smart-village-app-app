import type { ImageSourcePropType } from 'react-native';

type LogoSize = { width: number; height: number };

export type HomeHeaderLogo = {
  label: string;
  source: ImageSourcePropType;
  dark?: { source?: ImageSourcePropType; tintColor?: string };
  portrait: LogoSize;
  landscape: LogoSize;
};

// Only instances that replace the home title with a logo need to configure this.
export const branding: { homeHeaderLogo?: HomeHeaderLogo } = {};
