import AutoLockView from '@/components/AutoLockView';
import { AppBottomSheetModal } from '@/components/customized/BottomSheet';
import ChainIconImage from '@/components/Chain/ChainIconImage';
import { makeBottomSheetProps } from '@/components/GlobalBottomSheetModal/utils-help';
import { useThemeTurbo } from '@/hooks/theme';
import { createGetStylesTurbo } from '@/utils/styles';
import { BottomSheetFlatList } from '@gorhom/bottom-sheet';
import { useMemoizedFn } from 'ahooks';
import React, { useEffect, useRef } from 'react';
import { TouchableOpacity, View } from 'react-native';
import { Text } from '@/components/Typography';

export type PerpsWithdrawChainOption = {
  serverChain: string;
  name: string;
};

export const PerpsWithdrawSelectChainPopup: React.FC<{
  visible?: boolean;
  onClose?(): void;
  title?: string;
  options: PerpsWithdrawChainOption[];
  height?: number | string;
  onSelect?(option: PerpsWithdrawChainOption): void;
}> = ({ visible, onClose, options, title, height, onSelect }) => {
  const { styles, colorsTurbo, isLight } = useThemeTurbo({ getStyle });

  const renderItem = useMemoizedFn(
    ({ item }: { item: PerpsWithdrawChainOption }) => (
      <TouchableOpacity
        style={styles.chainListItem}
        onPress={() => {
          onSelect?.(item);
          onClose?.();
        }}>
        <ChainIconImage size={36} chainServerId={item.serverChain} />
        <Text style={styles.chainName}>{item.name}</Text>
      </TouchableOpacity>
    ),
  );

  const modalRef = useRef<AppBottomSheetModal>(null);

  useEffect(() => {
    if (visible) {
      modalRef.current?.present();
    } else {
      modalRef.current?.close();
    }
  }, [visible]);

  return (
    <AppBottomSheetModal
      ref={modalRef}
      {...makeBottomSheetProps({
        colors: colorsTurbo,
        linearGradientType: isLight ? 'bg0' : 'bg1',
      })}
      onDismiss={onClose}
      snapPoints={[height || 280]}>
      <AutoLockView style={styles.container}>
        <Text style={styles.title}>{title || 'Select Chain'}</Text>
        <BottomSheetFlatList
          keyboardShouldPersistTaps="handled"
          data={options}
          style={styles.flatList}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          keyExtractor={item => item.serverChain}
        />
      </AutoLockView>
    </AppBottomSheetModal>
  );
};

const getStyle = createGetStylesTurbo(({ isLight, colorsTurbo }) => ({
  container: {
    width: '100%',
    paddingBottom: 40,
  },
  title: {
    fontFamily: 'SF Pro Rounded',
    fontSize: 20,
    fontStyle: 'normal',
    fontWeight: '800',
    color: colorsTurbo['neutral-title-1'],
    marginBottom: 12,
    textAlign: 'center',
  },
  flatList: {
    paddingHorizontal: 16,
  },
  chainListItem: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    width: '100%',
    height: 64,
    backgroundColor: isLight
      ? colorsTurbo['neutral-bg-1']
      : colorsTurbo['neutral-bg-2'],
    alignItems: 'center',
    flexDirection: 'row',
    borderRadius: 16,
    borderCurve: 'continuous',
    gap: 8,
  },
  chainName: {
    color: colorsTurbo['neutral-title-1'],
    fontFamily: 'SF Pro Rounded',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 20,
  },
  divider: {
    height: 8,
  },
}));
