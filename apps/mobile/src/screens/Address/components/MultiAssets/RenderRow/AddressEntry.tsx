import { KeyringAccountWithAlias } from '@/hooks/account';
import { AddressItemEntry } from '../../AddressItem';
import { createGetStylesTurbo } from '@/utils/styles';
import { useThemeTurbo } from '@/hooks/theme';

export const AddressEntry = ({
  data,
  onSelect,
  onManage,
  manageAccessibilityLabel,
  showMarkIfNewlyAdded,
  disableNavigate,
  isShowBackupBadge,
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
}) => {
  const { styles } = useThemeTurbo({ getStyle });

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
    />
  );
};
const getStyle = createGetStylesTurbo(() => ({
  root: {
    height: 78,
  },
}));
