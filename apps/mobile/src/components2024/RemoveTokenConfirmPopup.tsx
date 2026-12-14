import React, { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AssetAvatar } from '@/components/AssetAvatar';
import { Text } from '@/components/Typography';
import { Button } from '@/components2024/Button';
import { toast } from '@/components2024/Toast';
import {
  createGlobalBottomSheetModalTurbo,
  removeGlobalBottomSheetModalTurbo,
} from '@/components/GlobalBottomSheetModal';
import { MODAL_NAMES } from '@/components/GlobalBottomSheetModal/types';
import {
  BOTTOM_BUTTON_GAP,
  getBottomButtonBottomOffset,
} from '@/constant/layout';
import { useThemeTurbo } from '@/hooks/theme';
import { useRemovedTokens } from '@/hooks/useRemovedTokens';
import type { ITokenItem } from '@/store/tokens';
import { createGetStylesTurbo } from '@/utils/styles';
import { getTokenSymbol } from '@/utils/token';

// This Figma confirmation variant uses 56px buttons and 19px extra bottom space.
const CONFIRM_BUTTON_HEIGHT = 56;

export function createRemoveTokenConfirmPopup(token: ITokenItem) {
  const modalId = createGlobalBottomSheetModalTurbo({
    name: MODAL_NAMES.REMOVE_TOKEN_CONFIRM,
    token,
    onCancel: () =>
      removeGlobalBottomSheetModalTurbo(modalId, { waitForDismiss: true }),
    bottomSheetModalProps: {
      enableDynamicSizing: true,
      enablePanDownToClose: true,
    },
  });
  return modalId;
}

/** Confirms removal before updating the shared removed-token list. */
export function RemoveTokenConfirmPopup({
  token,
  onCancel,
}: {
  token: ITokenItem;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { styles } = useThemeTurbo({ getStyle });
  const addRemovedToken = useRemovedTokens(state => state.addRemovedToken);
  const [removing, setRemoving] = useState(false);

  const handleRemove = async () => {
    setRemoving(true);
    try {
      await addRemovedToken({ chainId: token.chain, tokenId: token.id });
      onCancel();
    } catch (error) {
      console.error('Remove token failed:', error);
      toast.error(t('page.singleHome.tokenActions.removeFailed'));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <View style={styles.content}>
      <Text style={styles.title}>
        {t('page.tokenDetail.removed.confirmTitle')}
      </Text>
      <Text style={styles.description}>
        {t('page.tokenDetail.removed.confirmDescription')}
      </Text>
      <View style={styles.tokenCard}>
        <AssetAvatar
          logo={token.logo_url}
          chain={token.chain.toLowerCase()}
          size={40}
          chainSize={16}
          innerChainStyle={styles.chainIcon}
        />
        <Text style={styles.symbol} numberOfLines={1}>
          {getTokenSymbol(token)}
        </Text>
      </View>
      <View style={styles.buttons}>
        <Button
          type="ghost"
          title={t('global.Cancel')}
          height={CONFIRM_BUTTON_HEIGHT}
          titleStyle={styles.buttonTitle}
          containerStyle={styles.buttonContainer}
          buttonStyle={styles.cancelButton}
          disabled={removing}
          onPress={onCancel}
        />
        <Button
          type="danger"
          title={t('page.singleHome.tokenActions.remove')}
          height={CONFIRM_BUTTON_HEIGHT}
          titleStyle={styles.buttonTitle}
          containerStyle={styles.buttonContainer}
          buttonStyle={styles.removeButton}
          loading={removing}
          disabled={removing}
          onPress={handleRemove}
        />
      </View>
    </View>
  );
}

const getStyle = createGetStylesTurbo(({ colorsTurbo, safeAreaInsets }) => ({
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: getBottomButtonBottomOffset(safeAreaInsets.bottom) + 19,
  },
  title: {
    textAlign: 'center',
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '800',
    fontSize: 20,
    lineHeight: 24,
  },
  description: {
    marginTop: 17,
    color: colorsTurbo['neutral-body'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 14,
    lineHeight: 18,
  },
  tokenCard: {
    marginTop: 24,
    height: 64,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colorsTurbo['neutral-line'],
    backgroundColor: colorsTurbo['neutral-bg-1'],
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  chainIcon: { right: -1, bottom: -1 },
  symbol: {
    flex: 1,
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 17,
    lineHeight: 22,
  },
  buttons: {
    marginTop: 48,
    marginRight: 8,
    flexDirection: 'row',
    gap: BOTTOM_BUTTON_GAP,
  },
  buttonContainer: { flex: 1 },
  buttonTitle: {
    fontFamily: 'SF Pro Rounded',
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 24,
    paddingVertical: 0,
  },
  cancelButton: {
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: 'transparent',
  },
  removeButton: {
    borderRadius: 12,
    borderCurve: 'continuous',
    // Figma's r-red/default differs from the 2024 danger-button color.
    backgroundColor: '#E34935',
  },
}));
