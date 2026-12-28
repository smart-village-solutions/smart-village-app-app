import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { InMemoryCache } from 'apollo-cache-inmemory';
import ApolloClient from 'apollo-client';
import { ApolloLink, Observable } from 'apollo-link';
import { useApolloClient, useQuery } from 'react-apollo';
import { Alert } from 'react-native';

import { texts } from '../../src/config/texts';
import { getSurveyAvailability, getSurveyResults } from '../../src/helpers/surveyHelper';
import { useAnswerSelection, useSurvey } from '../../src/hooks/surveyHooks';
import {
  DETAILED_SURVEY,
  DETAILED_SURVEY_WITH_SUBMISSIONS,
  SUBMIT_SURVEY,
  SUBMIT_SURVEY_RESPONSES,
  SUBMIT_LEGACY_VOTE_WITH_RETRY,
  SUBMIT_SURVEY_WITH_REVISION,
  SURVEY_VOTE_CAPABILITIES
} from '../../src/queries/survey';
import type { Survey } from '../../src/types';

jest.mock('../../src/config', () => require('../../src/config/texts'));
jest.mock('expo-crypto', () => ({
  randomUUID: jest.requireActual('crypto').randomUUID,
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async (_algorithm: string, value: string) =>
    jest.requireActual('crypto').createHash('sha256').update(value).digest('hex')
}));
jest.mock('expo-secure-store', () => {
  const values = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    })
  };
});
jest.mock('react-apollo', () => ({ useApolloClient: jest.fn(), useQuery: jest.fn() }));

const legacy: Survey = {
  id: 'legacy',
  date: null,
  questionTitle: { de: 'Ihre Auswahl' },
  responseOptions: ['A', 'B', 'C'].map((id) => ({ id, title: { de: id }, votesCount: 0 })),
  comments: []
};

const studio: Survey = {
  ...legacy,
  id: 'studio',
  submissionBased: true,
  status: 'ACTIVE',
  questionId: 'question',
  questions: [
    {
      id: 'question',
      type: 'SINGLE_CHOICE',
      description: null,
      options: ['A', 'B', 'C'].map((id) => ({ id, enablesFreeText: false }))
    }
  ]
};

const mutate = jest.fn();
const refetch = jest.fn();
const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

const mountVote = async (survey: Survey, capabilities = {}) => {
  const view = renderHook(() => useAnswerSelection(survey, false, refetch, capabilities));
  await act(async () => undefined);
  return view;
};

const lookUpVote = async (survey: Survey) => {
  const prefix = survey.submissionBased ? 'SVA_STUDIO_SURVEY_ANSWERS_' : 'SVA_SURVEY_ANSWERS_';
  return AsyncStorage.getItem(prefix + survey.id);
};

beforeEach(async () => {
  jest.clearAllMocks();
  mutate.mockReset();
  await AsyncStorage.clear();
  jest.mocked(useApolloClient).mockReturnValue({ mutate } as ReturnType<typeof useApolloClient>);
});

afterEach(() => jest.useRealTimers());

it('selects A, replaces it with B and restores the confirmed legacy choice on reopen', async () => {
  mutate.mockResolvedValue({ data: { votesForSurvey: { statusCode: 200 } } });
  const { result, unmount } = await mountVote(legacy);
  act(() => result.current.setSelection(['A']));
  await act(() => result.current.submitSelection());
  act(() => result.current.setSelection(['B']));
  await act(() => result.current.submitSelection());

  expect(mutate.mock.calls.map(([request]) => [request.mutation, request.variables])).toEqual([
    [SUBMIT_SURVEY_RESPONSES, { increaseId: ['A'], decreaseId: [] }],
    [SUBMIT_SURVEY_RESPONSES, { increaseId: ['B'], decreaseId: ['A'] }]
  ]);
  expect(await lookUpVote(legacy)).toBe('["B"]');
  expect(refetch).toHaveBeenCalledTimes(2);
  unmount();
  const reopened = await mountVote(legacy);
  expect(reopened.result.current.selection).toEqual(['B']);
  expect(reopened.result.current.previousSubmission).toEqual(['B']);
  expect(reopened.result.current.canSubmit).toBe(false);
});

