import { useCallback, useMemo, useState } from 'react';

export const useBridgeSlippage = () => {
  const [slippageState, setSlippageState] = useState('1');

  const slippage = useMemo(() => slippageState || '1', [slippageState]);

  const [autoSlippage, setAutoSlippage] = useState(true);
  const [isCustomSlippage, setIsCustomSlippage] = useState(false);

  const setSlippage = useCallback((nextSlippage: string) => {
    setSlippageState(nextSlippage);
  }, []);

  const [isSlippageLow, isSlippageHigh] = useMemo(() => {
    return [
      slippageState?.trim() !== '' && Number(slippageState || 0) < 0.2,
      slippageState?.trim() !== '' && Number(slippageState || 0) > 3,
    ];
  }, [slippageState]);

  return {
    slippageState,
    isSlippageLow,
    isSlippageHigh,
    slippage,
    setSlippage,
    autoSlippage,
    isCustomSlippage,
    setAutoSlippage,
    setIsCustomSlippage,
  };
};
