import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Chain } from '@/constant/chains';
import { Col, Row, Table } from './components/Table';
import { PayNativeTokenNotice } from './components/PayNativeTokenNotice';
import useCommonStyle from '../../hooks/useCommonStyle';
import { Text } from '@/components/Typography';

const DeployContract = ({
  value,
  chain,
}: {
  value?: string | number;
  chain: Chain;
}) => {
  const { t } = useTranslation();
  const commonStyle = useCommonStyle();

  return (
    <Table>
      <Col>
        <Row isTitle>
          <Text style={commonStyle.rowTitleText}>
            {t('page.signTx.deployContract.descriptionTitle')}
          </Text>
        </Row>
        <Row>
          <Text style={commonStyle.primaryText}>
            {t('page.signTx.deployContract.description')}
          </Text>
        </Row>
      </Col>
      <PayNativeTokenNotice value={value} chain={chain} />
    </Table>
  );
};

export default DeployContract;