it('applies only the changes in the legacy multi-select sequence across a restart', async () => {
  mutate.mockResolvedValue({ data: { votesForSurvey: { statusCode: 200 } } });
  const survey = { ...legacy, questionAllowMultipleResponses: true };

  for (const selection of [['A'], ['A', 'B'], ['A', 'B', 'C'], ['A', 'C'], ['C']]) {
    const { result, unmount } = await mountVote(survey);
    act(() => result.current.setSelection(selection));
    await act(() => result.current.submitSelection());
    expect(result.current.previousSubmission).toEqual(selection);
    unmount();
  }

  expect(mutate.mock.calls.map(([request]) => request.variables)).toEqual([
    { increaseId: ['A'], decreaseId: [] },
    { increaseId: ['B'], decreaseId: [] },
    { increaseId: ['C'], decreaseId: [] },
    { increaseId: [], decreaseId: ['B'] },
    { increaseId: [], decreaseId: ['A'] }
  ]);
});

it('restores an answer saved by a pre-multiselect app version', async () => {
  await AsyncStorage.setItem('SVA_SURVEY_ANSWERS_legacy', '"A"');
  const { result } = await mountVote(legacy);
  expect(result.current.previousSubmission).toEqual(['A']);
  expect(result.current.selection).toEqual(['A']);
  expect(result.current.canSubmit).toBe(false);
});

it('submits one Studio selection and prevents replacement from creating another participation', async () => {
  mutate.mockResolvedValue({ data: { submitSurvey: { success: true, accepted: true } } });
  const { result, unmount } = await mountVote(studio);
  act(() => result.current.setSelection(['A']));
  await act(() => result.current.submitSelection());

  expect(mutate).toHaveBeenCalledWith(
    expect.objectContaining({
      mutation: SUBMIT_SURVEY,
      variables: {
        input: {
          surveyId: 'studio',
          uuid: expect.any(String),
          answers: [{ questionId: 'question', selectedOptionIds: ['A'] }]
        }
      }
    })
  );
  expect(await lookUpVote(studio)).toBe('["A"]');
  expect(alert).toHaveBeenCalledWith(
    texts.survey.submitSuccess.header,
    texts.survey.submitSuccess.entry
  );
  unmount();

  const reopened = await mountVote(studio);
  act(() => reopened.result.current.setSelection(['B']));
  await act(() => reopened.result.current.submitSelection());
  expect(reopened.result.current.selection).toEqual(['A']);
  expect(reopened.result.current.showSubmit).toBe(false);
  expect(mutate).toHaveBeenCalledTimes(1);
});

it('sends the final Studio multi-select draft as one complete answer', async () => {
  const survey = {
    ...studio,
    questionAllowMultipleResponses: true,
    questions: studio.questions?.map((question) => ({ ...question, type: 'MULTIPLE_CHOICE' }))
  };
  mutate.mockResolvedValue({ data: { submitSurvey: { success: true, accepted: true } } });
  const { result } = await mountVote(survey);
  for (const selection of [['A'], ['A', 'B'], ['A', 'B', 'C'], ['A', 'C'], ['C']]) {
    act(() => result.current.setSelection(selection));
    expect(result.current.selection).toEqual(selection);
  }
  await act(() => result.current.submitSelection());
  expect(mutate.mock.calls[0][0].variables.input.answers).toEqual([
    { questionId: 'question', selectedOptionIds: ['C'] }
  ]);
  expect(mutate).toHaveBeenCalledTimes(1);
});

