import { File } from 'expo-file-system';
import { QueryClient } from 'react-query';

import { SUE_STATUS_SOURCE } from '../../../src/config';
import { addToStore, fetchSueEndpoints, readFromStore } from '../../../src/helpers';
import { myRequests, postRequests } from '../../../src/queries/SUE/requests';
import { requestsWithServiceRequestId } from '../../../src/queries/SUE/requestsWithServiceRequestId';

jest.mock('../../../src/helpers', () => ({
  ...jest.requireActual('../../../src/helpers/sueHelper'),
  addToStore: jest.fn(),
  fetchSueEndpoints: jest.fn(),
  readFromStore: jest.fn()
}));

const storedReport = (overrides = {}) => ({
  serviceRequestId: 123,
  status: 'Unbearbeitet',
  title: 'Testmeldung',
  ...overrides
});

const persistedReports = () => JSON.parse((addToStore as jest.Mock).mock.calls.at(-1)[1] as string);

it.each([204, 503])('rejects a report detail lookup with HTTP %s', async (status) => {
  (fetchSueEndpoints as jest.Mock).mockResolvedValue({
    sueRequestsUrlWithServiceId: 'https://example.test/sue/requests/123'
  });
  const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response(null, { status }));

  try {
    await expect(requestsWithServiceRequestId(123)).rejects.toThrow(`HTTP ${status}`);
  } finally {
    fetchSpy.mockRestore();
  }
});

it('keeps cached public details on a 503 and replaces them with null on a 404', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const key = ['requestsWithServiceRequestId', 123];
  const lookup = () => client.fetchQuery(key, () => requestsWithServiceRequestId(123));
  jest.mocked(fetchSueEndpoints).mockResolvedValue({
    sueRequestsUrlWithServiceId: 'https://example.test/sue/requests/123'
  } as Awaited<ReturnType<typeof fetchSueEndpoints>>);
  const fetchSpy = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(new Response('{"service_request_id":123,"title":"Testmeldung"}'))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  const logger = jest.spyOn(console, 'error').mockImplementation(() => {});

  try {
    const publicReport = await lookup();
    await expect(lookup()).rejects.toThrow('HTTP 503');
    expect(client.getQueryData(key)).toBe(publicReport);
    await expect(lookup()).resolves.toBeNull();
    expect(client.getQueryData(key)).toBeNull();
  } finally {
    client.clear();
    fetchSpy.mockRestore();
    logger.mockRestore();
  }
});

