import React, { useCallback, useState } from 'react';
import { Calendar, type CalendarProps, type DateData } from 'react-native-calendars';

type Props = Omit<CalendarProps, 'initialDate'>;

export const ThemedCalendar = ({ current, onMonthChange, theme, ...props }: Props) => {
  const [visibleMonth, setVisibleMonth] = useState(current);

  const handleMonthChange = useCallback(
    (month: DateData) => {
      setVisibleMonth(month.dateString);
      onMonthChange?.(month);
    },
    [onMonthChange]
  );

  // The calendar caches styles on mount. Restore the visible month when rebuilding those styles.
  return (
    <Calendar
      {...props}
      key={JSON.stringify(theme)}
      current={visibleMonth}
      onMonthChange={handleMonthChange}
      theme={theme}
    />
  );
};
