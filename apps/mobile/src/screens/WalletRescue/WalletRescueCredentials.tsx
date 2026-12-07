import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import ChevronRightSmallCC from '@/assets/icons/common/chevron-right-small-cc.svg';
import { Text } from '@/components/Typography';
import { WordsMatrix } from '@/components/WordsMatrix';
import type { WalletRescueCredential } from '@/core/serviceApi/walletRescue';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

const CREDENTIAL_SECTIONS = [
  {
    kind: 'mnemonic',
    heading: 'page.walletRescue.seedPhrases',
    label: 'page.walletRescue.seedPhrase',
  },
  {
    kind: 'privateKey',
    heading: 'page.walletRescue.privateKeys',
    label: 'page.walletRescue.privateKey',
  },
] as const;

type OpenCredential = {
  kind: WalletRescueCredential['kind'];
  index: number;
  revealed?: boolean;
};

export function WalletRescueCredentials({
  credentials,
}: {
  credentials: WalletRescueCredential[];
}) {
  const { t } = useTranslation();
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const [openCredential, setOpenCredential] = React.useState<OpenCredential>();
  const groups = React.useMemo(
    () =>
      CREDENTIAL_SECTIONS.map(section => ({
        ...section,
        items: credentials.filter(item => item.kind === section.kind),
      })),
    [credentials],
  );

  return groups.map(({ kind, heading, label, items }) =>
    items.length ? (
      <View key={kind} style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>
          {t(heading)}
        </Text>
        <View style={styles.card}>
          {items.map(({ value }, index) => {
            const expanded =
              openCredential?.kind === kind && openCredential.index === index;

            return (
              <View key={index} style={index > 0 && styles.separator}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  style={styles.row}
                  onPress={() =>
                    setOpenCredential(expanded ? undefined : { kind, index })
                  }>
                  <Text style={styles.rowLabel}>
                    {t(label, { index: index + 1 })}
                  </Text>
                  <View
                    style={[styles.chevron, expanded && styles.chevronExpanded]}
                    importantForAccessibility="no"
                    accessibilityElementsHidden>
                    <ChevronRightSmallCC color={colors2024['neutral-foot']} />
                  </View>
                </Pressable>
                {expanded && (
                  <View style={styles.detail}>
                    {!openCredential.revealed ? (
                      <Pressable
                        accessibilityRole="button"
                        style={styles.reveal}
                        onPress={() =>
                          setOpenCredential({
                            kind,
                            index,
                            revealed: true,
                          })
                        }>
                        <Text style={styles.revealLabel}>
                          {t('page.walletRescue.clickToShow')}
                        </Text>
                      </Pressable>
                    ) : kind === 'mnemonic' ? (
                      <WordsMatrix
                        style={styles.words}
                        words={value.trim().split(/\s+/)}
                      />
                    ) : (
                      <Text
                        style={styles.privateKey}
                        textBreakStrategy="simple">
                        {value}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>
    ) : null,
  );
}

const getStyle = createGetStyles2024(({ colors2024 }) =>
  StyleSheet.create({
    section: { gap: 8 },
    heading: {
      color: colors2024['neutral-title-1'],
      fontFamily: 'SF Pro Rounded',
      fontWeight: '700',
      fontSize: 16,
    },
    card: {
      borderRadius: 12,
      backgroundColor: colors2024['neutral-card-1'],
    },
    separator: {
      borderTopColor: colors2024['neutral-line'],
      borderTopWidth: StyleSheet.hairlineWidth,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 52,
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 12,
    },
    rowLabel: {
      flex: 1,
      color: colors2024['neutral-title-1'],
      fontSize: 16,
    },
    chevron: {
      width: 16,
      alignItems: 'center',
    },
    chevronExpanded: {
      transform: [{ rotate: '90deg' }],
    },
    detail: { paddingHorizontal: 12, paddingBottom: 12 },
    words: { backgroundColor: colors2024['neutral-bg-2'] },
    privateKey: {
      borderRadius: 8,
      backgroundColor: colors2024['neutral-bg-2'],
      color: colors2024['neutral-title-1'],
      fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }),
      fontSize: 15,
      lineHeight: 23,
      padding: 12,
    },
    reveal: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      padding: 12,
      borderRadius: 8,
      backgroundColor: colors2024['brand-light-1'],
    },
    revealLabel: {
      textAlign: 'center',
      color: colors2024['brand-default'],
      fontSize: 15,
    },
  }),
);
