import moment from 'moment';
import PropTypes from 'prop-types';
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import styled, { css } from 'styled-components/native';

import { normalize, texts } from '../../config';
import { momentFormat } from '../../helpers';
import { HtmlView } from '../HtmlView';
import { BoldText, RegularText } from '../Text';
import { Touchable } from '../Touchable';
import { WrapperHorizontal, WrapperRow, WrapperVertical } from '../Wrapper';
import { useThemeStyles } from '../../hooks/useThemeStyles';

const TimeBox = styled.View`
  flex-direction: row;
  flex: 1;
`;

const DateBox = styled(TimeBox)`
  align-items: flex-end;
  flex-direction: column;

  ${(props) =>
    props.leftAligned &&
    css`
      align-items: flex-start;
    `};
`;

const weekdayLabels = [
  texts.noticeboard?.weekday?.monday,
  texts.noticeboard?.weekday?.tuesday,
  texts.noticeboard?.weekday?.wednesday,
  texts.noticeboard?.weekday?.thursday,
  texts.noticeboard?.weekday?.friday,
  texts.noticeboard?.weekday?.saturday,
  texts.noticeboard?.weekday?.sunday
];

const getReadableWeekday = (weekday) => {
  if (weekday === null || weekday === undefined || weekday === '') {
    return '';
  }

  if (typeof weekday === 'number' && weekday >= 0 && weekday < weekdayLabels.length) {
    return weekdayLabels[weekday] ?? weekday;
  }

  if (typeof weekday === 'string' && /^\d+$/.test(weekday)) {
    const weekdayIndex = Number(weekday);

    return weekdayLabels[weekdayIndex] ?? weekday;
  }

  return weekday;
};

const normalizeTimeLabel = (time) => time?.replace(/\s*Uhr\s*$/i, '').trim();

const formatTimeLabel = (time) => {
  const normalizedTime = normalizeTimeLabel(time);

  return normalizedTime ? `${normalizedTime} Uhr` : undefined;
};

const formatInlineDateTime = ({ dateFrom, datePrefix, dateTo, timeFrom, timeTo, useYear }) => {
  const returnFormatDate = useYear ? 'DD.MM.YYYY' : 'DD.MM.';
  const formattedDateFrom = dateFrom ? momentFormat(dateFrom, returnFormatDate) : undefined;
  const formattedDateTo = dateTo ? momentFormat(dateTo, returnFormatDate) : undefined;
  const normalizedTimeFrom = normalizeTimeLabel(timeFrom);
  const normalizedTimeTo = normalizeTimeLabel(timeTo);
  const startDate = [datePrefix, formattedDateFrom].filter(Boolean).join(' ');

  if (!dateTo || dateTo === dateFrom) {
    const timeRange =
      normalizedTimeFrom && normalizedTimeTo && normalizedTimeFrom !== normalizedTimeTo
        ? `${normalizedTimeFrom} - ${normalizedTimeTo} Uhr`
        : formatTimeLabel(normalizedTimeFrom || normalizedTimeTo);

    return [startDate, timeRange].filter(Boolean).join(' ');
  }

  const startDateTime = [startDate, formatTimeLabel(normalizedTimeFrom)].filter(Boolean).join(' ');
  const endDateTime = [formattedDateTo, formatTimeLabel(normalizedTimeTo)]
    .filter(Boolean)
    .join(' ');

  return [startDateTime, endDateTime].filter(Boolean).join(' bis ');
};

const hasRecurringDates = (dateFrom, dateTo) =>
  (!dateFrom && !dateTo) || (!!dateFrom && !!dateTo && dateFrom !== dateTo);

const hasRecurringWeekday = ({ dateFrom, dateTo, weekday }) =>
  weekday !== null &&
  weekday !== undefined &&
  weekday !== '' &&
  hasRecurringDates(dateFrom, dateTo);

const getWeekdayOrder = (weekday) => {
  const index = weekdayLabels.indexOf(getReadableWeekday(weekday));
  return index < 0 ? weekdayLabels.length : index;
};

const isDescriptionOnly = ({
  dateFrom,
  datePrefix,
  dateTo,
  description,
  open,
  timeFrom,
  timeTo,
  weekday
}) =>
  !!description &&
  !dateFrom &&
  !datePrefix &&
  !dateTo &&
  open !== false &&
  !timeFrom &&
  !timeTo &&
  !getReadableWeekday(weekday);

const hasVisibleScheduleDetails = ({ open, timeFrom, timeTo, weekday }, inlineDateTime) => {
  const hasVisibleTime = !!timeFrom || (inlineDateTime && !!timeTo);

  if (getWeekdayOrder(weekday) < weekdayLabels.length) return open === false || hasVisibleTime;
  return !getReadableWeekday(weekday) && open !== false && hasVisibleTime;
};

