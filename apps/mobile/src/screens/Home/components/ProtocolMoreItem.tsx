import React, { memo } from 'react';
import { TouchableOpacity, View } from 'react-native';

import PortfolioTemplate from '../portfolios';
import { useTheme2024 } from '@/hooks/theme';
import { createGetStyles2024 } from '@/utils/styles';
import { DappActions } from './DappActions';
import type { KeyringAccountWithAlias } from '@/hooks/account';
import { useTranslation } from 'react-i18next';
import { TonManageAction } from '../utils/protocolConfig';
import { IProtocolPortfolio } from '@/store/protocols';
import { Text } from '@/components/Typography';

// 已支持的模板
const TemplateDict = {
  common: PortfolioTemplate.Common,
  lending: PortfolioTemplate.Lending,
  locked: PortfolioTemplate.Locked,
  leveraged_farming: PortfolioTemplate.LeveragedFarming,
  vesting: PortfolioTemplate.Vesting,
  reward: PortfolioTemplate.Reward,
  options_seller: PortfolioTemplate.OptionsSeller,
  /* 期权 买卖方暂时用同一个 */
  options_buyer: PortfolioTemplate.OptionsSeller,
  insurance_seller: PortfolioTemplate.Unsupported,
  insurance_buyer: PortfolioTemplate.Unsupported,
  perpetuals: PortfolioTemplate.Perpetuals,
  unsupported: PortfolioTemplate.Unsupported,
  nft_common: PortfolioTemplate.NftCommon,
  nft_lending: PortfolioTemplate.NftLending,
  nft_fraction: PortfolioTemplate.NftFraction,
  nft_p2p_lender: PortfolioTemplate.NftP2PLender,
  nft_p2p_borrower: PortfolioTemplate.NftP2PBorrower,
  prediction: PortfolioTemplate.Prediction,
};

export const MemoItem = memo(({ item }: { item: IProtocolPortfolio }) => {
  const { styles } = useTheme2024({ getStyle: getStyles });

  const detailTypes = item._originPortfolio.detail_types;
  let type: keyof typeof TemplateDict = 'unsupported';
  if (detailTypes?.length) {
    for (let i = detailTypes.length - 1; i >= 0; i--) {
      const candidate = detailTypes[i];
      if (
        candidate &&
        Object.prototype.hasOwnProperty.call(TemplateDict, candidate)
      ) {
        type = candidate as keyof typeof TemplateDict;
        break;
      }
    }
  }
  const PortfolioDetail = TemplateDict[type];

  return (
    <PortfolioDetail name={item.name || ''} data={item} style={styles.detail} />
  );
});

export const WrapperDappActionsMemoItem = ({
  item,
  chain,
  protocolLogo,
  account,
  onRefresh,
  session,
  manageAction,
  disableAction,
  isLast,
}: {
  item: IProtocolPortfolio;
  chain?: string;
  protocolLogo?: string;
  account?: KeyringAccountWithAlias | null;
  onRefresh?: () => Promise<void>;
  session?: React.ComponentProps<typeof DappActions>['session'];
  manageAction?: TonManageAction;
  disableAction?: boolean;
  isLast?: boolean;
}) => {
  const { styles } = useTheme2024({ getStyle: getStyles });
  const { t } = useTranslation();
  const actions = item._originPortfolio.withdraw_actions;

  if (!account) {
    return null;
  }
  return (
    <View style={[styles.portfolioCard, isLast && styles.portfolioCardLast]}>
      <View style={styles.portfolioContent}>
        <MemoItem item={item} />
      </View>
      {!!manageAction && (
        <TouchableOpacity
          style={[styles.button]}
          onPress={() => manageAction?.(account, item)}>
          <Text style={styles.buttonText}>
            {t('component.portfolios.manage')}
          </Text>
        </TouchableOpacity>
      )}
      {!!actions?.length &&
        !item?._originPortfolio?.proxy_detail?.proxy_contract_id && (
          <DappActions
            portfolio={item._originPortfolio}
            data={actions}
            chain={chain}
            protocolLogo={protocolLogo}
            currentAccount={account}
            onRefresh={onRefresh}
            session={session}
            style={!!manageAction && styles.longMarginTop}
            disableAction={disableAction}
          />
        )}
    </View>
  );
};

const getStyles = createGetStyles2024(({ colors2024 }) => ({
  portfolioCard: {
    width: '100%',
    // paddingTop: 12,
    // paddingHorizontal: 4,
    position: 'relative',
    overflow: 'hidden',
    marginBottom: 24,
  },
  portfolioCardLast: {
    marginBottom: 0,
  },
  portfolioContent: {
    // paddingHorizontal: 8,
  },
  detail: {
    backgroundColor: 'transparent',
  },
  button: {
    marginTop: 0,
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors2024['brand-light-1'],
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: colors2024['brand-default'],
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    fontFamily: 'SF Pro Rounded',
  },
  longMarginTop: {
    marginTop: 12,
  },
}));
