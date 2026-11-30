import { RouteProp } from 'expo-router/react-navigation';
import React, { Fragment, type ReactNode, useMemo } from 'react';
import { ShareContent, ViewStyle } from 'react-native';
import { Divider } from 'react-native-elements';

import { normalize, texts } from '../../config';
import {
  getParticipationProjectType,
  ParticipationProject
} from '../../helpers/participationProjectHelper';
import { shareMessage } from '../../helpers/shareHelper';
import { useTheme } from '../../hooks/useTheme';
import { GenericType } from '../../types/GenericType';
import { BookmarkHeader } from '../bookmarks';
import type { BookmarkPress } from '../bookmarks/BookmarkHeader';
import { ShareHeader } from '../ShareHeader';
import { WrapperHorizontal } from '../Wrapper';

type DetailRouteParams = {
  bookmarkable?: boolean;
  query?: string;
  queryVariables?: { id?: string };
  shareContent?: ShareContent;
  title?: string;
};

type Props = {
  additionalAction?: ReactNode;
  data?: Record<string, unknown>;
  onBookmarkPress?: BookmarkPress;
  route: RouteProp<Record<string, DetailRouteParams | undefined>, string>;
  shareContent?: ShareContent;
  suffix?: number | string;
};

const resolveShareContent = (
  shareContent: ShareContent | undefined,
  routeShareContent: ShareContent | undefined,
  data: Record<string, unknown> | undefined,
  query: string | undefined
) => {
  if (shareContent) return shareContent;
  if (routeShareContent) return routeShareContent;
  if (!data?.id || !query) return;

  return { message: shareMessage(data, query) };
};

const resolveDetailTitle = (
  data: Record<string, unknown> | undefined,
  routeTitle: string | undefined,
  suffix: number | string | undefined
) => {
  const participationType =
    suffix === GenericType.ParticipationProject && data
      ? getParticipationProjectType(data as ParticipationProject)
      : undefined;

  return participationType || routeTitle?.trim();
};

export const DetailActions = ({
  additionalAction,
  data,
  onBookmarkPress,
  route,
  shareContent,
  suffix
}: Props) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const {
    bookmarkable,
    query,
    queryVariables,
    shareContent: routeShareContent,
    title
  } = route.params ?? {};
  const resolvedShareContent = resolveShareContent(shareContent, routeShareContent, data, query);
  const showBookmark = bookmarkable !== false && !!query && queryVariables?.id !== undefined;
  const detailTitle = resolveDetailTitle(data, title, suffix);
  const bookmarkLabel = detailTitle
    ? texts.detailActions.remember.replace('{{title}}', detailTitle)
    : texts.detailActions.rememberFallback;
  const shareLabel = detailTitle
    ? texts.detailActions.share.replace('{{title}}', detailTitle)
    : texts.detailActions.shareFallback;
  const actions = [
    {
      key: 'bookmark',
      element: showBookmark && (
        <BookmarkHeader
          buttonStyle={styles.actionButton}
          label={bookmarkLabel}
          onBookmarkPress={onBookmarkPress}
          route={route}
          style={styles.actionIcon}
          suffix={suffix}
        />
      )
    },
    {
      key: 'share',
      element: resolvedShareContent && (
        <ShareHeader
          buttonStyle={styles.actionButton}
          label={shareLabel}
          shareContent={resolvedShareContent}
          style={styles.actionIcon}
        />
      )
    },
    { key: 'additional', element: additionalAction }
  ].filter(({ element }) => !!element);

  if (!actions.length) return null;

  return (
    <WrapperHorizontal accessibilityRole="toolbar" style={styles.container}>
      {actions.map(({ key, element }, index) => (
        <Fragment key={key}>
          {index > 0 && <Divider style={styles.divider} />}
          {element}
        </Fragment>
      ))}
    </WrapperHorizontal>
  );
};

const createStyles = (colors: Record<string, string>): Record<string, ViewStyle> => ({
  actionButton: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'flex-start',
    minHeight: 48,
    paddingVertical: normalize(16),
    width: '100%'
  },
  actionIcon: {
    marginRight: normalize(12),
    paddingHorizontal: 0
  },
  container: {
    alignItems: 'flex-start',
    width: '100%'
  },
  divider: {
    backgroundColor: colors.placeholder,
    marginVertical: normalize(4),
    width: '100%'
  }
});
