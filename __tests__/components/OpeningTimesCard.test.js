/* eslint-disable @typescript-eslint/no-var-requires, react/prop-types */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import {
  groupRecurringWeekdayOpeningHours,
  OpeningTimesCard
} from '../../src/components/screens/OpeningTimesCard';
import { isOpeningTimesGroupingEnabled } from '../../src/components/screens/openingTimesSettings';

jest.mock('../../src/config', () => ({
  normalize: (value) => value,
  texts: {
    accessibilityLabels: {
      actions: {
        loadMore: 'Weitere Einträge laden'
      },
      dropDownMenu: {
        closed: 'geschlossen'
      }
    },
    eventRecord: {
      appointmentsShowMoreButton: 'Weitere Termine'
    },
    noticeboard: {
      weekday: {
        friday: 'Freitag',
        monday: 'Montag',
        saturday: 'Samstag',
        sunday: 'Sonntag',
        thursday: 'Donnerstag',
        tuesday: 'Dienstag',
        wednesday: 'Mittwoch'
      }
    }
  }
}));

jest.mock('../../src/helpers', () => ({
  momentFormat: (value) => {
    const [year, month, day] = `${value}`.slice(0, 10).split('-');

    return `${day}.${month}.${year}`;
  }
}));

jest.mock('../../src/hooks/useThemeStyles', () => ({
  useThemeStyles: (createStyles) => createStyles({ gray60: '#999999' })
}));

jest.mock('../../src/components/HtmlView', () => ({
  HtmlView: ({ html }) => {
    const { Text: MockText } = require('react-native');

    return <MockText>{html}</MockText>;
  }
}));

jest.mock('../../src/components/Text', () => {
  const ReactInMock = require('react');
  const { Text: MockText } = require('react-native');
  const TextComponent = ({ children, ...props }) =>
    ReactInMock.createElement(MockText, props, children);

  return { BoldText: TextComponent, RegularText: TextComponent };
});

jest.mock('../../src/components/Touchable', () => {
  const ReactInMock = require('react');
  const { View: MockView } = require('react-native');

  return {
    Touchable: ({ children, ...props }) => ReactInMock.createElement(MockView, props, children)
  };
});

jest.mock('../../src/components/Wrapper', () => {
  const ReactInMock = require('react');
  const { View: MockView } = require('react-native');
  const WrapperComponent = ({ children, ...props }) =>
    ReactInMock.createElement(MockView, props, children);

  return {
    WrapperHorizontal: WrapperComponent,
    WrapperRow: WrapperComponent,
    WrapperVertical: WrapperComponent
  };
});

const mondayMorning = {
  id: 'monday-morning',
  open: true,
  timeFrom: '08:00',
  timeTo: '12:00',
  weekday: 'Montag'
};

const mondayAfternoon = {
  id: 'monday-afternoon',
  open: true,
  timeFrom: '13:00',
  timeTo: '17:00',
  weekday: 'Montag'
};

const tuesdayMorning = {
  id: 'tuesday-morning',
  open: true,
  timeFrom: '09:00',
  timeTo: '11:00',
  weekday: 'Dienstag'
};

const collectText = (node, values = []) => {
  if (typeof node === 'string') {
    values.push(node);
    return values;
  }

  if (Array.isArray(node)) {
    node.forEach((child) => collectText(child, values));
    return values;
  }

  if (node?.children) {
    node.children.forEach((child) => collectText(child, values));
  }

  return values;
};

const getHeaderTexts = (component) =>
  component
    .UNSAFE_getAllByType(Text)
    .filter((node) => node.props.accessibilityRole === 'header')
    .map((node) => collectText(node.props.children).join(''));

const getDividerCount = (component) =>
  component.UNSAFE_getAllByType(View).filter((node) => {
    const style = StyleSheet.flatten(node.props.style);

    return style?.borderBottomWidth === StyleSheet.hairlineWidth;
  }).length;

describe('isOpeningTimesGroupingEnabled', () => {
  it('enables grouping by default', () => {
    expect(isOpeningTimesGroupingEnabled()).toBe(true);
    expect(isOpeningTimesGroupingEnabled({})).toBe(true);
    expect(isOpeningTimesGroupingEnabled({ openingTimes: {} })).toBe(true);
  });

  it('only disables grouping for an explicit boolean false setting', () => {
    expect(isOpeningTimesGroupingEnabled({ openingTimes: { groupByWeekday: true } })).toBe(true);
    expect(isOpeningTimesGroupingEnabled({ openingTimes: { groupByWeekday: false } })).toBe(false);
    expect(isOpeningTimesGroupingEnabled({ openingTimes: { groupByWeekday: 'false' } })).toBe(true);
  });
});

