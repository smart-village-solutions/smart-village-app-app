import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { ThemedCalendar } from '../../src/components/ThemedCalendar';

it('updates calendar colors in place while retaining the visible month and date selection', () => {
  const onMonthChange = jest.fn();
  const onDayPress = jest.fn();
  const props = {
    current: '2027-01-01',
    markedDates: { '2027-02-15': { selected: true } },
    onDayPress,
    onMonthChange,
    testID: 'calendar'
  };
  const lightTheme = {
    calendarBackground: '#ffffff',
    monthTextColor: '#111111',
    selectedDayBackgroundColor: '#0066cc'
  };
  const darkTheme = {
    calendarBackground: '#222222',
    monthTextColor: '#eeeeee',
    selectedDayBackgroundColor: '#66aaff'
  };
  const { rerender } = render(<ThemedCalendar {...props} theme={lightTheme} />);

  fireEvent.press(
    screen.getByTestId('calendar.header.rightArrow', { includeHiddenElements: true })
  );
  expect(onMonthChange).toHaveBeenCalledTimes(1);

  const selectedDay = 'calendar.day_2027-02-15';
  expect(screen.getByTestId('calendar')).toHaveStyle({ backgroundColor: '#ffffff' });
  expect(screen.getByTestId(selectedDay)).toHaveStyle({ backgroundColor: '#0066cc' });

  rerender(<ThemedCalendar {...props} theme={darkTheme} />);
  expect(screen.getByTestId('calendar')).toHaveStyle({ backgroundColor: '#222222' });
  expect(screen.getByTestId('calendar.header.title', { includeHiddenElements: true })).toHaveStyle({
    color: '#eeeeee'
  });
  expect(screen.getByTestId(selectedDay)).toHaveStyle({ backgroundColor: '#66aaff' });

  rerender(<ThemedCalendar {...props} theme={lightTheme} />);
  expect(screen.getByTestId('calendar')).toHaveStyle({ backgroundColor: '#ffffff' });
  expect(screen.getByTestId(selectedDay)).toHaveStyle({ backgroundColor: '#0066cc' });
  expect(onMonthChange).toHaveBeenCalledTimes(1);

  fireEvent.press(screen.getByTestId(selectedDay));
  expect(onDayPress).toHaveBeenCalledWith(expect.objectContaining({ dateString: '2027-02-15' }));
});
