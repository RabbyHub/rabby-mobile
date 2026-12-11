import {
  MODAL_NAMES,
  type MODAL_ID,
} from '@/components2024/GlobalBottomSheetModal/types';
import {
  createGlobalBottomSheetModal2024,
  removeGlobalBottomSheetModal2024,
} from '@/components2024/GlobalBottomSheetModal';
import { atom, useAtom } from 'jotai';

export type CommonPopupComponentName = keyof typeof MODAL_NAMES;

const titleAtom = atom<React.ReactNode>('Sign');
const heightAtom = atom<number>(360);
const accountAtom = atom<
  | {
      address: string;
      brandName: string;
      realBrandName?: string;
      chainId?: number;
    }
  | undefined
>(undefined);
const dataAtom = atom<any>(undefined);
const visibleAtom = atom<boolean>(false);
const componentNameAtom = atom<CommonPopupComponentName | undefined | false>(
  false,
);
const idAtom = atom<MODAL_ID | undefined>(undefined);

export const useCommonPopupView = () => {
  const [componentName, setComponentName] = useAtom(componentNameAtom);
  const [visible, setVisible] = useAtom(visibleAtom);
  const [title, setTitle] = useAtom(titleAtom);
  const [height, setHeight] = useAtom(heightAtom);
  const [account, setAccount] = useAtom(accountAtom);
  const [data, setData] = useAtom(dataAtom);
  const [id, setId] = useAtom(idAtom);

  const activePopup = (name: CommonPopupComponentName) => {
    setComponentName(name);
    setVisible(true);

    setId(
      createGlobalBottomSheetModal2024({
        name: MODAL_NAMES[name],
        ...(name === 'CANCEL_APPROVAL'
          ? {
              // Keep the approval sheet presented and put the cancel options
              // on top of the provider's modal stack instead of minimizing it.
              bottomSheetModalProps: { stackBehavior: 'push' as const },
            }
          : {}),
      }),
    );
  };

  const closePopup = () => {
    setVisible(false);

    if (componentName) {
      removeGlobalBottomSheetModal2024(id);
    }

    setComponentName(undefined);
  };

  const activeApprovalPopup = () => {
    if (componentName === 'APPROVAL' && visible === false) {
      setVisible(true);
      return true;
    }
    return false;
  };

  return {
    visible,
    setVisible,
    closePopup,
    componentName,
    activePopup,
    title,
    setTitle,
    height,
    setHeight,
    account,
    setAccount,
    activeApprovalPopup,
    data,
    setData,
  };
};