const hasSharedLongRunningValidity = (openingHours, inlineDateTime) => {
  const schedule = openingHours.filter((hour) => !isDescriptionOnly(hour));
  const { dateFrom, dateTo } = schedule[0] ?? {};
  if (!dateFrom || !dateTo) return false;

  const today = moment();
  const start = moment(dateFrom, moment.ISO_8601, true);
  const end = moment(dateTo, moment.ISO_8601, true);

  return (
    start.isSameOrBefore(today, 'day') &&
    end.isSameOrAfter(today.clone().add(1, 'year'), 'day') &&
    schedule.every(
      (hour) =>
        hour.useYear === true &&
        !hour.datePrefix &&
        hour.dateFrom === dateFrom &&
        hour.dateTo === dateTo &&
        hasVisibleScheduleDetails(hour, inlineDateTime)
    )
  );
};

const getOpeningHourGroupKey = ({
  datePrefix,
  description,
  open,
  timeFrom,
  timeTo,
  useYear,
  weekday
}) =>
  open !== false && (timeFrom || timeTo)
    ? JSON.stringify([getReadableWeekday(weekday), description || '', datePrefix || '', !!useYear])
    : Symbol();

export const groupRecurringWeekdayOpeningHours = (openingHours) => {
  const periods = new Map();

  for (const openingHour of openingHours) {
    const { dateFrom, dateTo, weekday } = openingHour;
    const periodKey = hasRecurringWeekday(openingHour)
      ? JSON.stringify([dateFrom || null, dateTo || null])
      : Symbol();
    const groupKey = getOpeningHourGroupKey(openingHour);
    const period = periods.get(periodKey) ?? new Map();
    const group = period.get(groupKey) ?? { openingHours: [], weekday };

    group.openingHours.push(openingHour);
    period.set(groupKey, group);
    periods.set(periodKey, period);
  }

  return Array.from(periods.values()).flatMap((period) =>
    Array.from(period.values()).sort(
      (first, second) => getWeekdayOrder(first.weekday) - getWeekdayOrder(second.weekday)
    )
  );
};

const isDatedException = (hour) => (hour.dateFrom || hour.dateTo) && !hasRecurringWeekday(hour);

const limitOpeningHourGroups = (groups, openingHours, limit) => {
  // Keep the dated exceptions that were already in the visible portion of the source list.
  const visibleExceptions = new Set(openingHours.slice(0, limit).filter(isDatedException));
  let remaining = limit - visibleExceptions.size;

  return groups.flatMap((group) => {
    const visibleHours = group.openingHours.filter((hour) => {
      if (visibleExceptions.has(hour)) return true;
      if (remaining <= 0) return false;
      remaining -= 1;
      return true;
    });

    return visibleHours.length ? [{ ...group, openingHours: visibleHours }] : [];
  });
};

const createIndividualOpeningHourGroups = (openingHours) =>
  openingHours.map((openingHour) => ({
    openingHours: [openingHour],
    weekday: openingHour.weekday
  }));

/* eslint-disable complexity */
/* NOTE: we need to check a lot for presence, so this is that complex */
const OpeningHourDetails = ({ hideDates, inlineDateTime, leftAligned, openingHour, styles }) => {
  const {
    dateFrom: validFrom,
    datePrefix,
    dateTo: validTo,
    description,
    open,
    timeFrom,
    timeTo,
    useYear = false
  } = openingHour;
  const dateFrom = hideDates ? undefined : validFrom;
  const dateTo = hideDates ? undefined : validTo;
  const returnFormatDate = useYear ? 'DD.MM.YYYY' : 'DD.MM.';
  const hasDateOrTime = !!timeFrom || !!timeTo || !!dateFrom || !!dateTo;
  const showInlineDateTime = inlineDateTime && open !== false;

  return (
    <>
      {hasDateOrTime && showInlineDateTime && (
        <RegularText>
          {formatInlineDateTime({
            dateFrom,
            datePrefix,
            dateTo,
            timeFrom,
            timeTo,
            useYear
          })}
        </RegularText>
      )}

      {(hasDateOrTime || open === false) && !showInlineDateTime && (
        <WrapperRow accessible>
          {open !== false && (!!timeFrom || !!timeTo) && (
            <TimeBox>
              {!!timeFrom && <RegularText>{timeFrom}</RegularText>}
              {!!timeFrom && !!timeTo && timeFrom !== timeTo && (
                <>
                  <RegularText> -</RegularText>
                  <RegularText> {timeTo}</RegularText>
                </>
              )}
            </TimeBox>
          )}
          {open === false && (
            <TimeBox>
              <RegularText>{texts.accessibilityLabels.dropDownMenu.closed}</RegularText>
            </TimeBox>
          )}
          {(!!dateFrom || !!dateTo) && (
            <DateBox leftAligned={leftAligned}>
              {!!dateFrom && (
                <RegularText>
                  {!!datePrefix && <RegularText small>{datePrefix} </RegularText>}
                  {momentFormat(dateFrom, returnFormatDate)}
                </RegularText>
              )}

              {!!dateTo && dateTo !== dateFrom && (
                <RegularText>
                  <RegularText small>bis </RegularText>
                  {momentFormat(dateTo, returnFormatDate)}
                </RegularText>
              )}
            </DateBox>
          )}
        </WrapperRow>
      )}

      {!!description && (
        <WrapperRow style={styles.margin}>
          <HtmlView html={description} />
        </WrapperRow>
      )}
    </>
  );
};