describe('groupRecurringWeekdayOpeningHours', () => {
  it('groups adjacent recurring time windows while preserving their backend order', () => {
    const groups = groupRecurringWeekdayOpeningHours([mondayMorning, mondayAfternoon]);

    expect(groups).toHaveLength(1);
    expect(groups[0].weekday).toBe('Montag');
    expect(groups[0].openingHours).toEqual([mondayMorning, mondayAfternoon]);
  });

  it('supports numeric weekday values introduced on the target branch', () => {
    const numericMondayMorning = { ...mondayMorning, weekday: 0 };
    const numericMondayAfternoon = { ...mondayAfternoon, weekday: 0 };
    const groups = groupRecurringWeekdayOpeningHours([
      numericMondayMorning,
      numericMondayAfternoon
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].openingHours).toEqual([numericMondayMorning, numericMondayAfternoon]);
  });

  it('keeps different weekdays and closed entries in independent groups', () => {
    const closedMonday = { id: 'closed-monday', open: false, weekday: 'Montag' };
    const groups = groupRecurringWeekdayOpeningHours([mondayMorning, closedMonday, tuesdayMorning]);

    expect(groups.map((group) => group.openingHours)).toEqual([
      [mondayMorning],
      [closedMonday],
      [tuesdayMorning]
    ]);
  });

  it('does not group date-related special openings by weekday', () => {
    const specialOpening = {
      dateFrom: '2026-08-31',
      dateTo: '2026-08-31',
      description: 'Sonderöffnung',
      id: 'special-opening',
      open: true,
      timeFrom: '18:00',
      timeTo: '20:00',
      weekday: 'Montag'
    };
    const groups = groupRecurringWeekdayOpeningHours([mondayMorning, specialOpening]);

    expect(groups).toHaveLength(2);
    expect(groups[1].openingHours).toEqual([specialOpening]);
  });

  it('keeps recurring entries with different descriptions in independent groups', () => {
    const appointmentOnly = {
      ...mondayAfternoon,
      description: 'Nur nach Vereinbarung'
    };
    const groups = groupRecurringWeekdayOpeningHours([mondayMorning, appointmentOnly]);

    expect(groups).toHaveLength(2);
    expect(groups[1].openingHours).toEqual([appointmentOnly]);
  });
});

