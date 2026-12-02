import { device, normalize } from '../../config';
import { ThemeColorPalette } from '../../types/Theme';

export const createWasteInputStyles = (colors: ThemeColorPalette) => ({
  autoCompleteContainer: {
    flex: 0,
    flexShrink: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 0
  },

  autoCompleteInputContainer: {
    flexShrink: 0,
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: normalize(8),
    borderWidth: normalize(1),
    height: normalize(42),
    overflow: 'hidden' as const
  },

  autoCompleteInput: {
    backgroundColor: colors.background,
    color: colors.text,
    paddingLeft: normalize(12),
    paddingRight: normalize(6),
    paddingVertical: device.platform === 'ios' ? normalize(10) : normalize(8),
    fontFamily: 'regular',
    fontSize: normalize(14),
    height: '100%' as const,
    lineHeight: normalize(20)
  },

  autoCompleteList: {
    backgroundColor: colors.background,
    borderWidth: 0,
    margin: 0,
    paddingHorizontal: normalize(6),
    position: 'relative' as const
  },

  autoCompleteListContainer: {
    flexShrink: 1,
    backgroundColor: colors.background,
    boxShadow: [{ offsetX: 0, offsetY: 5, blurRadius: 6, color: colors.shadowRgba }]
  },

  noPaddingTop: {
    paddingTop: 0
  },

  noBorderTop: {
    borderTopWidth: 0,
    marginTop: normalize(-1)
  }
});

export const createWasteSuggestionStyles = (colors: ThemeColorPalette) => ({
  divider: {
    backgroundColor: colors.border
  },
  row: {
    backgroundColor: colors.background
  }
});
