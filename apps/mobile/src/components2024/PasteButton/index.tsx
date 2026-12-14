import React from 'react';
import {
  TouchableOpacity,
  StyleProp,
  ViewStyle,
  StyleSheet,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { trigger } from 'react-native-haptic-feedback';
import { useTranslation } from 'react-i18next';

import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';
import IconPaste from '@/assets2024/icons/common/paste.svg';
import { Text } from '@/components/Typography';

interface IProps {
  onPaste: (text: string) => void;
  disableTrigger?: boolean;
  /** @default true */
  cleanClipboardAfterPaste?: boolean;
  iconColor?: string;
  style?: StyleProp<ViewStyle>;
}

const PasteButton: React.FC<IProps> = ({
  onPaste,
  style,
  disableTrigger,
  cleanClipboardAfterPaste = false,
  iconColor,
}) => {
  const { styles, colorsTurbo } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();
  const onPressPaste = () => {
    if (!disableTrigger) {
      trigger('impactLight', {
        enableVibrateFallback: true,
        ignoreAndroidSystemSettings: false,
      });
    }
    Clipboard.getString().then(text => {
      onPaste(text);
      if (cleanClipboardAfterPaste) {
        Clipboard.setString('');
      }
    });
  };
  return (
    <TouchableOpacity
      hitSlop={6}
      onPress={onPressPaste}
      style={StyleSheet.flatten([styles.button, style])}>
      <IconPaste
        width={16}
        height={16}
        color={iconColor || colorsTurbo['neutral-foot']}
      />
      <Text numberOfLines={1} style={styles.pasteButtonText}>
        {t('global.Paste')}
      </Text>
    </TouchableOpacity>
  );
};

const getStyle = createGetStylesTurbo(ctx => ({
  button: {
    borderWidth: 1,
    borderColor: ctx.colorsTurbo['brand-default'],
    borderRadius: 8,
    borderCurve: 'continuous',
    // The English label is the design width; other languages are longer, so this
    // is a minimum rather than a fixed width (QA 1382: "Einfügen"/"Вставить"
    // spilled outside the 85pt pill).
    minWidth: 85,
    height: 34,
    paddingVertical: 8,
    paddingHorizontal: 11,
    display: 'flex',
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasteButtonText: {
    color: ctx.colorsTurbo['brand-default'],
    fontWeight: '700',
    fontSize: 14,
    fontFamily: 'SF Pro Rounded',
    lineHeight: 18,
  },
}));

export default PasteButton;