describe('OpeningTimesCard', () => {
  it('renders one weekday heading and no internal divider for multiple Monday windows', () => {
    const component = render(
      <OpeningTimesCard groupRecurringWeekdays openingHours={[mondayMorning, mondayAfternoon]} />
    );
    const renderedText = collectText(component.toJSON());
    const accessibleRows = component
      .UNSAFE_getAllByType(View)
      .filter((node) => node.props.accessible);

    expect(getHeaderTexts(component)).toEqual(['Montag']);
    expect(renderedText.indexOf('08:00')).toBeLessThan(renderedText.indexOf('13:00'));
    expect(accessibleRows).toHaveLength(2);
    expect(getDividerCount(component)).toBe(0);
  });

  it('sorts a season by weekday and groups split hours across input and page boundaries', () => {
    const summer = { dateFrom: '2026-04-01', dateTo: '2026-09-30' };
    const winter = { dateFrom: '2026-10-01', dateTo: '2027-03-31' };
    const specialOpening = { dateFrom: '2026-12-24', dateTo: '2026-12-24' };
    const component = render(
      <OpeningTimesCard
        groupRecurringWeekdays
        MAX_INITIAL_NUM_TO_RENDER={3}
        openingHours={[
          { ...tuesdayMorning, ...summer, id: 'summer-sunday', weekday: '6' },
          { ...mondayMorning, ...winter, id: 'winter-monday' },
          { ...mondayMorning, ...summer, weekday: 0 },
          { ...tuesdayMorning, ...summer },
          { ...mondayAfternoon, ...summer, weekday: '0' },
          { ...mondayAfternoon, ...specialOpening, id: 'special' }
        ]}
      />
    );

    expect(getHeaderTexts(component)).toEqual(['Montag', 'Dienstag']);
    expect(component.getByText('08:00')).toBeTruthy();
    expect(component.getByText('13:00')).toBeTruthy();
    expect(component.getAllByText('01.04.2026')).toHaveLength(2);

    fireEvent.press(component.getByText('Weitere Termine'));

    expect(getHeaderTexts(component)).toEqual([
      'Montag',
      'Dienstag',
      'Sonntag',
      'Montag',
      'Montag'
    ]);
    expect(component.getByText('01.10.2026')).toBeTruthy();
    expect(component.getByText('24.12.2026')).toBeTruthy();
  });

  it('keeps a dated closure from the first page visible after grouping weekly times', () => {
    const validity = { dateFrom: '2026-01-01', dateTo: '2030-12-31', useYear: true };
    const closure = {
      id: 'holiday',
      dateFrom: '2026-12-24',
      dateTo: '2026-12-24',
      useYear: true,
      open: false
    };
    const weekly = Array.from({ length: 14 }, (_, index) => ({
      ...mondayAfternoon,
      ...validity,
      id: `window-${index}`,
      weekday: index % 7
    }));
    const component = render(
      <OpeningTimesCard
        groupRecurringWeekdays
        openingHours={[{ ...mondayMorning, ...validity }, closure, ...weekly]}
      />
    );

    expect(component.getByText('24.12.2026')).toBeTruthy();
    expect(component.getAllByText('13:00')).toHaveLength(13);
    fireEvent.press(component.getByText('Weitere Termine'));
    expect(component.getAllByText('13:00')).toHaveLength(14);
    expect(component.getAllByText('24.12.2026')).toHaveLength(1);
  });

  describe('shared long-running date ranges', () => {
    const validity = { dateFrom: '2019-10-04', dateTo: '2030-12-31', useYear: true };

    beforeEach(() => {
      jest.useFakeTimers({ now: new Date(2026, 11, 7, 12) });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('hides the dates while preserving the weekday, times and description', () => {
      const component = render(
        <OpeningTimesCard
          groupRecurringWeekdays
          openingHours={[
            { ...mondayMorning, ...validity, description: 'Nur nach Vereinbarung' },
            { ...tuesdayMorning, ...validity }
          ]}
        />
      );

      expect(getHeaderTexts(component)).toEqual(['Montag', 'Dienstag']);
      expect(component.getByText('08:00')).toBeTruthy();
      expect(component.getByText('Nur nach Vereinbarung')).toBeTruthy();
      expect(component.queryAllByText('04.10.2019')).toHaveLength(0);
      expect(component.queryAllByText('bis 31.12.2030')).toHaveLength(0);
    });

    it('ignores undated description rows when checking the weekly date range', () => {
      const component = render(
        <OpeningTimesCard
          groupRecurringWeekdays
          openingHours={[
            {
              id: 'translated-hours',
              weekday: null,
              dateFrom: '',
              dateTo: '',
              timeFrom: '',
              timeTo: '',
              open: true,
              useYear: true,
              description: 'Montag bis Mittwoch: geschlossen'
            },
            { ...mondayMorning, ...validity },
            { ...tuesdayMorning, ...validity }
          ]}
        />
      );

      expect(component.getByText('Montag bis Mittwoch: geschlossen')).toBeTruthy();
      expect(getHeaderTexts(component)).toEqual(['Montag', 'Dienstag']);
      expect(component.queryAllByText('04.10.2019')).toHaveLength(0);
    });

    it('hides a shared long-running range for timed entries without weekdays', () => {
      const component = render(
        <OpeningTimesCard
          groupRecurringWeekdays
          openingHours={[
            { ...mondayMorning, ...validity, weekday: null },
            { ...tuesdayMorning, ...validity, weekday: '' }
          ]}
        />
      );

      expect(component.getByText('08:00')).toBeTruthy();
      expect(component.getByText('09:00')).toBeTruthy();
      expect(component.queryAllByText('04.10.2019')).toHaveLength(0);
    });

    it.each([{}, { timeTo: '18:00' }])(
      'keeps dates for an open weekday without a visible time',
      (times) => {
        const component = render(
          <OpeningTimesCard
            groupRecurringWeekdays
            openingHours={[{ ...validity, ...times, weekday: 'Montag', open: true }]}
          />
        );

        expect(component.getByText('04.10.2019')).toBeTruthy();
        expect(component.getByText('bis 31.12.2030')).toBeTruthy();
      }
    );

    it.each([
      ['future start', { dateFrom: '2027-01-01' }, {}],
      ['end within one year', { dateTo: '2027-12-06' }, {}],
      ['yearless dates', { useYear: false }, {}],
      ['different ranges', {}, { dateTo: '2031-12-31' }],
      ['special dates', {}, { dateFrom: '2026-12-24', dateTo: '2026-12-24' }]
    ])('keeps dates visible for %s', (_name, firstOverride, secondOverride) => {
      const component = render(
        <OpeningTimesCard
          groupRecurringWeekdays
          openingHours={[
            { ...mondayMorning, ...validity, ...firstOverride },
            { ...tuesdayMorning, ...validity, ...firstOverride, ...secondOverride }
          ]}
        />
      );

      const start = firstOverride.dateFrom ? '01.01.2027' : '04.10.2019';
      expect(component.getAllByText(start).length).toBeGreaterThan(0);
    });

    it('keeps dates when the weekday grouping setting is disabled', () => {
      const component = render(
        <OpeningTimesCard openingHours={[{ ...mondayMorning, ...validity }]} />
      );

      expect(component.getByText('04.10.2019')).toBeTruthy();
      expect(component.getByText('bis 31.12.2030')).toBeTruthy();
    });
  });

  it('keeps different weekdays visually separated', () => {
    const component = render(
      <OpeningTimesCard
        groupRecurringWeekdays
        openingHours={[mondayMorning, mondayAfternoon, tuesdayMorning]}
      />
    );

    expect(getHeaderTexts(component)).toEqual(['Montag', 'Dienstag']);
    expect(getDividerCount(component)).toBe(1);
  });

  it('keeps a single time window unchanged when grouping is enabled', () => {
    const grouped = render(
      <OpeningTimesCard groupRecurringWeekdays openingHours={[mondayMorning]} />
    );
    const ungrouped = render(<OpeningTimesCard openingHours={[mondayMorning]} />);

    expect(grouped.toJSON()).toEqual(ungrouped.toJSON());
  });

  it('does not group open and closed entries and keeps the closed state explicit', () => {
    const component = render(
      <OpeningTimesCard
        groupRecurringWeekdays
        openingHours={[mondayMorning, { id: 'closed-monday', open: false, weekday: 'Montag' }]}
      />
    );

    expect(getHeaderTexts(component)).toEqual(['Montag', 'Montag']);
    expect(component.getByText('geschlossen')).toBeTruthy();
    expect(getDividerCount(component)).toBe(1);
  });

  it('preserves special-opening dates and descriptions in their own section', () => {
    const component = render(
      <OpeningTimesCard
        groupRecurringWeekdays
        openingHours={[
          mondayMorning,
          {
            dateFrom: '2026-08-31',
            dateTo: '2026-08-31',
            description: 'Nur nach Vereinbarung',
            id: 'special-opening',
            open: true,
            timeFrom: '18:00',
            timeTo: '20:00',
            weekday: 'Montag'
          }
        ]}
      />
    );

    expect(getHeaderTexts(component)).toEqual(['Montag', 'Montag']);
    expect(component.getByText('31.08.2026')).toBeTruthy();
    expect(component.getByText('Nur nach Vereinbarung')).toBeTruthy();
  });

  it('merges a weekday across the load-more boundary without losing entries', () => {
    const component = render(
      <OpeningTimesCard
        groupRecurringWeekdays
        MAX_INITIAL_NUM_TO_RENDER={1}
        openingHours={[mondayMorning, mondayAfternoon, tuesdayMorning]}
      />
    );

    expect(getHeaderTexts(component)).toEqual(['Montag']);

    fireEvent.press(component.getByText('Weitere Termine'));

    expect(getHeaderTexts(component)).toEqual(['Montag']);
    expect(component.getByText('08:00')).toBeTruthy();
    expect(component.getByText('13:00')).toBeTruthy();

    fireEvent.press(component.getByText('Weitere Termine'));

    expect(getHeaderTexts(component)).toEqual(['Montag', 'Dienstag']);
    expect(component.getByText('09:00')).toBeTruthy();
    expect(component.queryByText('Weitere Termine')).toBeNull();
  });

  it('keeps grouping disabled for other OpeningTimesCard consumers by default', () => {
    const component = render(<OpeningTimesCard openingHours={[mondayMorning, mondayAfternoon]} />);

    expect(getHeaderTexts(component)).toEqual(['Montag', 'Montag']);
    expect(getDividerCount(component)).toBe(1);
  });

  it('renders the date before the start time with one clock suffix', () => {
    const component = render(
      <OpeningTimesCard
        inlineDateTime
        openingHours={[
          {
            dateFrom: '2026-09-01',
            open: true,
            timeFrom: '18:30 Uhr',
            useYear: true
          }
        ]}
      />
    );

    expect(component.getByText('01.09.2026 18:30 Uhr')).toBeTruthy();
  });

  it('keeps date ranges readable when no time is available', () => {
    const component = render(
      <OpeningTimesCard
        inlineDateTime
        openingHours={[
          {
            dateFrom: '2026-08-14',
            dateTo: '2026-09-18',
            open: true,
            useYear: true
          }
        ]}
      />
    );

    expect(component.getByText('14.08.2026 bis 18.09.2026')).toBeTruthy();
  });
});
