import { useState } from 'react';
import useAsync from 'react-use/lib/useAsync';
import type { Chain } from '@/constant/chains';
import { isValidAddress } from 'ethereumjs-util';
import { AddressType } from '../utils/address';
import { apiProvider } from '@/core/apis';
import type { Account } from '@/core/startupServices/preference';

export function useCheckAddressType(
  addr: string,
  chain: Pick<Chain, 'serverId' | 'enum'> | null,
  account: Account | null,
) {
  const [addressType, setAddressType] = useState<AddressType>(
    AddressType.UNKNOWN,
  );

  useAsync(async () => {
    if (!chain || !addr || !isValidAddress(addr)) {
      setAddressType(AddressType.UNKNOWN);
      return;
    }

    try {
      const code = await apiProvider.requestETHRpc(
        {
          method: 'eth_getCode',
          params: [addr, 'latest'],
        },
        chain.serverId,
        account,
      );

      if (code === '0x' || code === '0x0') {
        setAddressType(AddressType.EOA);
      } else {
        setAddressType(AddressType.CONTRACT);
      }
    } catch (e) {
      setAddressType(AddressType.UNKNOWN);
    }
  }, [addr, chain?.serverId]);

  return {
    addressType,
  };
}
