import OfflinePng from '@/assets2024/images/offline.png';
import OfflineDarkPng from '@/assets2024/images/offline-dark.png';
import { Button } from '@/components2024/Button';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { Trans, useTranslation } from 'react-i18next';
import {
  Image,
  StyleProp,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { RcIconWarningCircleCC } from '@/assets2024/icons/common';
import { Text } from '@/components/Typography';

interface Props {
  code: number;
  message: string;
  style?: StyleProp<ViewStyle>;
  onRefresh?: () => void;
  onOpenInBrowser?(): void;
}
export function WebviewError({
  style,
  code,
  message,
  onRefresh,
  onOpenInBrowser,
}: Props) {
  const { styles, isLight, colorsTurbo } = useThemeTurbo({
    getStyle,
  });
  const { t } = useTranslation();

  return (
    <View style={[styles.container, style]}>
      <Image
        style={styles.img}
        source={isLight ? OfflinePng : OfflineDarkPng}
      />
      <View style={styles.content}>
        <Text style={styles.text}>
          {t('page.browser.WebviewError.failedToLoad')}
        </Text>
        <Text style={styles.text}>
          {t('page.browser.WebviewError.error')} {message} ({code})
        </Text>
      </View>
      <Button
        type="primary"
        title={t('global.refresh')}
        onPress={onRefresh}
        buttonStyle={styles.btn}
        titleStyle={styles.btnText}
      />
      <View style={styles.alertContainer}>
        <View style={styles.alert}>
          <RcIconWarningCircleCC
            width={18}
            height={18}
            color={colorsTurbo['neutral-foot']}
          />
          <Text style={styles.alertText}>
            <Trans t={t} i18nKey="page.browser.WebviewError.alertText">
              Try{' '}
              <Text style={styles.link} onPress={onOpenInBrowser}>
                Open in browser
              </Text>{' '}
              to check if this third party DApp is functional in your current
              location.
            </Trans>
          </Text>
        </View>
      </View>
    </View>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo }) => ({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,
    zIndex: 99999999999,
    backgroundColor: colorsTurbo['neutral-bg-1'],
  },
  img: {
    width: 163,
    height: 126,
  },
  content: {
    marginBottom: 12,
    marginTop: 4,
    paddingHorizontal: 20,
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: 'SF Pro Rounded',
    fontWeight: '400',
    color: colorsTurbo['neutral-secondary'],
    textAlign: 'center',
  },
  btn: {
    borderRadius: 6,
    borderCurve: 'continuous',
    paddingVertical: 4,
    paddingHorizontal: 12,
    width: 'auto',
    height: 'auto',
  },
  btnText: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
  },
  alertContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 33,
    display: 'flex',
    alignItems: 'center',
    flexDirection: 'column',
    paddingHorizontal: 20,
  },
  alert: {
    display: 'flex',
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 4,
    padding: 12,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: colorsTurbo['neutral-bg-5'],
  },
  alertText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: colorsTurbo['neutral-foot'],
  },
  link: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: colorsTurbo['brand-default'],
  },
}));
