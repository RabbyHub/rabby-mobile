import { Button } from '@/components2024/Button';
import { Text } from '@/components/Typography';
import { traceStartupDiagnostic } from '@/core/utils/startupDiagnostics';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { StyleProp, View, ViewStyle } from 'react-native';
import { GasAccountBalanceCard } from './GasAccountBalanceCard';
import { GasAccountHistory } from './History';
import { GasAccountWarning } from './GasAccountWarning';
import {
  BOTTOM_BUTTON_SINGLE_HEIGHT,
  BOTTOM_BUTTON_TEXT_SIZE,
  BOTTOM_BUTTON_TOP_OFFSET,
  getBottomButtonBottomOffset,
} from '@/constant/layout';

type GasAccountUserStateProps = {
  balance?: number | string | null;
  onDepositPress?(): void;
  isLoading?: boolean;
  style?: StyleProp<ViewStyle>;
  warningMessage?: string;
};

export const GasAccountUserState = React.memo<GasAccountUserStateProps>(
  function GasAccountUserState({
    balance,
    onDepositPress,
    isLoading,
    style,
    warningMessage,
  }) {
    const renderStartedAt = Date.now();
    const renderSeqRef = React.useRef(0);
    const { t } = useTranslation();
    const { styles } = useThemeTurbo({ getStyle });

    React.useEffect(() => {
      renderSeqRef.current += 1;
      traceStartupDiagnostic('gas-account', 'user_state_render_commit', {
        seq: renderSeqRef.current,
        renderCommitMs: Date.now() - renderStartedAt,
        isLoading: !!isLoading,
        hasBalance: Number(balance || 0) > 0,
      });
    });

    return (
      <View style={[styles.container, style]}>
        <View style={styles.topContent}>
          <GasAccountWarning
            balance={balance}
            style={styles.warning}
            message={warningMessage}
          />
          <GasAccountBalanceCard balance={balance} style={styles.balanceCard} />
          <View style={styles.historyWrapper}>
            <GasAccountHistory
              style={styles.historyCard}
              listStyle={styles.historyList}
            />
          </View>
        </View>
        <View style={styles.footer}>
          <Button
            type="primary"
            loading={isLoading}
            onPress={onDepositPress}
            containerStyle={styles.primaryButton}
            title={
              <Text style={styles.primaryButtonText}>
                {t('page.gasAccount.depositNow')}
              </Text>
            }
          />
        </View>
      </View>
    );
  },
);

const getStyle = createGetStylesTurbo(({ colorsTurbo, safeAreaInsets }) => ({
  container: {
    width: '100%',
    flex: 1,
    paddingHorizontal: 16,
    paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom),
  },
  topContent: {
    flex: 1,
    minHeight: 0,
    gap: 12,
  },
  warning: {
    marginHorizontal: 0,
  },
  balanceCard: {
    marginHorizontal: 0,
  },
  historyCard: {
    marginHorizontal: 0,
    marginBottom: 0,
  },
  historyWrapper: {
    flex: 1,
    minHeight: 0,
  },
  historyList: {
    flex: 1,
  },
  footer: {
    paddingTop: BOTTOM_BUTTON_TOP_OFFSET,
  },
  primaryButton: {
    width: 345,
    alignSelf: 'center',
    height: BOTTOM_BUTTON_SINGLE_HEIGHT,
    borderRadius: 12,
    borderCurve: 'continuous',
    marginTop: 4,
    shadowColor: '#7084ff',
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: {
      width: 0,
      height: 8,
    },
  },
  primaryButtonText: {
    color: colorsTurbo['neutral-InvertHighlight'],
    fontFamily: 'SF Pro Rounded',
    fontSize: BOTTOM_BUTTON_TEXT_SIZE,
    fontWeight: '700',
    lineHeight: 22,
  },
}));