it.each([
  [legacy, { votesForSurvey: { statusCode: 403 } }],
  [studio, { submitSurvey: { success: false, accepted: false } }]
])('allows a new vote after a definitive server rejection ($id)', async (survey, data) => {
  mutate.mockResolvedValueOnce({ data });
  const { result } = await mountVote(survey);
  act(() => result.current.setSelection(['A']));
  await act(() => result.current.submitSelection());

  expect(result.current.previousSubmission).toEqual([]);
  expect(await lookUpVote(survey)).toBeNull();
  expect(refetch).not.toHaveBeenCalled();
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert).toHaveBeenCalledWith(
    texts.survey.errors.submissionTitle,
    texts.survey.errors.submissionBody
  );
  expect(result.current.canSelect).toBe(true);
  expect(result.current.canSubmit).toBe(true);
});

it.each([legacy, studio])(
  'handles timeout and restart using the correct contract ($id)',
  async (survey) => {
    jest.useFakeTimers();
    mutate.mockImplementationOnce(() => new Promise(() => undefined));
    const { result, unmount } = await mountVote(survey);
    act(() => result.current.setSelection(['A']));

    await act(async () => {
      const submission = result.current.submitSelection();
      await jest.advanceTimersByTimeAsync(15_000);
      await submission;
    });

    expect(await lookUpVote(survey)).toBeNull();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe(texts.survey.errors.submissionTitle);
    expect(refetch).not.toHaveBeenCalled();
    expect(mutate.mock.calls[0][0].context.fetchOptions.signal.aborted).toBe(true);
    unmount();

    const reopened = await mountVote(survey);
    expect(reopened.result.current.previousSubmission).toEqual([]);
    expect(reopened.result.current.canSelect).toBe(false);
    act(() => reopened.result.current.setSelection(['B']));
    mutate.mockResolvedValueOnce({ data: { submitSurvey: { success: true, accepted: true } } });
    await act(() => reopened.result.current.submitSelection());

    if (survey.submissionBased) {
      expect(mutate).toHaveBeenCalledTimes(2);
      expect(mutate.mock.calls[1][0].variables).toEqual(mutate.mock.calls[0][0].variables);
      expect(await lookUpVote(survey)).toBe('["A"]');
    } else {
      expect(mutate).toHaveBeenCalledTimes(1);
      expect(await lookUpVote(survey)).toBeNull();
    }
  }
);

it('prevents a double tap from starting two mutations', async () => {
  mutate.mockResolvedValue({ data: { votesForSurvey: { statusCode: 200 } } });
  const { result } = await mountVote(legacy);
  act(() => result.current.setSelection(['A']));
  await act(async () => {
    await Promise.all([result.current.submitSelection(), result.current.submitSelection()]);
  });
  expect(mutate).toHaveBeenCalledTimes(1);
});

it('waits for an in-flight vote before restoring a reopened screen', async () => {
  let reply: (value: unknown) => void = () => undefined;
  mutate.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        reply = resolve;
      })
  );
  const firstView = await mountVote(legacy);
  act(() => firstView.result.current.setSelection(['A']));

  let submission: Promise<void> | undefined;
  await act(async () => {
    submission = firstView.result.current.submitSelection();
  });
  firstView.unmount();

  const reopened = await mountVote(legacy);
  expect(reopened.result.current.canSelect).toBe(false);
  await act(async () => {
    reply({ data: { votesForSurvey: { statusCode: 200 } } });
    await submission;
  });
  expect(reopened.result.current.selection).toEqual(['A']);
  expect(reopened.result.current.canSelect).toBe(true);
});

it('blocks repeat legacy votes after a potentially partial server failure', async () => {
  mutate.mockResolvedValueOnce({ data: { votesForSurvey: { statusCode: 500 } } });
  const { result } = await mountVote(legacy);
  act(() => result.current.setSelection(['A']));
  await act(() => result.current.submitSelection());
  await act(() => result.current.submitSelection());
  expect(mutate).toHaveBeenCalledTimes(1);
  expect(await lookUpVote(legacy)).toBeNull();
  expect(alert).toHaveBeenCalledWith(
    texts.survey.errors.submissionTitle,
    texts.survey.errors.legacyUnconfirmed
  );
});

