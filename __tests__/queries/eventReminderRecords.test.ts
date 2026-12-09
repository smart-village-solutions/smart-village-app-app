import { print } from 'graphql';

import {
  fetchEventCategorySnapshot,
  fetchEventReminderCategories,
  fetchEventReminderRecords
} from '../../src/queries/eventReminderRecords';
import { ReactQueryClient } from '../../src/ReactQueryClient';
import { GET_CATEGORIES_FILTER } from '../../src/queries/categories';

jest.mock('../../src/ReactQueryClient', () => ({ ReactQueryClient: jest.fn() }));

const event = (id: string) => ({ id, title: `Termin ${id}`, dates: [] });

describe('category reminder source', () => {
  const request = jest.fn();

  beforeEach(() => {
    request.mockReset();
    jest.mocked(ReactQueryClient).mockResolvedValue({ request });
  });

  it('uses the event_record tag for the available category catalog', async () => {
    request.mockResolvedValue({
      categories: [{ id: 12, name: 'Kultur', tagList: 'news_item, event_record' }, null]
    });

    expect(await fetchEventReminderCategories()).toEqual([{ id: '12', name: 'Kultur' }]);
    expect(request).toHaveBeenCalledWith(GET_CATEGORIES_FILTER, { tagList: ['event_record'] });
  });

  it('continues after a short page and completes only at an empty page', async () => {
    request
      .mockResolvedValueOnce({ eventRecords: [event('1'), event('2')] })
      .mockResolvedValueOnce({ eventRecords: [event('3')] })
      .mockResolvedValueOnce({ eventRecords: [] });

    expect((await fetchEventCategorySnapshot('category')).records.map(({ id }) => id)).toEqual([
      '1',
      '2',
      '3'
    ]);
    const query = print(request.mock.calls[0][0]);
    expect(query).toContain('$order: EventRecordsOrder!');
    expect(query).toContain('order: $order');
    expect(request.mock.calls.map(([, variables]) => variables)).toEqual([
      { categoryId: 'category', limit: 50, skip: 0, order: 'id_ASC' },
      { categoryId: 'category', limit: 50, skip: 2, order: 'id_ASC' },
      { categoryId: 'category', limit: 50, skip: 3, order: 'id_ASC' }
    ]);
  });

  it('fails the snapshot if a later page is missing or repeats the previous page', async () => {
    request.mockResolvedValueOnce({ eventRecords: [event('1')] }).mockResolvedValueOnce({});
    await expect(fetchEventCategorySnapshot('category')).rejects.toThrow('Incomplete');
    request.mockResolvedValue({ eventRecords: [event('1')] });
    await expect(fetchEventCategorySnapshot('category')).rejects.toThrow('repeated');
  });

  it('reads a category with more than 100 pages through its final empty page', async () => {
    const events = Array.from({ length: 5_001 }, (_, index) => event(String(index + 1)));
    request.mockImplementation(async (_query: unknown, { limit, skip }) => ({
      eventRecords: events.slice(skip, skip + limit)
    }));

    expect((await fetchEventCategorySnapshot('category')).records).toEqual(events);
    expect(request).toHaveBeenCalledTimes(102);
  });

  it('bounds event detail lookups to one batch at a time and keeps successful results', async () => {
    let running = 0;
    let peak = 0;
    request.mockImplementation(async (_query: unknown, { id }: { id: string }) => {
      running += 1;
      peak = Math.max(peak, running);
      await Promise.resolve();
      running -= 1;
      if (id === '3') throw new Error('request failed');
      return { eventRecord: event(id) };
    });

    const records = await fetchEventReminderRecords(['1', '2', '3', '4', '5', '6', '7']);
    expect(peak).toBe(5);
    expect(records.map(({ id }) => id)).toEqual(['1', '2', '4', '5', '6', '7']);
  });
});
