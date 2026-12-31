import { RcIconGasAccountHeaderRight } from '@/assets/icons/gas-account';
import { useGetBinaryMode, useTheme2024 } from '@/hooks/theme';
import { useSystemColumnInset } from '@/components/SafeWindowFrame/backdrop';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Tip } from '@/components';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { useGasAccountLoginVisible, useGasAccountSign } from '../hooks/atom';
import { createGetStyles2024 } from '@/utils/styles';
import {
  RcIconSwitchCC,
  RcIconWithdrawCC,
} from '@/assets2024/icons/gas-account';
import { Text } from '@/components/Typography';
import { MODAL_GATE_IDS } from '@/utils/modalGate';

export const GasAccountHeader: React.FC<{ showWithdraw: () => void }> = ({
  showWithdraw: openWithdrawPopup,
}) => {
  const { classicalColors: color } = useTheme2024();
  const { styles, colors2024 } = useTheme2024({ getStyle: getStyles });
  const columnInset = useSystemColumnInset();
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const isDark = useGetBinaryMode() === 'dark';
  const { account } = useGasAccountSign();

  const showWithdraw = !!account;

  const [, setLoginVisible] = useGasAccountLoginVisible();

  const handleWithdraw = useCallback(() => {
    setVisible(false);
    openWithdrawPopup();
  }, [openWithdrawPopup]);

  const handleSwitch = useCallback(() => {
    setVisible(false);
    setLoginVisible(true);
  }, [setLoginVisible]);

  return (
    <Tip
      hideArrow
      placement="bottom"
      // The tooltip library clamps to the window; keep the popover inside the
      // Duo content area instead of under the system column (QA 1429).
      displayInsets={{
        top: 24,
        bottom: 24,
        left: 24 + columnInset.left,
        right: 24 + columnInset.right,
      }}
      contentStyle={[
        styles.content,
        isDark && { backgroundColor: color['neutral-bg-1'] },
      ]}
      tooltipStyle={styles.tooltipStyle}
      isVisible={visible}
      modalGateId={MODAL_GATE_IDS.gasAccountHeaderMenu}
      onClose={() => setVisible(false)}
      content={
        <View style={styles.optionList}>
          {showWithdraw ? (
            <CustomTouchableOpacity
              style={styles.option}
              onPress={handleWithdraw}
              hitSlop={10}>
              <RcIconWithdrawCC
                color={color['neutral-body']}
                style={styles.optionIcon}
              />
              <Text style={styles.text}>{t('page.gasAccount.withdraw')}</Text>
            </CustomTouchableOpacity>
          ) : null}
          <CustomTouchableOpacity
            style={styles.option}
            onPress={handleSwitch}
            hitSlop={10}>
            <RcIconSwitchCC
              color={color['neutral-body']}
              style={styles.optionIcon}
            />
            <Text style={styles.text}>
              {t('page.gasAccount.switchAccount')}
            </Text>
          </CustomTouchableOpacity>
        </View>
      }>
      <CustomTouchableOpacity
        // Fabric native-stack headers need native gesture hit testing.
        as="RNGHTouchableOpacity"
        style={styles.container}
        onPress={() => setVisible(true)}
        hitSlop={10}>
        <RcIconGasAccountHeaderRight />
      </CustomTouchableOpacity>
    </Tip>
  );
};

const getStyles = createGetStyles2024(({ colors, colors2024 }) => ({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionList: {
    minWidth: 220,
    display: 'flex',
    flexDirection: 'column',
    paddingVertical: 16,
    paddingHorizontal: 12,
    gap: 15,
  },
  option: {
    flexDirection: 'row',
    backgroundColor: 'transparent',
    gap: 8,
    alignItems: 'center',
  },
  tooltipStyle: {
    shadowColor: 'rgba(0,0,0,0.06)',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 1,
    shadowRadius: 20.7,
    elevation: 20,
  },
  content: {
    width: 'auto',
    backgroundColor: colors2024['neutral-card-1'],
    height: 'auto',
    marginLeft: 6,
    borderRadius: 12,
    borderCurve: 'continuous',
    shadowOpacity: 0,
  },
  optionIcon: {
    width: 16,
    height: 16,
  },
  text: {
    color: colors['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    lineHeight: 20,
    fontStyle: 'normal',
    fontWeight: '700',
  },
}));
