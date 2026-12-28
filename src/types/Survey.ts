export type ResponseOption = {
  id: string;
  title: Record<string, string | undefined>;
  votesCount: number;
};

export type Survey = {
  id: string;
  title?: Record<string, string | undefined>;
  questionTitle: Record<string, string | undefined> | null;
  questionAllowMultipleResponses?: boolean;
  description?: Record<string, string | undefined>;
  date: {
    dateStart: string | null;
    dateEnd: string | null;
    timeStart?: string | null;
    timeEnd?: string | null;
  } | null;
  responseOptions: ResponseOption[] | null;
  isMultilingual?: boolean;
  comments: Array<{
    id: string;
    createdAt: string;
    message: string;
  }> | null;
  submissionBased?: boolean;
  status?: 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'ARCHIVED';
  payload?: {
    startAt?: string | null;
    endAt?: string | null;
    showResultsInApp?: boolean | null;
    show_results_in_app?: boolean | null;
    resultVisibility?: string | null;
    result_visibility?: string | null;
    privacyNotice?: Record<string, string | undefined>;
    transparencyNotice?: Record<string, string | undefined>;
  } | null;
  questionId?: string | null;
  questions?: Array<{
    id: string;
    type: string;
    description: Record<string, string | undefined> | null;
    options: Array<{ id: string; enablesFreeText: boolean }>;
  }>;
  results?: {
    questions: Array<{
      questionId: string;
      optionResults: Array<{ optionId: string; votes: number }>;
    }>;
  } | null;
  canComment?: boolean;
};