it('prevents selection and submission when an open legacy screen passes its end time', async () => {
  jest.useFakeTimers({ now: new Date('2026-12-10T12:59:00Z') });
  const survey = { ...legacy, date: { dateStart: null, dateEnd: '2026-12-10', timeEnd: '14:00' } };
  const { result } = await mountVote(survey);
  act(() => result.current.setSelection(['A']));
  jest.setSystemTime(new Date('2026-12-10T13:00:00Z'));
  act(() => result.current.setSelection(['B']));
  expect(result.current.selection).toEqual(['A']);
  await act(() => result.current.submitSelection());
  expect(mutate).not.toHaveBeenCalled();
});

it('rejects inactive and unsupported Studio shapes before sending', async () => {
  const question = studio.questions?.[0] as NonNullable<Survey['questions']>[number];
  for (const survey of [
    { ...studio, status: 'DRAFT' as const },
    { ...studio, questions: [question, { ...question, id: 'required-question' }] },
    { ...studio, questions: [{ ...question, type: 'SINGLE_CHOICE_WITH_TEXT' }] },
    { ...studio, responseOptions: studio.responseOptions?.slice(0, 1) ?? null }
  ]) {
    const { result, unmount } = await mountVote(survey);
    act(() => result.current.setSelection(['A']));
    await act(() => result.current.submitSelection());
    expect(result.current.canSelect).toBe(false);
    expect(result.current.showSubmit).toBe(false);
    unmount();
  }
  expect(mutate).not.toHaveBeenCalled();
  expect(alert).not.toHaveBeenCalled();
});

it.each([true, false])(
  'falls back to the legacy query only when submissionBased is absent (%s)',
  (olderSchema) => {
    const legacyRefetch = jest.fn().mockResolvedValue(undefined);
    const error = {
      graphQLErrors: [
        {
          extensions: { code: 'undefinedField', typeName: 'SurveyPoll', fieldName: 'results' }
        },
        ...(olderSchema
          ? [
              {
                extensions: {
                  code: 'undefinedField',
                  typeName: 'SurveyPoll',
                  fieldName: 'submissionBased'
                }
              }
            ]
          : [])
      ]
    };
    jest.mocked(useQuery).mockImplementation((query) => {
      if (query === DETAILED_SURVEY_WITH_SUBMISSIONS) {
        return { loading: false, error, refetch } as unknown as ReturnType<typeof useQuery>;
      }
      return { data: { surveys: [legacy] }, refetch: legacyRefetch } as ReturnType<typeof useQuery>;
    });

    const { result } = renderHook(() => useSurvey(legacy.id));
    expect(useQuery).toHaveBeenCalledWith(
      DETAILED_SURVEY,
      expect.objectContaining({ skip: !olderSchema })
    );
    expect(result.current.survey).toEqual(olderSchema ? legacy : undefined);
  }
);

it('retains the already classified survey if a refresh fails', () => {
  jest.mocked(useQuery).mockImplementation((query) => {
    const current = query === DETAILED_SURVEY_WITH_SUBMISSIONS;
    return {
      data: current ? { surveys: [studio] } : undefined,
      error: current ? { graphQLErrors: [], networkError: new Error() } : undefined,
      refetch
    } as unknown as ReturnType<typeof useQuery>;
  });

  const { result } = renderHook(() => useSurvey(studio.id));
  expect(result.current.survey).toEqual(studio);
  expect(useQuery).toHaveBeenCalledWith(DETAILED_SURVEY, expect.objectContaining({ skip: true }));
});

