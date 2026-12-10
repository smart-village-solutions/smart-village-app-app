import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { SetStateAction, useCallback, useEffect, useState } from 'react';
import { useApolloClient, useQuery } from 'react-apollo';
import { Alert } from 'react-native';

import { namespace, secrets, texts } from '../config';
import { addToStore, readFromStore, removeFromStore } from '../helpers/storageHelper';
import { getSupportedStudioQuestionId, getSurveyAvailability } from '../helpers/surveyHelper';
import {
  DETAILED_SURVEY,
  DETAILED_SURVEY_WITH_SUBMISSIONS,
  SUBMIT_SURVEY,
  SUBMIT_SURVEY_RESPONSES,
  SUBMIT_LEGACY_VOTE_WITH_RETRY,
  SUBMIT_SURVEY_WITH_REVISION,
  SURVEY_VOTE_CAPABILITIES
} from '../queries/survey';
import type { Survey } from '../types';

// TODO: implement properly
export const useSurveyLanguages = (isMultilingual?: boolean) =>
  (isMultilingual ? ['de', 'pl'] : ['de']) as ('de' | 'pl')[];

type Named = { name: string };
type VoteCapabilities = { legacyRetry?: boolean; studioRevision?: boolean; loading?: boolean };

const hasField = (fields: Named[] | undefined, name: string) =>
  !!fields?.some((field) => field.name === name);

const useVoteCapabilities = (skip: boolean) => {
  const { data, loading, error, refetch } = useQuery<{
    input?: { inputFields: Named[] };
    payload?: { fields: Named[] };
    __schema?: { mutationType?: { fields: Array<Named & { args: Named[] }> } };
  }>(SURVEY_VOTE_CAPABILITIES, { skip, fetchPolicy: 'network-only' });
  const mutations = data?.__schema?.mutationType?.fields;
  const capabilities: VoteCapabilities = {
    loading: !skip && (loading || !!error || !mutations),
    legacyRetry: hasField(
      mutations?.find(({ name }) => name === 'votesForSurvey')?.args,
      'requestId'
    ),
    studioRevision:
      hasField(data?.input?.inputFields, 'expectedAnswerRevision') &&
      hasField(data?.input?.inputFields, 'requestId') &&
      hasField(data?.payload?.fields, 'answerRevision') &&
      hasField(data?.payload?.fields, 'selectedOptionIds')
  };
  return { capabilities, refetchCapabilities: refetch };
};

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
  const skipCapabilities = !id || legacyOnly;
  const { capabilities, refetchCapabilities } = useVoteCapabilities(skipCapabilities);
  const refresh = useCallback(async () => {
    await Promise.allSettled([refetch(), skipCapabilities ? undefined : refetchCapabilities()]);
  }, [refetch, refetchCapabilities, skipCapabilities]);

  const survey = data?.surveys?.find((item) => item?.id === id);

  return {
    refetch: refresh,
    capabilities,
    survey: legacyOnly || typeof survey?.submissionBased === 'boolean' ? survey : undefined
  };
};

const SURVEY_ANSWERS_STORAGE_PREFIX = 'SVA_SURVEY_ANSWERS_';
const STUDIO_ANSWERS_STORAGE_PREFIX = 'SVA_STUDIO_SURVEY_ANSWERS_';
const VOTE_TIMEOUT_MS = 15_000;
const sendingVotes = new Map<string, Promise<void>>();

type Vote = {
  selection: string[];
  server?: string;
  requestId?: string;
  legacy?: { increaseId: string[]; decreaseId: string[] };
  studio?: { uuid?: string; questionId: string; expectedAnswerRevision?: string };
};

type StudioReceipt = {
  selection: string[];
  revision: string;
  requestId: string;
  results?: Survey['results'];
};

type Participation = {
  confirmed: string[];
  pending?: Vote;
  receipt?: StudioReceipt;
  legacyStudio?: boolean;
};

const emptySelection: string[] = [];

const sameSelection = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

const readSelection = async (storageKey: string): Promise<string[]> => {
  const stored = await readFromStore(storageKey);
  return typeof stored === 'string' ? [stored] : stored ?? emptySelection;
};

const surveyServer = () => {
  const config = secrets?.[namespace];
  return `${config?.serverUrl ?? ''}${config?.graphqlEndpoint ?? ''}|${namespace ?? ''}`;
};

const receiptKey = (storageKey: string) => `${storageKey}_RECEIPT_${surveyServer()}`;

const studioUUIDKey = async (storageKey: string) =>
  'survey.' + (await digestStringAsync(CryptoDigestAlgorithm.SHA256, receiptKey(storageKey)));

