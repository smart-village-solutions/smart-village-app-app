import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import React from 'react';
import { useQuery } from 'react-apollo';

import { SURVEY_VOTE_CAPABILITIES } from '../../src/queries/survey';
import { SurveyDetailScreen } from '../../src/screens/SurveyDetailScreen';
import type { Survey } from '../../src/types';

jest.mock('react-apollo', () => ({ useApolloClient: () => ({}), useQuery: jest.fn() }));
jest.mock('../../src/config', () => require('../../src/config/texts'));
jest.mock('../../src/helpers', () => ({
  ...require('../../src/helpers/surveyHelper'),
  momentFormat: (date: string) => date
}));
jest.mock('../../src/hooks', () => ({
  ...require('../../src/hooks/surveyHooks'),
  usePullToRefetch: () => undefined
}));
jest.mock('../../src/components', () => {
  const { Text, View } = jest.requireActual('react-native');

  return {
    BoldText: Text,
    Button: ({ title }: { title: string }) => <Text>{title}</Text>,
    CommentSection: ({
      archived,
      comments
    }: {
      archived: boolean;
      comments: Survey['comments'];
    }) => (
      <>
        {!archived && <Text>Comment input</Text>}
        {comments?.map(({ id, message }) => (
          <Text key={id}>{message}</Text>
        ))}
      </>
    ),
    DefaultKeyboardAvoidingView: View,
    RegularText: Text,
    Results: ({ responseOptions }: { responseOptions: NonNullable<Survey['responseOptions']> }) => (
      <Text testID="survey-results">
        {responseOptions.map(({ id, votesCount }) => id + '=' + votesCount).join(', ')}
      </Text>
    ),
    SafeAreaViewFlex: View,
    SectionHeader: ({ title }: { title: string }) => <Text>{title}</Text>,
    SurveyAnswer: ({
      archived,
      selected,
      responseOption
    }: {
      archived: boolean;
      selected: boolean;
      responseOption: { id: string };
    }) => (
      <Text
        testID={'answer-' + responseOption.id}
        accessibilityState={{ disabled: archived, selected }}
      >
        {responseOption.id}
      </Text>
    ),
    SurveyText: ({ content }: { content: string }) => <Text>{content}</Text>,
    Wrapper: View,
    WrapperRow: View
  };
});

const legacy: Survey = {
  id: 'legacy',
  submissionBased: false,
  date: null,
  canComment: true,
  comments: [{ id: 'comment', createdAt: '', message: 'Public comment' }],
  questionTitle: { de: 'Ihre Auswahl', pl: 'Twój wybór' },
  isMultilingual: true,
  responseOptions: [
    { id: 'A', title: { de: 'A' }, votesCount: 2 },
    { id: 'B', title: { de: 'B' }, votesCount: 3 }
  ]
};

const studio: Survey = {
  ...legacy,
  id: 'studio',
  submissionBased: true,
  questionId: 'question',
  status: 'ACTIVE',
  questions: [
    {
      id: 'question',
      type: 'SINGLE_CHOICE',
      description: null,
      options: ['A', 'B'].map((id) => ({ id, enablesFreeText: false }))
    }
  ],
  results: null
};

const showSurvey = async (survey: Survey, archived = false) => {
  jest.mocked(useQuery).mockImplementation(
    (query) =>
      ({
        data:
          query === SURVEY_VOTE_CAPABILITIES
            ? { __schema: { mutationType: { fields: [] } } }
            : { surveys: [survey] },
        refetch: jest.fn().mockResolvedValue(undefined)
      } as ReturnType<typeof useQuery>)
  );
  const route = { params: { id: survey.id, archived } } as React.ComponentProps<
    typeof SurveyDetailScreen
  >['route'];
  const view = render(<SurveyDetailScreen route={route} />);
  await act(async () => undefined);
  return view;
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('restores a legacy selection and displays the same results, languages and comments', async () => {
  await AsyncStorage.setItem('SVA_SURVEY_ANSWERS_legacy', '["A"]');
  const view = await showSurvey(legacy);
  expect(view.getByTestId('answer-A')).toBeSelected();
  expect(view.getByText('Ihre Auswahl / Twój wybór')).toBeOnTheScreen();
  expect(view.getByText('Antwort ändern\nZmień odpowiedź')).toBeOnTheScreen();
  expect(view.getByTestId('survey-results')).toHaveTextContent('A=2, B=3');
  expect(view.getByText('Public comment')).toBeOnTheScreen();
  expect(view.getByText('Comment input')).toBeOnTheScreen();
});

it('shows Studio results by option ID when the server releases them and makes ended answers read-only', async () => {
  const view = await showSurvey({
    ...studio,
    status: 'ENDED',
    results: {
      questions: [
        {
          questionId: 'question',
          optionResults: [
            { optionId: 'B', votes: 4 },
            { optionId: 'A', votes: 1 }
          ]
        }
      ]
    }
  });

  expect(view.getByTestId('survey-results')).toHaveTextContent('A=1, B=4');
  expect(view.getByTestId('answer-A')).toBeDisabled();
  expect(view.getByText('Public comment')).toBeOnTheScreen();
  expect(view.queryByText('Comment input')).toBeNull();
  expect(view.queryByText(/Antwort senden|Antwort ändern/)).toBeNull();
});

it('restores a Studio answer without showing withheld results or disabled comments', async () => {
  await AsyncStorage.setItem('SVA_STUDIO_SURVEY_ANSWERS_studio', '["B"]');
  const view = await showSurvey({ ...studio, canComment: false });
  expect(view.getByTestId('answer-B')).toBeSelected();
  expect(view.queryByTestId('survey-results')).toBeNull();
  expect(view.queryByText('Public comment')).toBeNull();
  expect(view.queryByText('Comment input')).toBeNull();
  expect(view.getByTestId('answer-B')).toBeDisabled();
});

it('keeps the existing legacy archive presentation', async () => {
  const view = await showSurvey(legacy, true);
  expect(view.getByTestId('answer-A')).toBeDisabled();
  expect(view.getByTestId('survey-results')).toHaveTextContent('A=2, B=3');
  expect(view.getByText('Public comment')).toBeOnTheScreen();
  expect(view.queryByText('Comment input')).toBeNull();
});

it('shows localized Studio question descriptions below the title and enables voting', async () => {
  const view = await showSurvey({
    ...studio,
    title: { de: 'Studio-Umfrage' },
    description: { de: 'Beschreibung der Umfrage' },
    questions: studio.questions?.map((question) => ({
      ...question,
      description: { de: 'Beschreibung der Frage', pl: 'Opis pytania' }
    }))
  });

  expect(
    view
      .getAllByText(/Ihre Auswahl|Beschreibung der Frage|Opis pytania/)
      .map((element) => element.props.children)
  ).toEqual(['Ihre Auswahl', 'Beschreibung der Frage', 'Opis pytania']);
  expect(view.getByText('Beschreibung der Umfrage')).toBeOnTheScreen();
  expect(view.getByTestId('answer-A')).toBeEnabled();
  expect(view.getByText(/Antwort senden/)).toBeOnTheScreen();
});
