import { prepareTransferGas } from '@/utils/transferGas';
import { getRecommendGas } from '@/components/Approval/components/SignTx/getRecommendGas';
import type { Tx } from '@rabby-wallet/rabby-api/dist/types';

import { resolveNativeTransferGasLimit } from './nativeTransferGas';

describe('Send native transfer gas integration', () => {
  it('passes pre-exec gas to MiniSign with the safety ratio enabled', async () => {
    const tx = {
      chainId: 1,
      from: '0x0000000000000000000000000000000000000001',
      to: '0x0000000000000000000000000000000000000002',
      value: '0x0',
      data: '0x',
    } as Tx;

    const presetGas = resolveNativeTransferGasLimit({
      estimatedGas: 0,
      needEstimateGas: true,
      couldSpecifyIntrinsicGas: true,
      isContract: false,
    });
    expect(presetGas).toBeUndefined();

    const recommended = await getRecommendGas({
      transferGas: await prepareTransferGas(tx, async () => '0x5208'),
      gas: 21000,
      gasUsed: 21000,
      tx,
      chainId: tx.chainId,
    });

    expect(recommended.needRatio).toBe(true);
    expect(recommended.gas.toFixed(0)).toBe('21000');
  });

  it('re-estimates a preset for a funded transfer without forwarding its old cap', async () => {
    const tx = {
      chainId: 1,
      from: '0x1',
      to: '0x2',
      data: '0x',
      gas: '0x5208',
      value: '0x1',
    } as Tx;
    const estimateTransfer = jest
      .fn()
      .mockResolvedValue('0x' + (204600).toString(16));
    const result = await getRecommendGas({
      tx,
      gas: 0,
      gasUsed: 21000,
      chainId: 1,
      transferGas: await prepareTransferGas(tx, estimateTransfer),
    });
    expect(estimateTransfer.mock.calls[0][0].params[0]).not.toHaveProperty(
      'gas',
    );
    expect(result.gas.toNumber()).toBe(204600);
    expect(result.gasUsed).toBe(204600);
  });
});
