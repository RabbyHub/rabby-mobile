import React, { useCallback } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import RootScreenContainer from '@/components/ScreenContainer/RootScreenContainer';
import { Text } from '@/components/Typography';
import { AppSwitch2024 } from '@/components/customized/Switch2024';
import {
  refreshNotificationSettings,
  useNotificationSettings,
} from '@/hooks/appNotification';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

export default function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const { styles } = useTheme2024({ getStyle });
  const { granted, settings, busy, failed } = useNotificationSettings();
  useFocusEffect(
    useCallback(() => {
      void refreshNotificationSettings();
    }, []),
  );
  const request = () => void refreshNotificationSettings('enable');
  return (
    <RootScreenContainer fitStatuBar hideBottomBar style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          {(['market', 'perps'] as const).map(category => {
            const checked = granted !== false && !!settings?.[category];
            return (
              <Pressable
                key={category}
                style={styles.row}
                accessibilityRole={granted ? 'switch' : 'button'}
                accessibilityState={{
                  checked: granted ? checked : undefined,
                  disabled: busy,
                }}
                disabled={busy || granted === null}
                onPress={
                  granted
                    ? () =>
                        void refreshNotificationSettings({
                          category,
                          enabled: !checked,
                        })
                    : request
                }>
                <Text style={[styles.title, !granted && styles.muted]}>
                  {t(`page.setting.push.${category}`)}
                </Text>
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants">
                  <AppSwitch2024
                    circleSize={20}
                    value={checked}
                    accessible={false}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>
        {failed && (
          <Pressable
            accessibilityRole="button"
            onPress={() => void refreshNotificationSettings()}>
            <Text style={styles.retry}>{t('page.setting.push.retry')}</Text>
          </Pressable>
        )}
      </ScrollView>
    </RootScreenContainer>
  );
}

const getStyle = createGetStyles2024(
  ({ colors2024: c, classicalColors, isLight }) => ({
    container: {
      backgroundColor: isLight
        ? classicalColors['neutral-bg-2']
        : c['neutral-bg-1'],
    },
    content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 40 },
    card: {
      borderRadius: 16,
      backgroundColor: isLight ? c['neutral-bg-1'] : c['neutral-bg-2'],
      paddingVertical: 12,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 48,
      paddingLeft: 20,
      paddingRight: 16,
      gap: 4,
    },
    title: {
      flex: 1,
      fontSize: 16,
      fontWeight: '700',
      color: c['neutral-body'],
    },
    muted: { color: c['neutral-secondary'] },
    retry: {
      fontSize: 14,
      paddingVertical: 16,
      textAlign: 'center',
      color: c['brand-default'],
    },
  }),
);