describe('SUE myRequests status handling', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    (fetchSueEndpoints as jest.Mock).mockResolvedValue({
      sueRequestsUrlWithServiceId: 'https://example.test/sue/requests/123'
    });
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}'));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps the legacy internal status visible by default', async () => {
    (readFromStore as jest.Mock).mockResolvedValue(JSON.stringify([storedReport()]));

    const [report] = await myRequests();

    expect(report.status).toBe('Unbearbeitet');
    expect(persistedReports()[0]).toMatchObject({
      lastStatusCheck: 1_000_000,
      status: 'Unbearbeitet',
      statusSource: SUE_STATUS_SOURCE.INTERNAL
    });
  });

  it('hides a legacy internal status when explicitly disabled', async () => {
    (readFromStore as jest.Mock).mockResolvedValue(JSON.stringify([storedReport()]));

    const [report] = await myRequests({ showInternalPendingStatus: false });

    expect(report.status).toBeUndefined();
    expect(persistedReports()[0].status).toBe('Unbearbeitet');
  });

  it('always exposes and persists a status supplied by the API', async () => {
    (readFromStore as jest.Mock).mockResolvedValue(JSON.stringify([storedReport()]));
    fetchSpy.mockResolvedValue(new Response('{"status":"TICKET_STATUS_IN_PROCESS"}'));

    const [report] = await myRequests({ showInternalPendingStatus: false });

    expect(report.status).toBe('TICKET_STATUS_IN_PROCESS');
    expect(persistedReports()[0]).toMatchObject({
      status: 'TICKET_STATUS_IN_PROCESS',
      statusSource: SUE_STATUS_SOURCE.API
    });
  });

  it('promotes a same-text API status to API provenance', async () => {
    (readFromStore as jest.Mock).mockResolvedValue(JSON.stringify([storedReport()]));
    fetchSpy.mockResolvedValue(new Response('{"status":"Unbearbeitet"}'));

    const [report] = await myRequests({ showInternalPendingStatus: false });

    expect(report.status).toBe('Unbearbeitet');
    expect(persistedReports()[0].statusSource).toBe(SUE_STATUS_SOURCE.API);
  });

  it('does not treat numeric API errors as workflow statuses or successful checks', async () => {
    (readFromStore as jest.Mock).mockResolvedValue(JSON.stringify([storedReport()]));
    fetchSpy.mockResolvedValue(new Response('{"status":404}'));

    await myRequests({ showInternalPendingStatus: false });

    expect(persistedReports()[0]).not.toHaveProperty('lastStatusCheck');
    expect(persistedReports()[0].status).toBe('Unbearbeitet');
  });

  it.each([
    { label: 'an empty response', body: '', status: 200 },
    { label: 'no content', body: null, status: 204 },
    { label: 'an empty HTTP error', body: '', status: 404 },
    { label: 'truncated JSON', body: '{"status":', status: 200 },
    { label: 'an HTTP error with a status payload', body: '{"status":"new"}', status: 503 }
  ])('keeps the previous status without a console error on $label', async ({ body, status }) => {
    (readFromStore as jest.Mock).mockResolvedValue(
      JSON.stringify([
        storedReport({ status: 'TICKET_STATUS_IN_PROCESS', statusSource: SUE_STATUS_SOURCE.API }),
        storedReport({ serviceRequestId: 456 })
      ])
    );
    fetchSpy
      .mockResolvedValueOnce(new Response(body, { status }))
      .mockResolvedValueOnce(new Response('{"status":"TICKET_STATUS_IN_PROCESS"}'));
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    const reports = await myRequests();

    expect(reports.map((report) => report.status)).toEqual([
      'TICKET_STATUS_IN_PROCESS',
      'TICKET_STATUS_IN_PROCESS'
    ]);
    expect(persistedReports()[0]).not.toHaveProperty('lastStatusCheck');
    expect(persistedReports()[1].lastStatusCheck).toBe(1_000_000);
    expect(consoleError).not.toHaveBeenCalled();
  });
});

it('uploads SUE images as byte-backed multipart files', async () => {
  (fetchSueEndpoints as jest.Mock).mockResolvedValue({
    apiKey: 'test-key',
    suePostRequest: 'https://example.test/sue'
  });
  const appendSpy = jest.spyOn(FormData.prototype, 'append').mockImplementation(() => {});
  const bytesSpy = jest.spyOn(File.prototype, 'bytes').mockResolvedValue(new Uint8Array([1, 2]));
  const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
    json: async () => ({ service_request_id: '123' })
  } as Response);

  try {
    await postRequests({
      images: JSON.stringify([
        { uri: 'file:///report.jpg', imageName: 'report.jpg', mimeType: 'image/jpeg' }
      ]),
      title: 'Report'
    });

    const attachment = appendSpy.mock.calls.find(([name]) => name === 'media_file_1')?.[1];
    expect(attachment).toEqual({
      name: 'report.jpg',
      type: 'image/jpeg',
      bytes: expect.any(Function)
    });
    expect(await attachment.bytes()).toEqual(new Uint8Array([1, 2]));
    expect(bytesSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://example.test/sue',
      expect.objectContaining({
        headers: { accept: 'application/json', api_key: 'test-key' },
        body: expect.any(FormData)
      })
    );
  } finally {
    jest.restoreAllMocks();
  }
});
