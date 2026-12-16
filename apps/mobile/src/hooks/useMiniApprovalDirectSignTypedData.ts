import { atom, useAtomValue } from 'jotai';

const miniSignTypedDataSign = atom<boolean>(false);

export const useGetMiniSigningTypedData = () =>
  useAtomValue(miniSignTypedDataSign);
