import { useNavigation } from 'expo-router/react-navigation';
import React, { useContext } from 'react';
import { View } from 'react-native';

import { texts } from '../config';
import { navigateToRoute } from '../helpers';
import { useHomeRefresh, useStaticContent } from '../hooks';
import { useVisibleItems } from '../hooks/useVisibility';
import { SettingsContext } from '../SettingsProvider';
import { RouteTarget } from '../types';
import type { Visibility } from '../types/Visibility';

import { Button } from './Button';
import { SectionHeader } from './SectionHeader';
import { Wrapper } from './Wrapper';

type TButton = RouteTarget & {
  visibility?: Visibility;
  title: string;
};

export const HomeButtons = ({ publicJsonFile }: { publicJsonFile: string }) => {
  const navigation = useNavigation();
  const { globalSettings } = useContext(SettingsContext);

  const { data, loading, refetch } = useStaticContent<TButton[]>({
    refreshTimeKey: `publicJsonFile-${publicJsonFile}`,
    name: publicJsonFile,
    configKind: 'homeButtons',
    type: 'json'
  });

  useHomeRefresh(refetch);

  const buttons = useVisibleItems(data);
  if (loading || !buttons?.length) return null;

  const { sections = {} } = globalSettings;
  const { headlineButtons = texts.homeTitles.buttons } = sections;

  return (
    <View>
      <SectionHeader title={headlineButtons} />
      <Wrapper>
        {buttons.map((item, index) => (
          <Button
            key={`${item.title}-${index}`}
            onPress={() => navigateToRoute({ navigation, ...item })}
            title={item.title}
          />
        ))}
      </Wrapper>
    </View>
  );
};
