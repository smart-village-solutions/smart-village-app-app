import { randomUUID } from 'expo-crypto';
import { SetStateAction, useCallback, useEffect, useState } from 'react';
import { useApolloClient, useQuery } from 'react-apollo';
import { Alert } from 'react-native';

import { texts } from '../config';
import { addToStore, readFromStore, removeFromStore } from '../helpers/storageHelper';
import { getSupportedStudioQuestionId, getSurveyAvailability } from '../helpers/surveyHelper';
import {
  DETAILED_SURVEY,
  DETAILED_SURVEY_WITH_SUBMISSIONS,
  SUBMIT_SURVEY,
  SUBMIT_SURVEY_RESPONSES
} from '../queries/survey';
import type { Survey } from '../types';

// TODO: implement properly
export const useSurveyLanguages = (isMultilingual?: boolean) =>
  (isMultilingual ? ['de', 'pl'] : ['de']) as ('de' | 'pl')[];

export const useSurvey = (id?: string) => {
  const options = { fetchPolicy: 'cache-and-network' as const, variables: { id }, skip: !id };
  const current = useQuery<{ surveys: Survey[] }>(DETAILED_SURVEY_WITH_SUBMISSIONS, options);
  const errors = current.error?.graphQLErrors ?? [];

  // GraphQL-Ruby rejects the entire document if the legacy schema has no submission model.
  const legacyOnly =
    !current.loading &&
    errors.length > 0 &&
    errors.every(({ extensions }) => extensions?.code === 'undefinedField') &&
    errors.some(
      ({ extensions }) =>
        extensions?.typeName === 'SurveyPoll' && extensions?.fieldName === 'submissionBased'
    );
  const legacy = useQuery<{ surveys: Survey[] }>(DETAILED_SURVEY, {
    ...options,
    skip: !id || !legacyOnly
  });

  const { data, refetch } = legacyOnly ? legacy : current;
  const refresh = useCallback(() => refetch().catch(() => undefined), [refetch]);

  const survey = data?.surveys?.find((item) => item?.id === id);

  return {
    refetch: refresh,
    survey: legacyOnly || typeof survey?.submissionBased === 'boolean' ? survey : undefined
  };
};

const SURVEY_ANSWERS_STORAGE_PREFIX = 'SVA_SURVEY_ANSWERS_';
const STUDIO_ANSWERS_STORAGE_PREFIX = 'SVA_STUDIO_SURVEY_ANSWERS_';
const VOTE_TIMEOUT_MS = 15_000;
const sendingVotes = new Map<string, Promise<void>>();

type Vote = {
  selection: string[];
  studio?: { uuid: string; questionId: string };
};

type Participation = {
  confirmed: string[];
  pending?: Vote;
};

const emptySelection: string[] = [];

const sameSelection = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

const readParticipation = async (storageKey: string): Promise<Participation> => {
  const stored = await readFromStore(storageKey);
  // Older app versions stored a single option as a string.
  const confirmed = typeof stored === 'string' ? [stored] : stored ?? emptySelection;
  const pending: Vote | null = await readFromStore(storageKey + '_PENDING');
  return {
    confirmed,
    pending: pending && !sameSelection(pending.selection, confirmed) ? pending : undefined
  };
};

