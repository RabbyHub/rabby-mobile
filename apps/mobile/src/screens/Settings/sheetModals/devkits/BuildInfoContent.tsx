import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { useAppSecurityChain } from '@/hooks/global';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import {
  canJoinSetPasswordGuideFromBuildInfo,
  getBuildInfoLines,
  joinSetPasswordGuideFromBuildInfo,
} from './buildInfo';

export function BuildInfoContent() {
  const { styles } = useTheme2024({ getStyle });
  const { rabbitCode } = useAppSecurityChain();
  const rabbitCodeLen = rabbitCode?.length ?? null;
  const [canJoin] = useState(() => canJoinSetPasswordGuideFromBuildInfo());
  const [joined, setJoined] = useState(false);
  const [lines, setLines] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLines(await getBuildInfoLines({ rabbitCodeLen }));
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error ? loadError.message : String(loadError),
      );
    } finally {
      setLoading(false);
    }
  }, [rabbitCodeLen]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <BottomSheetScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled">
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Build Info</Text>
        <Button
          title={loading ? 'Loading...' : 'Refresh'}
          type="ghost"
          height={36}
          containerStyle={styles.cardActionButton}
          disabled={loading}
          onPress={() => {
            void load();
          }}
        />
        {error ? (
          <Text style={[styles.codeBlock, styles.errorText]}>{error}</Text>
        ) : null}
        {lines ? (
          <Text selectable style={styles.codeBlock}>
            {lines.join('\n')}
          </Text>
        ) : null}
      </View>

      {canJoin ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Set Password Guide</Text>
          <Text style={styles.helper}>
            This device is outside the Set Password Guide rollout. Joining turns
            the Home tip on.
          </Text>
          <Button
            title={joined ? 'Joined' : 'Join Set Password Guide'}
            type="primary"
            height={40}
            containerStyle={styles.joinButton}
            disabled={joined}
            onPress={() => {
              joinSetPasswordGuideFromBuildInfo();
              setJoined(true);
            }}
          />
        </View>
      ) : null}
    </BottomSheetScrollView>
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) => ({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    gap: 12,
  },
  sectionCard: {
    backgroundColor: colors2024['neutral-bg-2'],
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 14,
  },
  sectionTitle: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    color: colors2024['neutral-title-1'],
  },
  helper: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 16,
    color: colors2024['neutral-foot'],
    fontFamily: 'SF Pro Rounded',
  },
  cardActionButton: {
    marginTop: 10,
  },
  codeBlock: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors2024['neutral-bg-gray'],
    fontSize: 12,
    lineHeight: 17,
    color: colors2024['neutral-title-1'],
  },
  errorText: {
    color: colors2024['red-default'],
  },
  joinButton: {
    marginTop: 12,
  },
}));
