import React from 'react';
import { useTranslation } from 'react-i18next';

import { RcIconCloseHeaderCC } from '@/assets2024/icons/browser';
import { CustomTouchableOpacity } from '@/components/CustomTouchableOpacity';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';

/** Takes the place, and the tap area, of the header's back control. */
export function BrowserHistoryCloseButton({
  onPress,
}: {
  onPress: () => void;
}) {
  const { styles, colors2024 } = useTheme2024({ getStyle });
  const { t } = useTranslation();

  return (
    <CustomTouchableOpacity
      as="RNGHTouchableOpacity"
      accessibilityRole="button"
      accessibilityLabel={t('global.closeButton')}
      testID="browser-history-close"
      style={styles.button}
      hitSlop={10}
      onPress={onPress}>
      <RcIconCloseHeaderCC
        width={24}
        height={24}
        color={colors2024['neutral-title-1']}
      />
    </CustomTouchableOpacity>
  );
}

const getStyle = createGetStyles2024(() => ({
  button: {
    width: '100%',
    height: '100%',
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
}));
