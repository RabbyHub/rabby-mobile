import React from 'react';
import { useTranslation } from 'react-i18next';
import BigNumber from 'bignumber.js';
import { formatTokenAmount } from '@rabby-wallet/biz-utils/dist/isomorphic/biz-number';
import { Text } from '@/components/Typography';
import type { Chain } from '@/types/chain';
import useCommonStyle from '../../../hooks/useCommonStyle';
import { Col, Row } from './Table';

const parseNativeTokenAmount = (value: string | number, decimals: number) => {
  try {
    const rawAmount = BigInt(value);
    if (rawAmount <= 0n) {
      return null;
    }
    return new BigNumber(rawAmount.toString()).shiftedBy(-decimals);
  } catch {
    return null;
  }
};

export const PayNativeTokenNotice = ({
  value,
  chain,
}: {
  value?: string | number;
  chain: Pick<Chain, 'nativeTokenDecimals' | 'nativeTokenSymbol'>;
}) => {
  const { t } = useTranslation();
  const commonStyle = useCommonStyle();
  const { nativeTokenDecimals, nativeTokenSymbol } = chain;
  const amount = parseNativeTokenAmount(value ?? 0, nativeTokenDecimals);

  if (!amount) {
    return null;
  }

  return (
    <Col>
      <Row isTitle>
        <Text style={commonStyle.rowTitleText}>
          {t('page.signTx.contractCall.payNativeToken', {
            symbol: nativeTokenSymbol,
          })}
        </Text>
      </Row>
      <Row>
        <Text style={commonStyle.primaryText}>
          {formatTokenAmount(amount)} {nativeTokenSymbol}
        </Text>
      </Row>
    </Col>
  );
};