const readLegacyStudio = async (id: string) => {
  const key = SURVEY_ANSWERS_STORAGE_PREFIX + id;
  const selection = await readSelection(key);
  return { selection, hasVote: selection.length > 0 || !!(await readFromStore(key + '_PENDING')) };
};

const outstandingVote = (pending: Vote | null, confirmed: string[], receipt?: StudioReceipt) => {
  if (!pending || sameSelection(pending.selection, confirmed)) return;
  if (pending.requestId && pending.requestId === receipt?.requestId) return;
  return pending;
};

const readParticipation = async (
  survey: Pick<Survey, 'id' | 'submissionBased'>,
  storageKey: string
): Promise<Participation> => {
  const pending: Vote | null = await readFromStore(storageKey + '_PENDING');
  const receipt: StudioReceipt | undefined = survey.submissionBased
    ? (await readFromStore(receiptKey(storageKey))) ?? undefined
    : undefined;
  const confirmed = receipt?.selection ?? (await readSelection(storageKey));
  const legacy = survey.submissionBased ? await readLegacyStudio(survey.id) : undefined;

  return {
    confirmed: confirmed.length ? confirmed : legacy?.selection ?? emptySelection,
    receipt,
    legacyStudio: legacy?.hasVote,
    pending: outstandingVote(pending, confirmed, receipt)
  };
};

type VoteOutcome =
  | { kind: 'accepted' | 'rejected' | 'unconfirmed' }
  | { kind: 'accepted' | 'conflict'; receipt: StudioReceipt };

type StudioVoteResponse = {
  success?: boolean;
  accepted?: boolean;
  selectedOptionIds?: string[];
  answerRevision?: string;
  errors?: Array<{ code: string }>;
  survey?: { results?: Survey['results'] };
};

const getStudioReceipt = (
  requestId?: string,
  result?: StudioVoteResponse
): StudioReceipt | undefined => {
  if (!requestId || !result?.answerRevision || !Array.isArray(result.selectedOptionIds)) return;

  return {
    selection: result.selectedOptionIds,
    revision: result.answerRevision,
    requestId,
    results: result.survey?.results
  };
};

const studioOutcome = (vote: Vote, result?: StudioVoteResponse): VoteOutcome => {
  const accepted = result?.success === true && result.accepted === true && !result.errors?.length;
  const conflict = result?.errors?.some(({ code }) => code === 'ANSWER_CONFLICT');
  if (vote.studio?.expectedAnswerRevision !== undefined && (accepted || conflict)) {
    const receipt = getStudioReceipt(vote.requestId, result);
    return receipt
      ? { kind: accepted ? 'accepted' : 'conflict', receipt }
      : { kind: 'unconfirmed' };
  }
  if (accepted) return { kind: 'accepted' };
  return {
    kind: result?.success === false && result.accepted === false ? 'rejected' : 'unconfirmed'
  };
};

const legacyOutcome = (status?: number): VoteOutcome => {
  if (status === 200) return { kind: 'accepted' };
  if (status === 403 || status === 422) return { kind: 'rejected' };
  return { kind: 'unconfirmed' };
};

const getLegacyDelta = (selection: string[], confirmed: string[]) => ({
  increaseId: selection.filter((id) => !confirmed.includes(id)),
  decreaseId: confirmed.filter((id) => !selection.includes(id))
});

const sendVote = async (
  client: ReturnType<typeof useApolloClient>,
  surveyId: string,
  vote: Vote,
  confirmed: string[],
  uuid?: string
): Promise<VoteOutcome> => {
  const { selection, studio, requestId } = vote;
  const revised = studio?.expectedAnswerRevision !== undefined;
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
    // Apollo persists mutation arguments, which can include the participation UUID.
    const mutation = studio
      ? client.mutate({
          mutation: revised ? SUBMIT_SURVEY_WITH_REVISION : SUBMIT_SURVEY,
          context,
          fetchPolicy: 'no-cache',
          variables: {
            input: {
              surveyId,
              uuid,
              ...(revised
                ? { requestId, expectedAnswerRevision: studio.expectedAnswerRevision }
                : {}),
              answers: [{ questionId: studio.questionId, selectedOptionIds: selection }]
            }
          }
        })
      : client.mutate({
          mutation: requestId ? SUBMIT_LEGACY_VOTE_WITH_RETRY : SUBMIT_SURVEY_RESPONSES,
          context,
          fetchPolicy: 'no-cache',
          variables: {
            ...(requestId ? { requestId } : {}),
            ...(vote.legacy ?? getLegacyDelta(selection, confirmed))
          }
        });
    const { data, errors } = await Promise.race([mutation, timeout]);

    if (errors?.length) return { kind: 'unconfirmed' };
    if (studio) return studioOutcome(vote, data?.submitSurvey);

    return legacyOutcome(data?.votesForSurvey?.statusCode);
  } catch {
    return { kind: 'unconfirmed' };
  } finally {
    clearTimeout(timer);
  }
};

