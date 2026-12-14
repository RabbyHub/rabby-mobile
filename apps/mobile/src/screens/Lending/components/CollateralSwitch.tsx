import { AppSwitch2024 } from '@/components/customized/Switch2024';
import { useThemeTurbo } from '@/hooks/theme';
import { DisplayPoolReserveInfo } from '../type';
import { Tip } from '@/components';
import { useTranslation } from 'react-i18next';

interface IProps {
  label?: React.ReactNode;
  reserve: DisplayPoolReserveInfo;
  canBeEnabledAsCollateral: boolean;
  onValueChange: (value: boolean) => void;
}
const HIT_SLOP = { top: 5, bottom: 5, left: 50, right: 0 };
export const CollateralSwitch: React.FC<IProps> = ({
  label,
  reserve,
  canBeEnabledAsCollateral,
  onValueChange,
}) => {
  const { colorsTurbo } = useThemeTurbo();
  const { t } = useTranslation();
  const isEnabled = reserve.usageAsCollateralEnabledOnUser;
  const canToggle = isEnabled || canBeEnabledAsCollateral;

  if (!canToggle) {
    return (
      <Tip
        as="RNGHPressable"
        content={t('page.Lending.supplyDetail.isolatedTips')}>
        <AppSwitch2024
          value={false}
          disabled={true}
          barHeight={18}
          circleSize={18}
          backgroundActive={colorsTurbo['green-default']}
          circleBorderActiveColor={colorsTurbo['green-default']}
          onValueChange={onValueChange}
          hitSlop={HIT_SLOP}
        />
      </Tip>
    );
  }
  return (
    <AppSwitch2024
      value={isEnabled}
      barHeight={18}
      circleSize={18}
      disabled={!canToggle}
      backgroundActive={colorsTurbo['green-default']}
      circleBorderActiveColor={colorsTurbo['green-default']}
      onValueChange={onValueChange}
      hitSlop={HIT_SLOP}
    />
  );
};