it.each(['"A"', '["A"]'])(
  'does not subtract or duplicate an old-build Studio participation (%s)',
  async (saved) => {
    await AsyncStorage.setItem('SVA_SURVEY_ANSWERS_studio', saved);
    const capabilities = { studioRevision: true, legacyRetry: true };
    const oldServerParticipations = new Map([['legacy-session', ['A']]]);
    mutate.mockImplementation(({ variables }) => {
      oldServerParticipations.set(
        variables.input.uuid,
        variables.input.answers[0].selectedOptionIds
      );
      return Promise.resolve({ data: { submitSurvey: { success: true, accepted: true } } });
    });

    for (let reopen = 0; reopen < 2; reopen += 1) {
      const view = await mountVote(studio, capabilities);
      expect(view.result.current.previousSubmission).toEqual(['A']);
      expect(view.result.current.showSubmit).toBe(false);
      act(() => view.result.current.setSelection(['B']));
      await act(() => view.result.current.submitSelection());
      view.unmount();
    }
    expect(mutate).not.toHaveBeenCalled();
    expect([...oldServerParticipations.values()]).toEqual([['A']]);
  }
);

it('blocks an upgrade with an unresolved pre-revision legacy request', async () => {
  await AsyncStorage.setItem('SVA_SURVEY_ANSWERS_studio_PENDING', '{"selection":["A"]}');
  const { result } = await mountVote(studio, { studioRevision: true, legacyRetry: true });
  act(() => result.current.setSelection(['B']));
  await act(() => result.current.submitSelection());
  expect(result.current.showSubmit).toBe(false);
  expect(result.current.previousSubmission).toEqual([]);
  expect(mutate).not.toHaveBeenCalled();
});

const revisionResponse = (
  selection: string[],
  answerRevision: string,
  results?: Survey['results']
) => ({
  data: {
    submitSurvey: {
      success: true,
      accepted: true,
      selectedOptionIds: selection,
      answerRevision,
      errors: [],
      survey: { results }
    }
  }
});

it('changes a Studio answer after restart and stores the server selection and revision', async () => {
  const capabilities = { studioRevision: true };
  mutate
    .mockResolvedValueOnce(revisionResponse(['A'], '501'))
    .mockRejectedValueOnce(new Error('timeout'))
    .mockResolvedValueOnce(revisionResponse(['C'], '503'))
    .mockResolvedValueOnce(revisionResponse(['A'], '504'));

  const first = await mountVote(studio, capabilities);
  act(() => first.result.current.setSelection(['A']));
  await act(() => first.result.current.submitSelection());
  first.unmount();

  const edit = await mountVote(studio, capabilities);
  act(() => edit.result.current.setSelection(['B']));
  await act(() => edit.result.current.submitSelection());
  expect(edit.result.current.previousSubmission).toEqual(['A']);
  edit.unmount();

  const ended = await mountVote({ ...studio, status: 'ENDED' }, capabilities);
  expect(ended.result.current.canSelect).toBe(false);
  expect(ended.result.current.canSubmit).toBe(true);
  await act(() => ended.result.current.submitSelection());
  expect(ended.result.current.previousSubmission).toEqual(['C']);
  ended.unmount();

  const reopened = await mountVote(studio, capabilities);
  act(() => reopened.result.current.setSelection(['A']));
  await act(() => reopened.result.current.submitSelection());

  const requests = mutate.mock.calls.map(([request]) => {
    expect(request.mutation).toBe(SUBMIT_SURVEY_WITH_REVISION);
    return request.variables.input;
  });
  const [create, change, retry, next] = requests;
  expect(create.expectedAnswerRevision).toBe('0');
  expect(change.expectedAnswerRevision).toBe('501');
  expect(retry).toEqual(change);
  expect(next.expectedAnswerRevision).toBe('503');
  expect(new Set(requests.map(({ uuid }) => uuid)).size).toBe(1);
  expect(new Set(requests.map(({ requestId }) => requestId)).size).toBe(3);
  expect((await AsyncStorage.getAllKeys()).length).toBeGreaterThan(0);
  expect(
    JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()))
  ).not.toContain(create.uuid);
});