const pendingCanBeRetried = (vote: Vote, capabilities: VoteCapabilities, questionId?: string) => {
  if (vote.server && vote.server !== surveyServer()) return false;
  if (!vote.studio) return !!vote.requestId && !!capabilities.legacyRetry;
  if (vote.studio.questionId !== questionId) return false;
  return vote.studio.expectedAnswerRevision === undefined || !!capabilities.studioRevision;
};

const persistVoteResult = async (
  storageKey: string,
  vote: Vote,
  stored: Participation,
  outcome: VoteOutcome
): Promise<VoteUpdate> => {
  const pendingKey = storageKey + '_PENDING';
  try {
    if ('receipt' in outcome) {
      const { receipt } = outcome;
      await addToStore(receiptKey(storageKey), receipt);
      await removeFromStore(pendingKey).catch(() => undefined);
      return {
        accepted: outcome.kind === 'accepted',
        selection: receipt.selection,
        participation: { confirmed: receipt.selection, receipt },
        error: outcome.kind === 'conflict' ? 'conflict' : undefined
      };
    }
    if (outcome.kind === 'accepted') {
      await addToStore(storageKey, vote.selection);
      await removeFromStore(pendingKey).catch(() => undefined);
      return { accepted: true, participation: { confirmed: vote.selection } };
    }
    if (outcome.kind === 'rejected' && !stored.pending) {
      await removeFromStore(pendingKey);
      return { participation: stored, error: 'retry' };
    }
  } catch {
    // The pending request remains recoverable if local confirmation or cleanup fails.
  }
  return {
    participation: { ...stored, pending: vote },
    error: vote.studio || vote.requestId ? 'retry' : 'legacyUnconfirmed'
  };
};

type VoteError = 'retry' | 'legacyUnconfirmed' | 'closed' | 'conflict';

const showVoteError = (reason: VoteError) =>
  Alert.alert(
    texts.survey.errors.submissionTitle,
    {
      retry: texts.survey.errors.submissionBody,
      legacyUnconfirmed: texts.survey.errors.legacyUnconfirmed,
      closed: texts.survey.errors.closed,
      conflict: texts.survey.errors.answerConflict
    }[reason]
  );

const isValidSelection = (survey: Survey, selection: string[]) =>
  selection.length > 0 &&
  (!!survey.questionAllowMultipleResponses || selection.length === 1) &&
  selection.every((id) => survey.responseOptions?.some((option) => option.id === id));

const canEditStudio = (stored: Participation, capabilities: VoteCapabilities) =>
  !stored.legacyStudio &&
  (!stored.confirmed.length || (!!stored.receipt && !!capabilities.studioRevision));

const canEditSurvey = (
  survey: Survey,
  questionId: string | undefined,
  stored: Participation,
  capabilities: VoteCapabilities
) => !survey.submissionBased || (!!questionId && canEditStudio(stored, capabilities));

const getVoteControls = (
  survey: Survey,
  participation: Participation | undefined,
  selection: string[],
  questionId: string | undefined,
  capabilities: VoteCapabilities,
  busy: boolean,
  closed: boolean
) => {
  const stored = participation ?? { confirmed: emptySelection };
  const { pending } = stored;
  const canRetry = !!pending && pendingCanBeRetried(pending, capabilities, questionId);
  const showSubmit =
    canEditSurvey(survey, questionId, stored, capabilities) &&
    (!closed || (canRetry && !!pending?.requestId));
  const canInteract = showSubmit && !busy;
  const canSubmit = pending ? canRetry : validNewVote(survey, selection, stored);

  return {
    canSelect: canInteract && !pending && !closed,
    canSubmit: canInteract && canSubmit,
    showSubmit
  };
};

const validNewVote = (survey: Survey, selection: string[], stored: Participation) =>
  isValidSelection(survey, selection) && !sameSelection(selection, stored.confirmed);

type VoteUpdate = {
  participation: Participation;
  selection?: string[];
  accepted?: boolean;
  error?: VoteError;
};

