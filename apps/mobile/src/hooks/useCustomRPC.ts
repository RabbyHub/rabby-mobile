import type { CHAINS_ENUM } from '@/constant/chains';
import { apiCustomRPC } from '@/core/apis';
import type { RPCItem } from '@/core/services/customRPCService';
import { zCreate } from '@/core/utils/reexports';
import type { UpdaterOrPartials } from '@/core/utils/store';
import { resolveValFromUpdater } from '@/core/utils/store';
import { useMemoizedFn } from 'ahooks';

// const customRPCAtom = atom<Partial<Record<CHAINS_ENUM, RPCItem>>>({});
// const customRPCStatusAtom = atom<
//   Partial<Record<CHAINS_ENUM, 'success' | 'error' | undefined>>
// >({});

type CustomRPCState = {
  customRPC: Partial<Record<CHAINS_ENUM, RPCItem>>;
  customRPCStatus: Partial<
    Record<CHAINS_ENUM, 'success' | 'error' | undefined>
  >;
};
const customRPCStore = zCreate<CustomRPCState>(() => ({
  customRPC: {},
  customRPCStatus: {},
}));

function setCustomRPCStore(
  valOrFunc: UpdaterOrPartials<CustomRPCState['customRPC']>,
) {
  customRPCStore.setState(prev => ({
    ...prev,
    customRPC: resolveValFromUpdater(prev.customRPC, valOrFunc).newVal,
  }));
}

export const getAllRPC = async () => {
  const rpcMap = await apiCustomRPC.getAllCustomRPC();
  setCustomRPCStore(rpcMap);
  return rpcMap;
};

export const useCustomRPC = () => {
  const setCustomRPC = useMemoizedFn(
    async (payload: { chain: CHAINS_ENUM; url: string }) => {
      await apiCustomRPC.setCustomRPC(payload.chain, payload.url);
      getAllRPC();
    },
  );

  const setRPCEnable = useMemoizedFn(
    async (payload: { chain: CHAINS_ENUM; enable: boolean }) => {
      await apiCustomRPC.setRPCEnable(payload.chain, payload.enable);
      getAllRPC();
    },
  );

  const deleteCustomRPC = useMemoizedFn(async (chain: CHAINS_ENUM) => {
    await apiCustomRPC.removeCustomRPC(chain);
    getAllRPC();
  });

  return {
    customRPCStore,
    getAllRPC,
    setCustomRPC,
    setRPCEnable,
    deleteCustomRPC,
  };
};

/**
 * Narrow per-chain selector for the RPC status badge. It intentionally does
 * not mount a request/probe here: rows must stay cheap, and any custom-RPC
 * health check belongs to a single scene-level owner.
 */
export const useCustomRPCStatus = (chainEnum?: CHAINS_ENUM) =>
  customRPCStore(s => (chainEnum ? s.customRPCStatus[chainEnum] : undefined));
