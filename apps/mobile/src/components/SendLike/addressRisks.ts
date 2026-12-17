import type { AddrDescResponse } from '@rabby-wallet/rabby-api/dist/types';
import type { TFunction } from 'i18next';

export const enum RiskType {
  NEVER_SEND = 1,
  SCAM_ADDRESS = 2,
  CONTRACT_ADDRESS = 3,
  CEX_NO_DEPOSIT = 4,

  FORBIDDEN_TIP = 5,
}
export type RiskItem = { type: RiskType; value: string };

const riskTypePriority = {
  [RiskType.CEX_NO_DEPOSIT]: 10e-1,
  [RiskType.NEVER_SEND]: 10,
  [RiskType.CONTRACT_ADDRESS]: 10e1,
  [RiskType.SCAM_ADDRESS]: 10e3,
  [RiskType.FORBIDDEN_TIP]: 10e4,
};

export function sortRisksDesc(a: { type: RiskType }, b: { type: RiskType }) {
  return (
    riskTypePriority[b.type as keyof typeof riskTypePriority] -
    riskTypePriority[a.type as keyof typeof riskTypePriority]
  );
}

export function getAddressRisks(
  desc: AddrDescResponse['desc'] | null | undefined,
  t: TFunction<'translation', undefined>,
  isSpoofing = false,
): RiskItem[] {
  const risks: RiskItem[] = [];
  if (desc?.is_danger || desc?.is_scam || isSpoofing) {
    risks.push({
      type: RiskType.SCAM_ADDRESS,
      value: t('page.confirmAddress.risks.scamAddress'),
    });
  }
  if (desc?.cex?.id && !desc.cex.is_deposit) {
    risks.push({
      type: RiskType.CEX_NO_DEPOSIT,
      value: t('page.confirmAddress.risks.cexNoDeposite'),
    });
  }
  const contracts = Object.values(desc?.contract || {});
  if (contracts.length && !contracts.some(contract => contract?.multisig)) {
    risks.push({
      type: RiskType.CONTRACT_ADDRESS,
      value: t('page.confirmAddress.risks.contractAddress'),
    });
  }
  return risks;
}
