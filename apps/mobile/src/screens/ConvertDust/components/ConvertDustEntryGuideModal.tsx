import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { NewTag } from '../../Home/components/NewTag';
import GuideImg from '@/assets2024/icons/convertDust/convert-guide-light.png';
import GuideImgDark from '@/assets2024/icons/convertDust/convert-guide-dark.png';
import { Image } from 'react-native';
import { TrackedModal } from '@/components/Modal/TrackedModal';
import { MODAL_GATE_IDS } from '@/utils/modalGate';

export function ConvertDustEntryGuideModal({
  visible,
  onGotIt,
}: {
  visible: boolean;
  onGotIt: () => void;
}) {
  const { styles, isLight } = useThemeTurbo({ getStyle });
  const { t } = useTranslation();

  return (
    <TrackedModal
      modalId={MODAL_GATE_IDS.convertDustEntryGuide}
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onGotIt}>
      <Pressable style={styles.mask}>
        <Pressable
          style={styles.card}
          onPress={event => event.stopPropagation()}>
          <Text style={styles.title}>
            {t('page.convertDust.entryGuide.title')}
          </Text>

          <View style={styles.preview}>
            <Image
              style={styles.previewImage}
              source={isLight ? GuideImg : GuideImgDark}
            />
          </View>

          <View style={styles.footer}>
            <Button
              type="primary"
              title={t('page.convertDust.entryGuide.button')}
              buttonStyle={styles.button}
              titleStyle={styles.buttonText}
              onPress={onGotIt}
            />
          </View>
        </Pressable>
      </Pressable>
    </TrackedModal>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo, isLight }) => ({
  mask: {
    flex: 1,
    paddingHorizontal: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 352,
    borderRadius: 20,
    borderCurve: 'continuous',
    paddingTop: 32,
    paddingBottom: 32,
    backgroundColor: colorsTurbo['neutral-bg-0'],
    // backgroundColor: isLight
    //   ? colorsTurbo['neutral-bg-0']
    //   : colorsTurbo['neutral-bg-1'],
    alignItems: 'center',
  },
  title: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 24,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  preview: {
    width: '100%',
    aspectRatio: 1133 / 745,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  footer: {
    width: '100%',
    paddingHorizontal: 16,
    marginTop: -24,
  },
  button: {
    width: '100%',
    height: 56,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  buttonText: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 22,
  },
}));
