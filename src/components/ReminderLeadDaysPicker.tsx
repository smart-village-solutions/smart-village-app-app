import React, { Fragment, useRef } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  type ViewStyle
} from 'react-native';
import { Divider, Tooltip, type TooltipProps } from 'react-native-elements';

import { Icon, normalize } from '../config';
import { useTheme } from '../hooks/useTheme';
import { useThemeStyles } from '../hooks/useThemeStyles';

import { RegularText } from './Text';
import { WrapperRow } from './Wrapper';

type TooltipHandle = { toggleTooltip: () => void };
const LeadDaysTooltip = Tooltip as React.ComponentType<
  React.PropsWithChildren<Partial<TooltipProps>> & React.RefAttributes<TooltipHandle>
>;

const getScrollOffset = (leadDays: number, maxLeadDays: number, tooltipHeight: number) => {
  const optionHeight = normalize(34);
  const contentPadding = normalize(10);
  const contentHeight = (maxLeadDays + 1) * optionHeight + 2 * contentPadding;
  const maxScrollY = Math.max(0, contentHeight - tooltipHeight);
  const centeredSelectionY =
    leadDays * optionHeight - (tooltipHeight - optionHeight) / 2 + contentPadding;

  return Math.min(maxScrollY, Math.max(0, centeredSelectionY));
};

type Props = {
  labels: { sameDay: string; oneDayBefore: string; xDaysBefore: string };
  isDisabled?: boolean;
  maxLeadDays: number;
  onSelectLeadDays: (value: number) => void;
  selectedLeadDays?: number;
  unselectedLabel?: string;
};

export const ReminderLeadDaysPicker = ({
  isDisabled = false,
  labels,
  maxLeadDays,
  onSelectLeadDays,
  selectedLeadDays,
  unselectedLabel
}: Props) => {
  const { colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const tooltipRef = useRef<TooltipHandle>(null);
  // A previously saved selection can be displayed without exposing other out-of-range options.
  const options = Array.from({ length: maxLeadDays + 1 }, (_, days) => days);
  if (selectedLeadDays !== undefined && selectedLeadDays > maxLeadDays) {
    options.push(selectedLeadDays);
  }
  const tooltipHeight = normalize(Math.min(260, 34 * options.length));
  const selectedLabel =
    selectedLeadDays === undefined ? unselectedLabel : getLeadDaysLabel(selectedLeadDays, labels);
  const selectLeadDays = (days: number) => {
    tooltipRef.current?.toggleTooltip();
    onSelectLeadDays(days);
  };

  if (isDisabled) {
    return (
      <WrapperRow itemsCenter>
        <RegularText small placeholder>
          {selectedLabel}{' '}
        </RegularText>
        <Icon.KeyboardArrowUpDown size={normalize(14)} />
      </WrapperRow>
    );
  }

  return (
    <LeadDaysTooltip
      ref={tooltipRef}
      backgroundColor={colors.surface}
      containerStyle={[styles.borderRadius, styles.tooltipContainer]}
      height={tooltipHeight}
      popover={
        <TouchableWithoutFeedback onPress={(event) => event.stopPropagation()}>
          <View
            onTouchStart={(event) => event.stopPropagation()}
            style={styles.tooltipTouchableArea}
          >
            <ScrollView
              alwaysBounceHorizontal={false}
              bounces
              contentContainerStyle={styles.tooltipContent}
              contentOffset={{
                x: 0,
                y: getScrollOffset(
                  Math.max(0, options.indexOf(selectedLeadDays ?? 0)),
                  options.length - 1,
                  tooltipHeight
                )
              }}
              directionalLockEnabled
              horizontal={false}
              showsVerticalScrollIndicator={false}
              style={styles.tooltipScrollView}
            >
              {options.map((leadDays, index) => (
                <Fragment key={leadDays}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedLeadDays === leadDays }}
                    onPress={() => selectLeadDays(leadDays)}
                  >
                    <RegularText
                      primary={selectedLeadDays === leadDays}
                      style={styles.tooltipSelection}
                    >
                      {getLeadDaysLabel(leadDays, labels)}
                    </RegularText>
                  </TouchableOpacity>
                  {index < options.length - 1 && <Divider style={styles.dividerSmall} />}
                </Fragment>
              ))}
            </ScrollView>
          </View>
        </TouchableWithoutFeedback>
      }
      width={normalize(160)}
      withOverlay={Platform.OS === 'android'}
      overlayColor={colors.shadowRgba}
      withPointer={false}
    >
      <WrapperRow itemsCenter>
        <RegularText small primary>
          {selectedLabel}{' '}
        </RegularText>
        <Icon.KeyboardArrowUpDown size={normalize(14)} />
      </WrapperRow>
    </LeadDaysTooltip>
  );
};

const getLeadDaysLabel = (leadDays: number, labels: Props['labels']) => {
  if (leadDays === 0) {
    return labels.sameDay;
  }

  if (leadDays === 1) {
    return labels.oneDayBefore;
  }

  return `${leadDays} ${labels.xDaysBefore}`;
};

const createStyles = (colors: Record<string, string>) =>
  ({
    borderRadius: {
      borderRadius: normalize(10)
    },
    dividerSmall: {
      backgroundColor: colors.placeholder,
      marginVertical: normalize(4),
      width: normalize(136)
    },
    tooltipContainer: {
      borderColor: colors.shadowRgba,
      borderWidth: StyleSheet.hairlineWidth,
      left: 'auto',
      padding: 0,
      right: normalize(20),
      shadowColor: colors.shadowRgba,
      shadowOffset: {
        width: 0,
        height: 6
      },
      shadowOpacity: 1,
      shadowRadius: 8
    },
    tooltipContent: {
      padding: normalize(10)
    },
    tooltipScrollView: {
      maxHeight: normalize(260)
    },
    tooltipSelection: {
      paddingVertical: normalize(2)
    },
    tooltipTouchableArea: {
      alignSelf: 'stretch'
    }
  } satisfies Record<string, ViewStyle>);