export const OpeningTimesCard = ({
  appointmentsShowMoreButton = texts.eventRecord.appointmentsShowMoreButton,
  inlineDateTime = false,
  leftAligned = false,
  MAX_INITIAL_NUM_TO_RENDER = 15,
  openingHours,
  renderAppointmentAction,
  groupRecurringWeekdays = false
}) => {
  const styles = useThemeStyles(createStyles);
  const [moreData, setMoreData] = useState(1);
  const visibleLimit = moreData * MAX_INITIAL_NUM_TO_RENDER;
  const hideDates =
    groupRecurringWeekdays && hasSharedLongRunningValidity(openingHours, inlineDateTime);
  const openingHourGroups = groupRecurringWeekdays
    ? limitOpeningHourGroups(
        groupRecurringWeekdayOpeningHours(openingHours),
        openingHours,
        visibleLimit
      )
    : createIndividualOpeningHourGroups(openingHours.slice(0, visibleLimit));

  const loadMoreItems = () => {
    setMoreData((prev) => prev + 1);
  };

  return (
    <WrapperHorizontal>
      {openingHourGroups.map((group, index, groups) => {
        const readableWeekday = getReadableWeekday(group.weekday);

        return (
          <WrapperVertical
            key={group.openingHours[0].id ?? index}
            style={[
              index === 0 && styles.noMarginTop,
              index === 0 && styles.noPaddingTop,
              index !== groups.length - 1 && styles.divider,
              index === groups.length - 1 && styles.noPaddingBottom
            ]}
          >
            {!!readableWeekday && (
              <BoldText accessibilityRole="header" style={styles.marginBottom}>
                {readableWeekday}
              </BoldText>
            )}

            {group.openingHours.map((openingHour, openingHourIndex) => (
              <OpeningHourDetails
                hideDates={hideDates}
                inlineDateTime={inlineDateTime}
                key={openingHour.id ?? openingHourIndex}
                leftAligned={leftAligned}
                openingHour={
                  openingHourIndex === 0
                    ? openingHour
                    : { timeFrom: openingHour.timeFrom, timeTo: openingHour.timeTo }
                }
                styles={styles}
              />
            ))}
            {renderAppointmentAction?.(group.openingHours[0])}
          </WrapperVertical>
        );
      })}

      {visibleLimit < openingHours.length && (
        <WrapperVertical style={styles.noPaddingBottom}>
          <Touchable
            accessibilityLabel={texts.accessibilityLabels.actions.loadMore}
            onPress={loadMoreItems}
          >
            <BoldText primary underline center>
              {appointmentsShowMoreButton}
            </BoldText>
          </Touchable>
        </WrapperVertical>
      )}
    </WrapperHorizontal>
  );
};
/* eslint-enable complexity */

const createStyles = (colors) => ({
  divider: {
    borderBottomColor: colors.gray60,
    borderBottomWidth: StyleSheet.hairlineWidth
  },

  margin: {
    marginBottom: normalize(3),
    marginTop: normalize(5)
  },

  marginBottom: {
    marginBottom: normalize(3)
  },

  noMarginTop: {
    marginTop: 0
  },

  noPaddingBottom: {
    paddingBottom: 0
  },

  noPaddingTop: {
    paddingTop: 0
  }
});

OpeningTimesCard.propTypes = {
  appointmentsShowMoreButton: PropTypes.string,
  groupRecurringWeekdays: PropTypes.bool,
  inlineDateTime: PropTypes.bool,
  leftAligned: PropTypes.bool,
  MAX_INITIAL_NUM_TO_RENDER: PropTypes.number,
  renderAppointmentAction: PropTypes.func,
  openingHours: PropTypes.arrayOf(
    PropTypes.shape({
      dateFrom: PropTypes.string,
      datePrefix: PropTypes.string,
      dateTo: PropTypes.string,
      description: PropTypes.string,
      open: PropTypes.bool,
      timeFrom: PropTypes.string,
      timeTo: PropTypes.string,
      useYear: PropTypes.bool,
      weekday: PropTypes.oneOfType([PropTypes.number, PropTypes.string])
    })
  )
};

OpeningHourDetails.propTypes = {
  hideDates: PropTypes.bool,
  inlineDateTime: PropTypes.bool,
  leftAligned: PropTypes.bool,
  openingHour: PropTypes.object,
  styles: PropTypes.object
};
