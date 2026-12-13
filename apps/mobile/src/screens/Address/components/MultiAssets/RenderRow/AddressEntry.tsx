import { KeyringAccountWithAlias } from '@/hooks/account';
import { AddressItemEntry } from '../../AddressItem';
import { createGetStyles2024 } from '@/utils/styles';
import { useTheme2024 } from '@/hooks/theme';

export const AddressEntry = ({
  data,
  onSelect,
  onManage,
  manageAccessibilityLabel,
  showMarkIfNewlyAdded,
  disableNavigate,
  isShowBackupBadge,
  isSelected,
  hiddenArrow,
}: {
  data: KeyringAccountWithAlias & {
    changPercent?: string;
    isLoss?: boolean;
  };
  showMarkIfNewlyAdded?: React.ComponentProps<
    typeof AddressItemEntry
  >['showMarkIfNewlyAdded'];
  onSelect?: () => void;
  onManage?: () => void;
  manageAccessibilityLabel?: string;
  disableNavigate?: boolean;
  isShowBackupBadge?: boolean;
  isSelected?: boolean;
  hiddenArrow?: boolean;
}) => {
  const { styles } = useTheme2024({ getStyle });

  return (
    <AddressItemEntry
      showMarkIfNewlyAdded={showMarkIfNewlyAdded}
      style={styles.root}
      account={data}
      changePercent={data.changPercent}
      onSelect={onSelect}
      onManage={onManage}
      manageAccessibilityLabel={manageAccessibilityLabel}
      isLoss={data.isLoss}
      disableNavigate={disableNavigate}
      isShowBackupBadge={isShowBackupBadge}
      isSelected={isSelected}
      hiddenArrow={hiddenArrow}
    />
  );
};
const getStyle = createGetStyles2024(() => ({
  root: {
    height: 78,
  },
}));