const prepareVote = (
  survey: Survey,
  stored: Participation,
  selection: string[],
  capabilities: VoteCapabilities,
  questionId?: string
): Vote => {
  if (stored.pending) return stored.pending;

  const revised = !!questionId && capabilities.studioRevision;
  return {
    selection,
    server: surveyServer(),
    requestId: (survey.submissionBased ? revised : capabilities.legacyRetry)
      ? randomUUID()
      : undefined,
    legacy:
      !survey.submissionBased && capabilities.legacyRetry
        ? getLegacyDelta(selection, stored.confirmed)
        : undefined,
    studio: questionId
      ? {
          questionId,
          expectedAnswerRevision: revised ? stored.receipt?.revision ?? '0' : undefined
        }
      : undefined
  };
};

const getVoteUUID = async (storageKey: string, vote: Vote, existing: boolean) => {
  if (!vote.studio) return;
  const key = await studioUUIDKey(storageKey);
  if (existing && !vote.studio.uuid) {
    const uuid = await SecureStore.getItemAsync(key);
    if (!uuid) throw new Error('Missing survey participation identity');
    return uuid;
  }
  const uuid = vote.studio.uuid ?? randomUUID();
  await SecureStore.setItemAsync(key, uuid);
  return uuid;
};

const submitTrackedVote = async (
  client: ReturnType<typeof useApolloClient>,
  survey: Survey,
  storageKey: string,
  selection: string[],
  capabilities: VoteCapabilities,
  questionId?: string
): Promise<VoteUpdate> => {
  const stored = await readParticipation(survey, storageKey);
  const { confirmed, pending } = stored;

  if (survey.submissionBased && !canEditStudio(stored, capabilities)) {
    return { participation: stored, selection: confirmed };
  }
  if (pending && !pendingCanBeRetried(pending, capabilities, questionId)) {
    return { participation: stored, error: survey.submissionBased ? 'retry' : 'legacyUnconfirmed' };
  }
  if (!pending && sameSelection(selection, confirmed)) {
    return { participation: stored, selection: confirmed };
  }

  return sendTrackedVote(
    client,
    survey,
    storageKey,
    stored,
    prepareVote(survey, stored, selection, capabilities, questionId)
  );
};

const sendTrackedVote = async (
  client: ReturnType<typeof useApolloClient>,
  survey: Survey,
  storageKey: string,
  stored: Participation,
  vote: Vote
): Promise<VoteUpdate> => {
  const uuid = await getVoteUUID(storageKey, vote, !!stored.pending || !!stored.receipt);
  const pendingKey = storageKey + '_PENDING';
  if (!stored.pending) await addToStore(pendingKey, vote);
  if (getSurveyAvailability(survey) !== 'ongoing' && !(stored.pending && vote.requestId)) {
    if (!stored.pending) await removeFromStore(pendingKey);
    return { participation: stored, error: 'closed' };
  }

  const outcome = await sendVote(client, survey.id, vote, stored.confirmed, uuid);
  return persistVoteResult(storageKey, vote, stored, outcome);
};

export const useAnswerSelection = (
  survey: Survey,
  archived: boolean,
  refetch: () => void,
  capabilities: VoteCapabilities = {}
) => {
  const client = useApolloClient();
  const { id: surveyId, submissionBased } = survey;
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
    capabilities,
    submitting || !!capabilities.loading || !participation,
    closed
  );

  useEffect(() => {
    let active = true;
    Promise.resolve(sendingVotes.get(storageKey))
      .then(() => readParticipation({ id: surveyId, submissionBased }, storageKey))
      .then((stored) => {
        if (!active) return;
        setParticipation(stored);
        setSelection(
          stored.pending && !stored.legacyStudio ? stored.pending.selection : stored.confirmed
        );
      })
      .catch(() => console.error('Unable to read survey participation'));
    return () => {
      active = false;
    };
  }, [storageKey, submissionBased, surveyId]);

  const select = (update: SetStateAction<string[]>) => {
    if (canSelect && getSurveyAvailability(survey) === 'ongoing') setSelection(update);
  };

  const submitSelection = async () => {
    if (!canSubmit || sendingVotes.has(storageKey)) return;
    if (getSurveyAvailability(survey) !== 'ongoing' && !participation?.pending?.requestId) {
      showVoteError('closed');
      return;
    }

    setSubmitting(true);
    const submit = submitTrackedVote(
      client,
      survey,
      storageKey,
      selection,
      capabilities,
      questionId
    )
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
    showSubmit,
    receiptResults: participation?.receipt?.results,
    submitSelection
  };
};
