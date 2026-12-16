import { RouteProp } from 'expo-router/react-navigation';
import React, { useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  BoldText,
  Button,
  CommentSection,
  DefaultKeyboardAvoidingView,
  RegularText,
  Results,
  SafeAreaViewFlex,
  SectionHeader,
  SurveyAnswer,
  SurveyText,
  Wrapper,
  WrapperRow
} from '../components';
import { texts } from '../config';
import {
  combineLanguages,
  getSurveyAvailability,
  getSurveyResults,
  momentFormat
} from '../helpers';
import { useAnswerSelection, usePullToRefetch, useSurvey, useSurveyLanguages } from '../hooks';
import { Survey } from '../types';

type Props = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  route: RouteProp<any, any>;
};

const DateComponent = ({
  start,
  date,
  isMultilingual
}: {
  start?: boolean;
  date: string;
  isMultilingual?: boolean;
}) => {
  return (
    <Wrapper style={styles.noPaddingBottom}>
      <WrapperRow center spaceBetween>
        <View>
          <RegularText small>
            {start ? texts.survey.dateStart.de : texts.survey.dateEnd.de}
          </RegularText>
          {!!isMultilingual && (
            <RegularText italic small>
              {start ? texts.survey.dateStart.pl : texts.survey.dateEnd.pl}
            </RegularText>
          )}
        </View>
        <RegularText>{momentFormat(date)}</RegularText>
      </WrapperRow>
    </Wrapper>
  );
};

export const SurveyDetailScreen = ({ route }: Props) => {
  const { capabilities, refetch, survey } = useSurvey(route.params?.id);
  if (!survey) return null;

  return (
    <SurveyDetail
      key={`${survey.id}-${!!survey.submissionBased}`}
      archived={!!route.params?.archived}
      capabilities={capabilities}
      refetch={refetch}
      survey={survey}
    />
  );
};

// eslint-disable-next-line complexity
const SurveyDetail = ({
  archived,
  capabilities,
  survey,
  refetch
}: {
  archived: boolean;
  capabilities: ReturnType<typeof useSurvey>['capabilities'];
  survey: Survey;
  refetch: () => Promise<unknown>;
}) => {
  const scrollViewRef = useRef<ScrollView>(null);
  const languages = useSurveyLanguages(survey.isMultilingual);
  const {
    canSelect,
    canSubmit,
    closed,
    previousSubmission,
    receiptResults,
    selection,
    setSelection,
    showSubmit,
    submitSelection
  } = useAnswerSelection(survey, archived, refetch, capabilities);
  const visibleSelection = closed ? previousSubmission : selection;
  const RefreshControl = usePullToRefetch(refetch);
  const results = getSurveyResults(survey, receiptResults);
  const showResults =
    archived || getSurveyAvailability(survey) === 'ended' || !!previousSubmission.length;

  const title = combineLanguages(languages, survey.title);
  const questionTitle = combineLanguages(languages, survey.questionTitle);

  const shownTitle = title?.length ? title : questionTitle;
  const questionDescription =
    survey.submissionBased && survey.questions?.length === 1
      ? survey.questions[0].description
      : undefined;
  const descriptionUnderQuestion = languages.some((lang) =>
    questionDescription?.[lang]?.trim()
  ) && (
    <Wrapper style={styles.noPaddingBottom}>
      {languages.map((lang, index) => (
        <SurveyText key={lang} content={questionDescription?.[lang]?.trim()} italic={index > 0} />
      ))}
    </Wrapper>
  );

  const buttonText = previousSubmission?.length
    ? languages.map((lang) => texts.survey.changeAnswer[lang]).join('\n')
    : languages.map((lang) => texts.survey.submitAnswer[lang]).join('\n');

  return (
    <SafeAreaViewFlex>
      <DefaultKeyboardAvoidingView>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          refreshControl={RefreshControl}
          ref={scrollViewRef}
        >
          {!!shownTitle?.length && <SectionHeader title={shownTitle} />}
          {!title && descriptionUnderQuestion}
          {!!survey.date?.dateStart && (
            <DateComponent
              date={survey.date.dateStart}
              isMultilingual={survey.isMultilingual}
              start
            />
          )}
          {!!survey.date?.dateEnd && (
            <DateComponent date={survey.date.dateEnd} isMultilingual={survey.isMultilingual} />
          )}
          {!!survey.description?.[languages[0]]?.length && (
            <Wrapper style={styles.noPaddingBottom}>
              <SurveyText content={survey.description[languages[0]]} />
              {!!survey.description?.[languages[1]]?.length && (
                <SurveyText content={survey.description[languages[1]]} italic />
              )}
            </Wrapper>
          )}
          {!!survey.questionTitle?.[languages[0]]?.length && !!title?.length && (
            <Wrapper style={styles.noPaddingBottom}>
              <BoldText>{survey.questionTitle?.[languages[0]]}</BoldText>
              <BoldText italic>{survey.questionTitle?.[languages[1]]}</BoldText>
            </Wrapper>
          )}
          {!!title && descriptionUnderQuestion}
          {survey.responseOptions?.map((responseOption, index) => (
            <SurveyAnswer
              archived={!canSelect}
              faded={
                (!!visibleSelection.length && !visibleSelection.includes(responseOption.id)) ||
                closed
              }
              index={index}
              isMultilingual={survey.isMultilingual}
              isMultiSelect={survey.questionAllowMultipleResponses}
              responseOption={responseOption}
              selected={visibleSelection.includes(responseOption.id)}
              setSelection={setSelection}
              key={responseOption.id}
            />
          ))}
          {showSubmit && (
            <>
              <Wrapper>
                {!!survey.questionAllowMultipleResponses && (
                  <>
                    <RegularText center error>
                      {texts.survey.multiSelectPossible.de}
                    </RegularText>
                    {!!survey.isMultilingual && (
                      <RegularText center error italic>
                        {texts.survey.multiSelectPossible.pl}
                      </RegularText>
                    )}
                    <RegularText />
                  </>
                )}
                <Button disabled={!canSubmit} title={buttonText} onPress={submitSelection} />
              </Wrapper>
              {!survey.submissionBased && !previousSubmission.length && (
                <Wrapper style={styles.noPaddingBottom}>
                  <RegularText error small>
                    {texts.survey.hint.de}
                  </RegularText>
                  {!!survey?.isMultilingual && (
                    <RegularText error italic small>
                      {texts.survey.hint.pl}
                    </RegularText>
                  )}
                </Wrapper>
              )}
            </>
          )}
          {showResults && !!results?.length && (
            <Results
              isMultilingual={survey.isMultilingual}
              responseOptions={results}
              selectedOptions={previousSubmission}
            />
          )}

          {!!survey.canComment && (
            <CommentSection
              archived={closed}
              comments={survey.comments ?? []}
              isMultilingual={survey.isMultilingual}
              scrollViewRef={scrollViewRef}
              surveyId={survey.id}
            />
          )}
        </ScrollView>
      </DefaultKeyboardAvoidingView>
    </SafeAreaViewFlex>
  );
};

const styles = StyleSheet.create({
  noPaddingBottom: {
    paddingBottom: 0
  }
});
