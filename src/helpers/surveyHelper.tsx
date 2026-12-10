import { texts } from '../config';
import type { Survey } from '../types';

export const combineLanguages = (
  languages: string[],
  localeObj?: Record<string, string | undefined> | null
) => {
  if (!localeObj) {
    return;
  }

  return languages
    .map((language) => localeObj?.[language])
    .filter((langTitle) => langTitle?.length)
    .join(' / ');
};

export const getAnswerLabel = (lang: 'de' | 'pl', index: number) => {
  return `${texts.survey.answerLabelPrefix[lang]} ${String.fromCharCode(65 + index)}:`;
};

const hasText = (content?: Record<string, string | undefined> | null) =>
  Object.values(content ?? {}).some((text) => typeof text === 'string' && text.trim());

const hasUnrenderedStudioText = (
  survey: Survey,
  question: NonNullable<Survey['questions']>[number]
) =>
  hasText(question.description) ||
  hasText(survey.payload?.privacyNotice) ||
  hasText(survey.payload?.transparencyNotice);

const matchesVisibleOptions = (
  survey: Survey,
  question: NonNullable<Survey['questions']>[number]
) => {
  const options = survey.responseOptions ?? [];
  const visibleOptionIds = new Set(
    options
      .filter(({ title }) => title?.de?.trim() || (survey.isMultilingual && title?.pl?.trim()))
      .map(({ id }) => id)
  );
  return (
    !!options.length &&
    question.options.length === options.length &&
    question.options.every(
      ({ id, enablesFreeText }) => !enablesFreeText && visibleOptionIds.has(id)
    )
  );
};

export const getSupportedStudioQuestionId = (survey: Survey) => {
  const { questions, questionId, questionAllowMultipleResponses, questionTitle } = survey;

  if (!survey.submissionBased || questions?.length !== 1 || !questionId) return;

  const [question] = questions;
  const expectedType = questionAllowMultipleResponses ? 'MULTIPLE_CHOICE' : 'SINGLE_CHOICE';
  if (
    question.id === questionId &&
    question.type === expectedType &&
    questionTitle?.de?.trim() &&
    !hasUnrenderedStudioText(survey, question) &&
    matchesVisibleOptions(survey, question)
  ) {
    return questionId;
  }
};

const surveyTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

// Studio sends exact instants with an offset. FixedDate retains date-only and minute support.
const readStudioInstant = (value?: string | null) => {
  if (typeof value !== 'string' || !/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return;
  const instant = Date.parse(value);
  return Number.isFinite(instant) ? instant : undefined;
};

const getDateAvailability = (survey: Survey, now: Date) => {
  const { dateStart, dateEnd, timeStart, timeEnd } = survey.date ?? {};
  const studio = survey.submissionBased ? survey.payload : undefined;
  const start = readStudioInstant(studio?.startAt);
  const end = readStudioInstant(studio?.endAt);
  const local = Object.fromEntries(
    surveyTime.formatToParts(now).map(({ type, value }) => [type, value])
  );
  const timestamp = `${local.year}-${local.month}-${local.day} ${local.hour}:${local.minute}`;
  const scheduled =
    start === undefined
      ? dateStart && timestamp < `${dateStart} ${timeStart || '00:00'}`
      : now.getTime() < start;
  const ended =
    end === undefined
      ? dateEnd && timestamp >= `${dateEnd} ${timeEnd || '24:00'}`
      : now.getTime() > end;
  if (scheduled) return 'inactive';
  if (ended) return 'ended';
  return 'ongoing';
};

export const getSurveyAvailability = (survey: Survey, now = new Date()) => {
  if (survey.status === 'ARCHIVED' || survey.status === 'ENDED') return 'ended';
  if (survey.status && survey.status !== 'ACTIVE') return 'inactive';
  return getDateAvailability(survey, now);
};

export const getSurveyResults = (survey: Survey, receiptResults?: Survey['results']) => {
  if (!survey.submissionBased) return survey.responseOptions;

  const questionId = getSupportedStudioQuestionId(survey);
  const payload = survey.payload;
  const visibility =
    payload &&
    ('resultVisibility' in payload ? payload.resultVisibility : payload.result_visibility);
  const showResults =
    payload &&
    ('showResultsInApp' in payload ? payload.showResultsInApp : payload.show_results_in_app);
  if (showResults === false) return;
  const availableResults =
    survey.results ??
    (visibility === 'AFTER_SUBMISSION' && showResults === true ? receiptResults : undefined);
  const result = availableResults?.questions.find((question) => question.questionId === questionId);
  if (!result) return;

  const votes = new Map(result.optionResults.map((option) => [option.optionId, option.votes]));
  return survey.responseOptions?.map((option) => ({
    ...option,
    votesCount: votes.get(option.id) ?? 0
  }));
};
