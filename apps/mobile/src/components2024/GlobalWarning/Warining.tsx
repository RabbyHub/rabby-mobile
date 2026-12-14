import { View, StyleProp, ViewStyle } from 'react-native';
import RcOfflineCC from '@/assets2024/icons/common/offline-cc.svg';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from '@/components/Typography';

export enum GlobalWarningType {
  Network = 'network',
  Service = 'service',
}
interface GlobalWarningProps {
  hasError: boolean;
  description: string;
  style?: StyleProp<ViewStyle>;
  onRefresh?: () => void;
}
export function GlobalWarning({
  hasError,
  description,
  style,
  onRefresh,
}: GlobalWarningProps) {
  const { t } = useTranslation();
  const { styles, colorsTurbo } = useThemeTurbo({
    getStyle,
  });

  const preTypeRef = useRef<boolean>(false);
  useEffect(() => {
    if (!hasError && preTypeRef.current) {
      // auto refresh when network fine
      onRefresh?.();
    }
    preTypeRef.current = hasError;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasError]);

  if (!hasError) {
    return null;
  }

  return (
    <View style={[styles.container, style]}>
      <RcOfflineCC
        width={18}
        height={18}
        color={colorsTurbo['neutral-title-1']}
      />
      <Text style={styles.content}>
        <Text style={styles.title}>
          {t('component.globalWarning.serviceError.title')}
        </Text>
        <Text style={styles.text}>{description} </Text>
        {!!onRefresh && (
          <Text onPress={onRefresh} style={styles.refreshText}>
            {t('component.globalWarning.buttonText')}
          </Text>
        )}
      </Text>
    </View>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  container: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderCurve: 'continuous',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: isLight
      ? 'rgba(224, 229, 236, 0.7)'
      : colorsTurbo['neutral-bg-5'],
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    width: '100%',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontWeight: '800',
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
  },
  text: {
    color: colorsTurbo['neutral-title-1'],
    fontSize: 14,
    lineHeight: 18,
    fontFamily: 'SF Pro Rounded',
  },
  refreshText: {
    fontWeight: '700',
    color: colorsTurbo['brand-default'],
    fontFamily: 'SF Pro Rounded',
  },
  refreshButton: {
    height: 13,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
}));