it('uses a returned conflict receipt without claiming that the edit succeeded', async () => {
  const capabilities = { studioRevision: true };
  mutate.mockResolvedValueOnce(revisionResponse(['A'], '501')).mockResolvedValueOnce({
    data: {
      submitSurvey: {
        success: false,
        accepted: false,
        selectedOptionIds: ['C'],
        answerRevision: '502',
        errors: [{ code: 'ANSWER_CONFLICT' }]
      }
    }
  });
  const view = await mountVote(studio, capabilities);
  act(() => view.result.current.setSelection(['A']));
  await act(() => view.result.current.submitSelection());
  alert.mockClear();
  act(() => view.result.current.setSelection(['B']));
  await act(() => view.result.current.submitSelection());
  expect(view.result.current.previousSubmission).toEqual(['C']);
  expect(view.result.current.selection).toEqual(['C']);
  expect(alert).toHaveBeenCalledWith(
    texts.survey.errors.submissionTitle,
    texts.survey.errors.answerConflict
  );
});

it('replays the exact Legacy delta with its original request id after restart', async () => {
  await AsyncStorage.setItem('SVA_SURVEY_ANSWERS_legacy', '["A"]');
  mutate.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({
    data: { votesForSurvey: { statusCode: 200 } }
  });
  const capabilities = { legacyRetry: true };
  const first = await mountVote(legacy, capabilities);
  act(() => first.result.current.setSelection(['B']));
  await act(() => first.result.current.submitSelection());
  expect(first.result.current.previousSubmission).toEqual(['A']);
  first.unmount();
  const after = await mountVote({ ...legacy, status: 'ENDED' }, capabilities);
  await act(() => after.result.current.submitSelection());
  expect(after.result.current.previousSubmission).toEqual(['B']);
  expect(mutate.mock.calls[0][0].mutation).toBe(SUBMIT_LEGACY_VOTE_WITH_RETRY);
  expect(mutate.mock.calls[1][0].variables).toEqual({
    requestId: expect.any(String),
    decreaseId: ['A'],
    increaseId: ['B']
  });
  expect(mutate.mock.calls[1][0].variables).toEqual(mutate.mock.calls[0][0].variables);
});

it('keeps post-submission results after reopen and respects current visibility', async () => {
  const results = {
    questions: [{ questionId: 'question', optionResults: [{ optionId: 'A', votes: 4 }] }]
  };
  const survey = {
    ...studio,
    payload: { showResultsInApp: true, resultVisibility: 'AFTER_SUBMISSION' }
  };
  mutate.mockResolvedValueOnce(revisionResponse(['A'], '501', results));
  const first = await mountVote(survey, { studioRevision: true });
  act(() => first.result.current.setSelection(['A']));
  await act(() => first.result.current.submitSelection());
  first.unmount();
  const reopened = await mountVote(survey, { studioRevision: true });
  const receiptResults = reopened.result.current.receiptResults;
  expect(getSurveyResults(survey, receiptResults)?.[0].votesCount).toBe(4);
  expect(
    getSurveyResults(
      { ...survey, payload: { ...survey.payload, resultVisibility: 'NONE' } },
      receiptResults
    )
  ).toBeUndefined();
});

it('checks the exact server input, response and Legacy argument before enabling the new operations', () => {
  const fields = (...names: string[]) => names.map((name) => ({ name }));
  jest.mocked(useQuery).mockImplementation(
    (query) =>
      ({
        data:
          query === SURVEY_VOTE_CAPABILITIES
            ? {
                input: { inputFields: fields('expectedAnswerRevision', 'requestId') },
                payload: { fields: fields('answerRevision', 'selectedOptionIds') },
                __schema: {
                  mutationType: { fields: [{ name: 'votesForSurvey', args: fields('requestId') }] }
                }
              }
            : { surveys: [studio] },
        refetch
      } as ReturnType<typeof useQuery>)
  );
  const { result } = renderHook(() => useSurvey(studio.id));
  expect(result.current.capabilities).toMatchObject({
    legacyRetry: true,
    studioRevision: true,
    loading: false
  });
});

