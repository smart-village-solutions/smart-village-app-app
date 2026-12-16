import gql from 'graphql-tag';

const SURVEY_DETAIL_FIELDS = gql`
  fragment SurveyDetailFields on SurveyPoll {
    id
    canComment
    title
    questionTitle
    questionAllowMultipleResponses
    description
    date {
      id
      dateEnd
      dateStart
      timeEnd
      timeStart
    }
    responseOptions {
      id
      title
      votesCount
    }
    comments: surveyComments {
      id
      createdAt
      message
    }
    isMultilingual
  }
`;

export const DETAILED_SURVEY = gql`
  query SurveyDetail($id: ID!) {
    surveys(ids: [$id]) {
      ...SurveyDetailFields
    }
  }

  ${SURVEY_DETAIL_FIELDS}
`;

export const DETAILED_SURVEY_WITH_SUBMISSIONS = gql`
  query SurveyDetailWithSubmissions($id: ID!) {
    surveys(ids: [$id]) {
      ...SurveyDetailFields
      submissionBased
      status
      payload
      questionId
      questions(limit: 2) {
        id
        type
        description
        options {
          id
          enablesFreeText
        }
      }
      results {
        questions {
          questionId
          optionResults {
            optionId
            votes
          }
        }
      }
    }
  }

  ${SURVEY_DETAIL_FIELDS}
`;

export const SURVEYS = gql`
  query Surveys {
    archived: surveys(archived: true) {
      ...surveyFields
    }
    ongoing: surveys(ongoing: true) {
      ...surveyFields
    }
  }

  fragment surveyFields on SurveyPoll {
    id
    title
    questionTitle
  }
`;

export const SUBMIT_SURVEY_RESPONSES = gql`
  mutation votesForSurvey($increaseId: [ID!], $decreaseId: [ID!]) {
    votesForSurvey(increaseId: $increaseId, decreaseId: $decreaseId) {
      statusCode
    }
  }
`;

export const SUBMIT_SURVEY = gql`
  mutation SubmitSurvey($input: SubmitSurveyInput!) {
    submitSurvey(input: $input) {
      success
      accepted
    }
  }
`;

export const COMMENT_ON_SURVEY = gql`
  mutation commentSurvey($surveyId: ID!, $message: String!) {
    commentSurvey(surveyId: $surveyId, message: $message) {
      statusCode
    }
  }
`;

export const SURVEY_VOTE_CAPABILITIES = gql`
  query SurveyVoteCapabilities {
    input: __type(name: "SubmitSurveyInput") {
      inputFields {
        name
      }
    }
    payload: __type(name: "SurveySubmissionPayload") {
      fields {
        name
      }
    }
    __schema {
      mutationType {
        fields {
          name
          args {
            name
          }
        }
      }
    }
  }
`;

export const SUBMIT_LEGACY_VOTE_WITH_RETRY = gql`
  mutation LegacyVotesWithRetry($increaseId: [ID!], $decreaseId: [ID!], $requestId: ID) {
    votesForSurvey(increaseId: $increaseId, decreaseId: $decreaseId, requestId: $requestId) {
      statusCode
    }
  }
`;

export const SUBMIT_SURVEY_WITH_REVISION = gql`
  mutation SubmitSurveyWithRevision($input: SubmitSurveyInput!) {
    submitSurvey(input: $input) {
      success
      accepted
      selectedOptionIds
      answerRevision
      errors {
        code
      }
      survey {
        results {
          questions {
            questionId
            optionResults {
              optionId
              votes
            }
          }
        }
      }
    }
  }
`;