const sendVote = async (
  client: ReturnType<typeof useApolloClient>,
  surveyId: string,
  vote: Vote,
  confirmed: string[]
) => {
  const { selection, studio } = vote;
  const controller = new AbortController();
  const context = { fetchOptions: { signal: controller.signal } };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error('Survey vote timed out'));
      }, VOTE_TIMEOUT_MS);
    });
    const mutation = studio
      ? client.mutate({
          mutation: SUBMIT_SURVEY,
          context,
          variables: {
            input: {
              surveyId,
              uuid: studio.uuid,
              answers: [{ questionId: studio.questionId, selectedOptionIds: selection }]
            }
          }
        })
      : client.mutate({
          mutation: SUBMIT_SURVEY_RESPONSES,
          context,
          variables: {
            increaseId: selection.filter((id) => !confirmed.includes(id)),
            decreaseId: confirmed.filter((id) => !selection.includes(id))
          }
        });
    const { data, errors } = await Promise.race([mutation, timeout]);

    if (errors?.length) return 'unconfirmed';
    if (studio) {
      const result = data?.submitSurvey;
      if (result?.success === true && result?.accepted === true) return 'accepted';
      if (result?.success === false && result?.accepted === false) return 'rejected';
    } else {
      if (data?.votesForSurvey?.statusCode === 200) return 'accepted';
      if (data?.votesForSurvey?.statusCode === 403) return 'rejected';
    }
    return 'unconfirmed';
  } catch {
    return 'unconfirmed';
  } finally {
    clearTimeout(timer);
  }
};

const pendingCanBeRetried = (vote: Vote, questionId?: string) =>
  !!questionId && vote.studio?.questionId === questionId;

const persistVoteResult = async (
  storageKey: string,
  vote: Vote,
  stored: Participation,
  outcome: Awaited<ReturnType<typeof sendVote>>
): Promise<{ accepted: boolean; participation: Participation }> => {
  const pendingKey = storageKey + '_PENDING';
  try {
    if (outcome === 'accepted') {
      await addToStore(storageKey, vote.selection);
      await removeFromStore(pendingKey).catch(() => undefined);
      return { accepted: true, participation: { confirmed: vote.selection } };
    }
    if (outcome === 'rejected' && !stored.pending) {
      await removeFromStore(pendingKey);
      return { accepted: false, participation: stored };
    }
  } catch {
    // The pending request remains recoverable if local confirmation or cleanup fails.
  }
  return { accepted: false, participation: { confirmed: stored.confirmed, pending: vote } };
};

type VoteError = 'retry' | 'legacyUnconfirmed' | 'closed';

const showVoteError = (reason: VoteError) =>
  Alert.alert(
    texts.survey.errors.submissionTitle,
    {
      retry: texts.survey.errors.submissionBody,
      legacyUnconfirmed: texts.survey.errors.legacyUnconfirmed,
      closed: texts.survey.errors.closed
    }[reason]
  );

const isValidSelection = (survey: Survey, selection: string[]) =>
  selection.length > 0 &&
  (!!survey.questionAllowMultipleResponses || selection.length === 1) &&
  selection.every((id) => survey.responseOptions?.some((option) => option.id === id));

const getVoteControls = (
  survey: Survey,
  participation: Participation | undefined,
  selection: string[],
  questionId: string | undefined,
  disabled: boolean
) => {
  const { confirmed = emptySelection, pending } = participation ?? {};
  const showSubmit = survey.submissionBased ? !!questionId && !confirmed.length : true;
  const canInteract = showSubmit && !disabled && !!participation;
  const canSelect = canInteract && !pending;
  const canSubmit =
    canInteract &&
    isValidSelection(survey, selection) &&
    (pending ? pendingCanBeRetried(pending, questionId) : !sameSelection(selection, confirmed));

  return { canSelect, canSubmit, showSubmit };
};

type VoteUpdate = {
  participation: Participation;
  selection?: string[];
  accepted?: boolean;
  error?: VoteError;
};

const sendTrackedVote = async (
  client: ReturnType<typeof useApolloClient>,
  survey: Survey,
  storageKey: string,
  stored: Participation,
  selection: string[],
  questionId?: string
): Promise<VoteUpdate> => {
  const vote = stored.pending ?? {
    selection,
    studio: questionId ? { questionId, uuid: randomUUID() } : undefined
  };
  const pendingKey = storageKey + '_PENDING';
  // Save the request before sending. A retry of a Studio UUID must have the same answers.
  if (!stored.pending) await addToStore(pendingKey, vote);
  if (getSurveyAvailability(survey) !== 'ongoing') {
    if (!stored.pending) await removeFromStore(pendingKey);
    return { participation: stored, error: 'closed' };
  }

  const outcome = await sendVote(client, survey.id, vote, stored.confirmed);
  const result = await persistVoteResult(storageKey, vote, stored, outcome);
  if (result.accepted) return result;

  const legacyUnconfirmed = !survey.submissionBased && !!result.participation.pending;
  return { ...result, error: legacyUnconfirmed ? 'legacyUnconfirmed' : 'retry' };
};