it.each([studio, legacy])(
  'keeps accepted $id votes out of the persistable Apollo cache',
  async (survey) => {
    const cache = new InMemoryCache();
    const before = JSON.stringify(cache.extract());
    const send = jest.fn(({ variables }) =>
      survey.submissionBased
        ? {
            data: {
              submitSurvey: {
                __typename: 'SurveySubmissionPayload',
                ...revisionResponse(variables.input.answers[0].selectedOptionIds, '501').data
                  .submitSurvey,
                survey: { __typename: 'SurveyPoll', results: null }
              }
            }
          }
        : { data: { votesForSurvey: { __typename: 'Status', statusCode: 200 } } }
    );
    const client = new ApolloClient({
      cache,
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            observer.next(send(operation));
            observer.complete();
          })
      )
    });
    jest.mocked(useApolloClient).mockReturnValue(client);

    const { result } = await mountVote(survey, { studioRevision: true, legacyRetry: true });
    act(() => result.current.setSelection(['A']));
    await act(() => result.current.submitSelection());

    expect(send).toHaveBeenCalledTimes(1);
    expect(result.current.previousSubmission).toEqual(['A']);
    expect(JSON.stringify(cache.extract())).toBe(before);
  }
);

it('waits for a successful schema check and retries it on refresh', async () => {
  const refetchDetail = jest.fn().mockResolvedValue(undefined);
  const refetchCapabilities = jest.fn().mockResolvedValue(undefined);
  let failed = true;
  jest.mocked(useQuery).mockImplementation((query) => {
    const response =
      query === SURVEY_VOTE_CAPABILITIES
        ? {
            error: failed ? { networkError: new Error('offline') } : undefined,
            data: failed
              ? undefined
              : {
                  __schema: { mutationType: { fields: [{ name: 'votesForSurvey', args: [] }] } }
                },
            refetch: refetchCapabilities
          }
        : { data: { surveys: [studio] }, refetch: refetchDetail };
    return response as unknown as ReturnType<typeof useQuery>;
  });

  const view = renderHook(() => {
    const { capabilities, refetch: refresh } = useSurvey(studio.id);
    return { ...useAnswerSelection(studio, false, refresh, capabilities), refresh };
  });
  await act(async () => undefined);
  act(() => view.result.current.setSelection(['A']));
  await act(() => view.result.current.submitSelection());
  expect(view.result.current.canSelect).toBe(false);
  expect(mutate).not.toHaveBeenCalled();

  await act(() => view.result.current.refresh());
  expect(refetchDetail).toHaveBeenCalledTimes(1);
  expect(refetchCapabilities).toHaveBeenCalledTimes(1);
  failed = false;
  await act(async () => view.rerender(undefined));

  expect(view.result.current.canSelect).toBe(true);
  mutate.mockResolvedValueOnce({ data: { submitSurvey: { success: true, accepted: true } } });
  act(() => view.result.current.setSelection(['A']));
  await act(() => view.result.current.submitSelection());
  expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ mutation: SUBMIT_SURVEY }));
});

it('keeps Studio voting open until the exact deadline including seconds', () => {
  const survey: Survey = {
    ...studio,
    status: 'ACTIVE',
    date: { dateStart: null, dateEnd: '2026-12-10', timeEnd: '18:30' },
    payload: { startAt: '2026-12-10T18:00:15+01:00', endAt: '2026-12-10T18:30:45+01:00' }
  };
  expect(getSurveyAvailability(survey, new Date('2026-12-10T17:00:14Z'))).toBe('inactive');
  expect(getSurveyAvailability(survey, new Date('2026-12-10T17:30:45Z'))).toBe('ongoing');
  expect(getSurveyAvailability(survey, new Date('2026-12-10T17:30:46Z'))).toBe('ended');
});