const submitTrackedVote = async (
  client: ReturnType<typeof useApolloClient>,
  survey: Survey,
  storageKey: string,
  selection: string[],
  questionId?: string
): Promise<VoteUpdate> => {
  const stored = await readParticipation(storageKey);
  const { confirmed, pending } = stored;

  if (pending && !pendingCanBeRetried(pending, questionId)) {
    return { participation: stored, error: survey.submissionBased ? 'retry' : 'legacyUnconfirmed' };
  }
  if ((survey.submissionBased && confirmed.length) || sameSelection(selection, confirmed)) {
    return { participation: stored, selection: confirmed };
  }
  if (pending && !sameSelection(pending.selection, selection)) {
    return { participation: stored, selection: pending.selection, error: 'retry' };
  }

  return sendTrackedVote(client, survey, storageKey, stored, selection, questionId);
};

export const useAnswerSelection = (survey: Survey, archived: boolean, refetch: () => void) => {
  const client = useApolloClient();
  const storageKey =
    (survey.submissionBased ? STUDIO_ANSWERS_STORAGE_PREFIX : SURVEY_ANSWERS_STORAGE_PREFIX) +
    survey.id;
  const [selection, setSelection] = useState<string[]>(emptySelection);
  const [participation, setParticipation] = useState<Participation>();
  const [submitting, setSubmitting] = useState(false);

  const questionId = getSupportedStudioQuestionId(survey);
  const closed = archived || getSurveyAvailability(survey) !== 'ongoing';
  const { canSelect, canSubmit, showSubmit } = getVoteControls(
    survey,
    participation,
    selection,
    questionId,
    closed || submitting
  );

  useEffect(() => {
    let active = true;
    Promise.resolve(sendingVotes.get(storageKey))
      .then(() => readParticipation(storageKey))
      .then((stored) => {
        if (!active) return;
        setParticipation(stored);
        setSelection(stored.pending?.studio ? stored.pending.selection : stored.confirmed);
      })
      .catch(() => console.error('Unable to read survey participation'));
    return () => {
      active = false;
    };
  }, [storageKey]);

  const select = (update: SetStateAction<string[]>) => {
    if (canSelect && getSurveyAvailability(survey) === 'ongoing') setSelection(update);
  };

  const submitSelection = async () => {
    if (!canSubmit || sendingVotes.has(storageKey)) return;
    if (getSurveyAvailability(survey) !== 'ongoing') {
      showVoteError('closed');
      return;
    }

    setSubmitting(true);
    const submit = submitTrackedVote(client, survey, storageKey, selection, questionId)
      .then((result) => {
        setParticipation(result.participation);
        if (result.selection) setSelection(result.selection);
        if (result.error) showVoteError(result.error);
        if (result.accepted) {
          Alert.alert(texts.survey.submitSuccess.header, texts.survey.submitSuccess.entry);
          refetch();
        }
      })
      .catch(() => showVoteError('retry'))
      .finally(() => {
        sendingVotes.delete(storageKey);
        setSubmitting(false);
      });
    sendingVotes.set(storageKey, submit);
    await submit;
  };

  return {
    canSelect,
    canSubmit,
    closed,
    previousSubmission: participation?.confirmed ?? emptySelection,
    selection,
    setSelection: select,
    showSubmit: !closed && showSubmit,
    submitSelection
  };
};
